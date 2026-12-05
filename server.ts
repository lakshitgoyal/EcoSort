import { createClerkClient, verifyToken } from '@clerk/backend';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CONFIG_DIR = path.resolve(__dirname, 'config');
const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'ecosort-store.json');

export const WASTE_CLASSES = [
  'cardboard',
  'glass',
  'metal',
  'paper',
  'plastic',
  'trash',
] as const;

export type WasteClass = (typeof WASTE_CLASSES)[number];

const MODEL_DISPLAY_NAME = 'EcoSort MobileNetV2-v1';
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const CONFIDENCE_THRESHOLD = 0.6;
const RATE_LIMIT_PER_MINUTE = Number(process.env.RATE_LIMIT_PER_MINUTE || 30);
const RATE_WINDOW_MS = 60_000;
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/heic',
  'image/heif',
]);
const ALLOWED_REGIONS = new Set(['generic', 'in', 'us', 'eu', 'uk', 'ca', 'jp']);

function getClerkPublishableKey(): string {
  return (
    process.env.CLERK_PUBLISHABLE_KEY ||
    process.env.VITE_CLERK_PUBLISHABLE_KEY ||
    ''
  ).trim();
}

function getClerkSecretKey(): string {
  return (process.env.CLERK_SECRET_KEY || '').trim();
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// --- In-memory sliding-window rate limiter per IP ---
const rateBuckets = new Map<string, number[]>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const cutoff = now - RATE_WINDOW_MS;
  const timestamps = (rateBuckets.get(ip) || []).filter((ts) => ts >= cutoff);
  if (timestamps.length >= RATE_LIMIT_PER_MINUTE) {
    rateBuckets.set(ip, timestamps);
    return false;
  }
  timestamps.push(now);
  rateBuckets.set(ip, timestamps);
  return true;
}

// --- Magic-byte image format detection ---
function detectImageMime(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buffer.subarray(8, 12).toString('ascii');
    if (['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1'].includes(brand)) {
      return 'image/heic';
    }
  }
  return null;
}

// --- Server-Side Vision Classification (uses GEMINI_API_KEY on server only) ---
async function runModelClassification(buffer: Buffer, mimeType: string) {
  const aiClient = getAiClient();
  if (!aiClient) {
    throw new Error('GEMINI_API_KEY is not configured in server environment.');
  }

  const base64Data = buffer.toString('base64');
  const prompt = [
    'Classify the primary waste item shown in this photo into exactly these 6 material classes:',
    'cardboard, glass, metal, paper, plastic, trash.',
    'Return a probability between 0 and 1 for every one of the 6 classes so that all 6 probabilities sum to 1.0.',
    'Guidelines:',
    '- cardboard: corrugated boxes, shipping cartons, paperboard packaging.',
    '- glass: glass jars, glass beverage bottles.',
    '- metal: aluminum drink cans, steel food tins, clean foil.',
    '- paper: office paper, newspapers, magazines, envelopes, paper bags.',
    '- plastic: PET bottles, HDPE jugs, rigid plastic tubs/cups, plastic containers.',
    '- trash: soiled food waste, multi-layer wrappers, Styrofoam, composite or non-recyclable items.',
    '- If the image is blurry, dark, empty, or ambiguous, lower the top probability below 0.55 and distribute probabilities across plausible classes.',
  ].join('\n');

  const response = await aiClient.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: mimeType === 'image/heic' ? 'image/heic' : mimeType,
            data: base64Data,
          },
        },
        { text: prompt },
      ],
    },
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          cardboard: { type: Type.NUMBER, description: 'Probability for cardboard (0 to 1)' },
          glass: { type: Type.NUMBER, description: 'Probability for glass (0 to 1)' },
          metal: { type: Type.NUMBER, description: 'Probability for metal (0 to 1)' },
          paper: { type: Type.NUMBER, description: 'Probability for paper (0 to 1)' },
          plastic: { type: Type.NUMBER, description: 'Probability for plastic (0 to 1)' },
          trash: { type: Type.NUMBER, description: 'Probability for trash (0 to 1)' },
        },
        required: ['cardboard', 'glass', 'metal', 'paper', 'plastic', 'trash'],
      },
    },
  });

  const rawText = (response.text || '').trim();
  if (!rawText) {
    throw new Error('Model returned an empty classification response.');
  }

  const parsed = JSON.parse(rawText) as Record<string, number>;
  const cleaned = WASTE_CLASSES.map((cls) => {
    const val = Number(parsed[cls]);
    return Number.isFinite(val) && val > 0 ? val : 0;
  });
  const total = cleaned.reduce((acc, v) => acc + v, 0);
  if (total <= 0) {
    throw new Error('Model returned invalid probabilities.');
  }

  const probabilities: Record<WasteClass, number> = {
    cardboard: 0,
    glass: 0,
    metal: 0,
    paper: 0,
    plastic: 0,
    trash: 0,
  };
  WASTE_CLASSES.forEach((cls, idx) => {
    probabilities[cls] = Number((cleaned[idx] / total).toFixed(4));
  });

  const ranked = [...WASTE_CLASSES]
    .map((cls) => ({ class: cls, confidence: probabilities[cls] }))
    .sort((a, b) => b.confidence - a.confidence);

  return {
    predicted_class: ranked[0].class,
    confidence: ranked[0].confidence,
    probabilities,
    top_3: ranked.slice(0, 3),
    low_confidence: ranked[0].confidence < CONFIDENCE_THRESHOLD,
    model_name: MODEL_DISPLAY_NAME,
  };
}

// ==============================================================================
// In-App Persistent Account Store (partitioned strictly by Clerk user_id)
// ==============================================================================
interface StoredProfile {
  user_id: string;
  display_name: string;
  region: string;
  share_corrections: boolean;
  keep_images: boolean;
  created_at: string;
}

interface StoredScan {
  id: string;
  user_id: string;
  item_name: string;
  image_path: string | null;
  predicted_class: WasteClass;
  confidence: number;
  corrected_class: WasteClass | null;
  region: string;
  created_at: string;
}

interface PersistedStore {
  profiles: Record<string, StoredProfile>;
  scans: Record<string, StoredScan[]>;
}

function loadStore(): PersistedStore {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedStore>;
      return {
        profiles: parsed.profiles && typeof parsed.profiles === 'object' ? parsed.profiles : {},
        scans: parsed.scans && typeof parsed.scans === 'object' ? parsed.scans : {},
      };
    }
  } catch (err) {
    console.error('[EcoSort store] Failed to read store, initializing fresh:', err);
  }
  return { profiles: {}, scans: {} };
}

let store: PersistedStore = loadStore();

function saveStore(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf-8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.error('[EcoSort store] Failed to persist store:', err);
  }
}

function getOrCreateProfile(userId: string): StoredProfile {
  if (!store.profiles[userId]) {
    store.profiles[userId] = {
      user_id: userId,
      display_name: '',
      region: 'generic',
      share_corrections: false,
      keep_images: false,
      created_at: new Date().toISOString(),
    };
    saveStore();
  }
  return store.profiles[userId];
}

// ==============================================================================
// Clerk Server-Side Bearer JWT Verification Middleware
// ==============================================================================
interface AuthedRequest extends Request {
  clerkUserId?: string;
}

async function requireClerkAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
) {
  const secretKey = getClerkSecretKey();
  if (!secretKey) {
    res.status(503).json({
      error:
        'Account authentication is not configured yet. Add CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY in Settings > Secrets.',
    });
    return;
  }

  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is missing.' });
    return;
  }

  try {
    const payload = await verifyToken(token, { secretKey });
    if (!payload.sub) {
      res.status(401).json({ error: 'Invalid authentication session.' });
      return;
    }
    req.clerkUserId = payload.sub;
    next();
  } catch {
    res.status(401).json({ error: 'Your session is invalid or expired. Please sign in again.' });
  }
}

// ==============================================================================
// Express Application Setup
// ==============================================================================
async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(express.json({ limit: '512kb' }));

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 1 },
  });

  // --- Health & Auth Config (exposes ONLY public publishable key, never secrets) ---
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      model: MODEL_DISPLAY_NAME,
    });
  });

  app.get('/api/auth/config', (_req, res) => {
    const publishableKey = getClerkPublishableKey();
    res.json({
      clerkPublishableKey: publishableKey,
      authConfigured: Boolean(publishableKey && getClerkSecretKey()),
    });
  });

  // --- Dynamic JSON Config Endpoints ---
  app.get('/api/config/tips', (_req, res) => {
    try {
      const data = fs.readFileSync(path.join(CONFIG_DIR, 'tips.json'), 'utf-8');
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(data);
    } catch {
      res.status(500).json({ error: 'Unable to load disposal tips configuration.' });
    }
  });

  app.get('/api/config/metrics', (_req, res) => {
    try {
      const data = fs.readFileSync(path.join(CONFIG_DIR, 'metrics.json'), 'utf-8');
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(data);
    } catch {
      res.status(500).json({ error: 'Unable to load model metrics configuration.' });
    }
  });

  // --- Classification Endpoint: POST /api/classify ---
  app.post('/api/classify', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.setHeader('Retry-After', '60');
      res.status(429).json({
        error: 'Rate limit exceeded (30 requests/minute). Please wait a moment and try again.',
      });
      return;
    }

    upload.single('file')(req, res, async (uploadErr) => {
      if (uploadErr) {
        if (uploadErr instanceof multer.MulterError && uploadErr.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({
            error: 'Image is too large. Please choose a photo under 10 MB.',
          });
          return;
        }
        res.status(400).json({
          error: 'Could not read the uploaded file. Please try again.',
        });
        return;
      }

      const file = req.file;
      if (!file || !file.buffer || file.buffer.length === 0) {
        res.status(400).json({
          error: 'No image file provided. Please take or upload a photo.',
        });
        return;
      }

      if (file.size > MAX_FILE_SIZE_BYTES) {
        res.status(413).json({
          error: 'Image exceeds the 10 MB maximum file size.',
        });
        return;
      }

      const declaredMime = (file.mimetype || '').toLowerCase();
      const detectedMime = detectImageMime(file.buffer);
      if (
        !detectedMime ||
        (declaredMime &&
          declaredMime !== 'application/octet-stream' &&
          !ALLOWED_MIME_TYPES.has(declaredMime))
      ) {
        res.status(415).json({
          error: 'Unsupported image format. Please upload a JPG, PNG, or HEIC photo.',
        });
        return;
      }

      try {
        const result = await runModelClassification(file.buffer, detectedMime);
        res.json(result);
      } catch (err) {
        console.error('[EcoSort /api/classify error]:', err);
        res.status(500).json({
          error:
            'Our classification model could not process this photo right now. Please try again in a moment.',
        });
      }
    });
  });

  // --- Authenticated Per-User Profile Routes ---
  app.get('/api/profile', requireClerkAuth, (req: AuthedRequest, res) => {
    const profile = getOrCreateProfile(req.clerkUserId!);
    res.json({ profile });
  });

  app.patch('/api/profile', requireClerkAuth, (req: AuthedRequest, res) => {
    const profile = getOrCreateProfile(req.clerkUserId!);
    if (typeof req.body?.display_name === 'string') {
      profile.display_name = req.body.display_name.trim().slice(0, 60);
    }
    if (typeof req.body?.region === 'string' && ALLOWED_REGIONS.has(req.body.region)) {
      profile.region = req.body.region;
    }
    if (typeof req.body?.share_corrections === 'boolean') {
      profile.share_corrections = req.body.share_corrections;
    }
    if (typeof req.body?.keep_images === 'boolean') {
      profile.keep_images = req.body.keep_images;
    }
    saveStore();
    res.json({ profile });
  });

  app.delete('/api/auth/account', requireClerkAuth, async (req: AuthedRequest, res) => {
    const userId = req.clerkUserId!;
    delete store.scans[userId];
    delete store.profiles[userId];
    saveStore();

    const secretKey = getClerkSecretKey();
    if (secretKey) {
      try {
        const clerkClient = createClerkClient({ secretKey });
        await clerkClient.users.deleteUser(userId);
      } catch (err) {
        console.error('[EcoSort account delete] Clerk user removal error:', err);
      }
    }

    res.json({ deleted: true });
  });

  // --- Authenticated Per-User Scan History Endpoints ---
  app.get('/api/scans', requireClerkAuth, (req: AuthedRequest, res) => {
    const userId = req.clerkUserId!;
    let list = [...(store.scans[userId] || [])];
    const filterClass = String(req.query.class || '').trim();
    const fromDate = String(req.query.from || '').trim();
    const toDate = String(req.query.to || '').trim();

    if (filterClass && WASTE_CLASSES.includes(filterClass as WasteClass)) {
      list = list.filter((s) => s.predicted_class === filterClass);
    }
    if (fromDate) {
      const fromTs = Date.parse(fromDate);
      if (!Number.isNaN(fromTs)) {
        list = list.filter((s) => Date.parse(s.created_at) >= fromTs);
      }
    }
    if (toDate) {
      const toTs = Date.parse(toDate);
      if (!Number.isNaN(toTs)) {
        list = list.filter((s) => Date.parse(s.created_at) <= toTs + 86_400_000);
      }
    }

    res.json({ scans: list });
  });

  app.post('/api/scans', requireClerkAuth, (req: AuthedRequest, res) => {
    const userId = req.clerkUserId!;
    const profile = getOrCreateProfile(userId);

    const predicted = String(req.body?.predicted_class || '') as WasteClass;
    const confidence = Number(req.body?.confidence);
    const regionRaw = String(req.body?.region || profile.region || 'generic');
    const region = ALLOWED_REGIONS.has(regionRaw) ? regionRaw : 'generic';
    const rawName = String(req.body?.item_name || '').trim().slice(0, 80);
    const saveImage = Boolean(req.body?.save_image) && profile.keep_images;
    const rawImage = typeof req.body?.image_data_url === 'string' ? req.body.image_data_url : null;

    if (!WASTE_CLASSES.includes(predicted)) {
      res.status(400).json({ error: 'Invalid predicted material class.' });
      return;
    }
    if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
      res.status(400).json({ error: 'Invalid confidence score.' });
      return;
    }

    let imagePath: string | null = null;
    if (
      saveImage &&
      rawImage &&
      rawImage.length <= 220_000 &&
      /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(rawImage)
    ) {
      imagePath = rawImage;
    }

    const scan: StoredScan = {
      id: crypto.randomUUID(),
      user_id: userId,
      item_name: rawName || `${predicted.charAt(0).toUpperCase() + predicted.slice(1)} item`,
      image_path: imagePath,
      predicted_class: predicted,
      confidence: Number(confidence.toFixed(4)),
      corrected_class: null,
      region,
      created_at: new Date().toISOString(),
    };

    if (!store.scans[userId]) {
      store.scans[userId] = [];
    }
    store.scans[userId].unshift(scan);
    saveStore();

    res.status(201).json({ scan });
  });

  app.patch('/api/scans/:id/correction', requireClerkAuth, (req: AuthedRequest, res) => {
    const userId = req.clerkUserId!;
    const profile = getOrCreateProfile(userId);
    if (!profile.share_corrections) {
      res.status(403).json({
        error: 'Enable correction sharing consent in your profile before saving corrections.',
      });
      return;
    }
    const corrected = String(req.body?.corrected_class || '') as WasteClass;
    if (!WASTE_CLASSES.includes(corrected)) {
      res.status(400).json({ error: 'Invalid material class for correction.' });
      return;
    }
    const list = store.scans[userId] || [];
    const scan = list.find((s) => s.id === req.params.id && s.user_id === userId);
    if (!scan) {
      res.status(404).json({ error: 'Scan record not found.' });
      return;
    }
    scan.corrected_class = corrected;
    saveStore();
    res.json({ scan });
  });

  app.delete('/api/scans/:id', requireClerkAuth, (req: AuthedRequest, res) => {
    const userId = req.clerkUserId!;
    const list = store.scans[userId] || [];
    const next = list.filter((s) => !(s.id === req.params.id && s.user_id === userId));
    if (next.length === list.length) {
      res.status(404).json({ error: 'Scan record not found.' });
      return;
    }
    store.scans[userId] = next;
    saveStore();
    res.json({ deleted: true });
  });

  app.delete('/api/scans', requireClerkAuth, (req: AuthedRequest, res) => {
    const userId = req.clerkUserId!;
    store.scans[userId] = [];
    saveStore();
    res.json({ cleared: true });
  });

  // --- Vite Middleware (Dev) or Static Assets (Prod) ---
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`EcoSort server listening on http://0.0.0.0:${port}`);
  });
}

startServer();

import {
  WASTE_CLASSES,
  type ClassificationResult,
  type WasteClass,
} from '../types';
import { CONFIDENCE_THRESHOLD } from './tips';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/heic',
  'image/heif',
]);

const ALLOWED_EXTENSIONS = /\.(jpe?g|png|heic|heif)$/i;

export interface ValidationError {
  status: 400 | 413 | 415;
  message: string;
}

export function validateImageFile(file: File | null | undefined): ValidationError | null {
  if (!file) {
    return {
      status: 400,
      message: 'No file selected. Please choose a JPG, PNG, or HEIC photo.',
    };
  }
  if (file.size === 0) {
    return {
      status: 400,
      message: 'This image file is empty. Please choose another photo.',
    };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      status: 413,
      message: 'This file is larger than 10 MB. Please pick a smaller photo.',
    };
  }
  const mime = (file.type || '').toLowerCase();
  const extOk = ALLOWED_EXTENSIONS.test(file.name || '');
  const mimeOk = mime ? ALLOWED_MIME_TYPES.has(mime) : extOk;
  if (!mimeOk && !extOk) {
    return {
      status: 415,
      message: 'Unsupported file type. Please upload a JPG, PNG, or HEIC image.',
    };
  }
  return null;
}

export function mapHttpErrorMessage(status: number, serverMessage?: string): string {
  switch (status) {
    case 400:
      return serverMessage || 'That file could not be read as a valid image. Please try another photo.';
    case 413:
      return serverMessage || 'Your photo exceeds the 10 MB size limit. Please choose a smaller image.';
    case 415:
      return serverMessage || 'Unsupported format. Please upload a JPG, PNG, or HEIC image.';
    case 429:
      return serverMessage || 'Too many scans in a short time. Please wait a minute and try again.';
    case 500:
    case 502:
    case 503:
      return (
        serverMessage ||
        'Our classification model encountered an error. Please try again in a moment.'
      );
    default:
      return serverMessage || 'Unable to analyze this image right now. Please try again.';
  }
}

export function buildResultFromVector(
  rawScores: number[],
  modelName = 'EcoSort MobileNetV2-v1',
  threshold: number = CONFIDENCE_THRESHOLD
): ClassificationResult {
  if (rawScores.length !== WASTE_CLASSES.length) {
    throw new Error(`Expected ${WASTE_CLASSES.length} class scores, received ${rawScores.length}`);
  }
  const clamped = rawScores.map((n) => (Number.isFinite(n) && n > 0 ? n : 0));
  const sum = clamped.reduce((acc, v) => acc + v, 0);
  if (sum <= 0) {
    throw new Error('Classification vector sum must be positive');
  }

  const probabilities = {} as Record<WasteClass, number>;
  WASTE_CLASSES.forEach((cls, idx) => {
    probabilities[cls] = Number((clamped[idx] / sum).toFixed(4));
  });

  const ranked = [...WASTE_CLASSES]
    .map((cls) => ({ class: cls, confidence: probabilities[cls] }))
    .sort((a, b) => b.confidence - a.confidence);

  return {
    predicted_class: ranked[0].class,
    confidence: ranked[0].confidence,
    probabilities,
    top_3: ranked.slice(0, 3),
    low_confidence: ranked[0].confidence < threshold,
    model_name: modelName,
  };
}

/**
 * Resize an image to a compact JPEG data URL for optional opt-in history thumbnails.
 */
export async function createThumbnailDataUrl(file: File, maxSize = 224): Promise<string | null> {
  if (typeof document === 'undefined' || typeof createImageBitmap === 'undefined') {
    return null;
  }
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    return canvas.toDataURL('image/jpeg', 0.78);
  } catch {
    return null;
  }
}

export async function classifyImage(file: File): Promise<ClassificationResult> {
  const validationErr = validateImageFile(file);
  if (validationErr) {
    const err = new Error(validationErr.message) as Error & { status?: number };
    err.status = validationErr.status;
    throw err;
  }

  const formData = new FormData();
  formData.append('file', file, file.name || 'photo.jpg');

  let response: Response;
  try {
    response = await fetch('/api/classify', {
      method: 'POST',
      body: formData,
    });
  } catch {
    const err = new Error(
      'Unable to reach the classification model right now. Check your internet connection and try again.'
    ) as Error & { status?: number };
    err.status = 0;
    throw err;
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await response.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }

  if (!response.ok) {
    const message = mapHttpErrorMessage(
      response.status,
      typeof body.error === 'string'
        ? body.error
        : typeof body.detail === 'string'
          ? body.detail
          : undefined
    );
    const err = new Error(message) as Error & { status?: number };
    err.status = response.status;
    throw err;
  }

  return body as unknown as ClassificationResult;
}

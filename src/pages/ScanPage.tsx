import {
  AlertCircle,
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  ImageUp,
  Info,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { useEcoAuth } from '../components/AuthBridge';
import { CameraModal } from '../components/CameraModal';
import { MATERIAL_META, MaterialIcon } from '../components/MaterialIcon';
import { scansApi } from '../lib/api';
import {
  classifyImage,
  createThumbnailDataUrl,
  validateImageFile,
} from '../lib/classifier';
import { getMessages } from '../lib/i18n';
import { isLowConfidence, lookupDisposalTip } from '../lib/tips';
import {
  WASTE_CLASSES,
  type AppPage,
  type ClassificationResult,
  type LanguageCode,
  type RegionCode,
  type TipsConfig,
  type UserProfile,
  type WasteClass,
} from '../types';

const SAMPLE_ITEMS: Array<{ label: string; material: WasteClass; src: string }> = [
  {
    label: 'Cardboard box',
    material: 'cardboard',
    src: '/src/assets/images/sample_cardboard_box_1795936638036.jpg',
  },
  {
    label: 'Glass jar',
    material: 'glass',
    src: '/src/assets/images/sample_glass_jar_1795936641086.jpg',
  },
  {
    label: 'Aluminum can',
    material: 'metal',
    src: '/src/assets/images/sample_metal_can_1795936641192.jpg',
  },
  {
    label: 'Plastic bottle',
    material: 'plastic',
    src: '/src/assets/images/sample_plastic_bottle_1795936642300.jpg',
  },
];

interface ScanPageProps {
  tipsConfig: TipsConfig;
  region: RegionCode;
  language: LanguageCode;
  profile: UserProfile | null;
  onUpdateProfileConsent: (shareCorrections: boolean) => Promise<void>;
  onNavigate: (page: AppPage) => void;
}

export function ScanPage({
  tipsConfig,
  region,
  language,
  profile,
  onUpdateProfileConsent,
  onNavigate,
}: ScanPageProps) {
  const { user, getToken } = useEcoAuth();
  const msg = getMessages(language);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);

  const [savePhotoToHistory, setSavePhotoToHistory] = useState(
    Boolean(profile?.keep_images)
  );
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ClassificationResult | null>(null);
  const [savedScanId, setSavedScanId] = useState<string | null>(null);

  // "Wrong result?" correction flow
  const [showCorrection, setShowCorrection] = useState(false);
  const [selectedCorrection, setSelectedCorrection] = useState<WasteClass>('cardboard');
  const [consentChecked, setConsentChecked] = useState(Boolean(profile?.share_corrections));
  const [correctionSaving, setCorrectionSaving] = useState(false);
  const [correctionMessage, setCorrectionMessage] = useState<string | null>(null);
  const [correctionError, setCorrectionError] = useState<string | null>(null);

  useEffect(() => {
    setSavePhotoToHistory(Boolean(profile?.keep_images));
    setConsentChecked(Boolean(profile?.share_corrections));
  }, [profile?.keep_images, profile?.share_corrections]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileSelect = (file: File | null | undefined) => {
    setError(null);
    setResult(null);
    setSavedScanId(null);
    setShowCorrection(false);
    setCorrectionMessage(null);
    setCorrectionError(null);

    const validationErr = validateImageFile(file);
    if (validationErr) {
      setError(validationErr.message);
      return;
    }
    if (!file) return;

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const nextUrl = URL.createObjectURL(file);
    setSelectedFile(file);
    setPreviewUrl(nextUrl);
  };

  const handleTakePhotoClick = () => {
    const isCoarsePointer =
      typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
    if (isCoarsePointer) {
      mobileCameraInputRef.current?.click();
    } else if (
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.getUserMedia === 'function'
    ) {
      setCameraOpen(true);
    } else {
      mobileCameraInputRef.current?.click();
    }
  };

  const handleRetake = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
    setResult(null);
    setError(null);
    setSavedScanId(null);
    setShowCorrection(false);
    setCorrectionMessage(null);
    setCorrectionError(null);
    if (uploadInputRef.current) uploadInputRef.current.value = '';
    if (mobileCameraInputRef.current) mobileCameraInputRef.current.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileSelect(file);
  };

  const handleLoadSample = async (sample: (typeof SAMPLE_ITEMS)[number]) => {
    setError(null);
    try {
      const response = await fetch(sample.src);
      if (!response.ok) throw new Error('Could not load sample image.');
      const blob = await response.blob();
      const file = new File([blob], `${sample.label.toLowerCase().replace(/\s+/g, '-')}.jpg`, {
        type: 'image/jpeg',
      });
      handleFileSelect(file);
    } catch {
      setError('Unable to load the sample photo. Please upload your own image.');
    }
  };

  const handleAnalyze = async () => {
    if (!selectedFile) return;
    setIsAnalyzing(true);
    setError(null);
    setResult(null);
    setSavedScanId(null);
    setShowCorrection(false);
    setCorrectionMessage(null);
    setCorrectionError(null);

    try {
      const prediction = await classifyImage(selectedFile);
      setResult(prediction);
      const fallbackClass =
        WASTE_CLASSES.find((c) => c !== prediction.predicted_class) || 'trash';
      setSelectedCorrection(fallbackClass);

      // Persist scan in-app per signed-in account; store thumbnail ONLY if opted in
      if (user) {
        let thumbDataUrl: string | null = null;
        if (savePhotoToHistory && profile?.keep_images) {
          thumbDataUrl = await createThumbnailDataUrl(selectedFile, 224);
        }
        const cleanItemName = selectedFile.name
          .replace(/\.[^/.]+$/, '')
          .replace(/[-_]+/g, ' ')
          .trim();
        try {
          const saved = await scansApi.create(getToken, {
            item_name: cleanItemName || msg.classes[prediction.predicted_class],
            predicted_class: prediction.predicted_class,
            confidence: prediction.confidence,
            region,
            save_image: Boolean(savePhotoToHistory && profile?.keep_images),
            image_data_url: thumbDataUrl,
          });
          setSavedScanId(saved.id);
        } catch {
          // Non-fatal: classification result still displays cleanly
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to analyze this image right now. Please try again.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSubmitCorrection = async () => {
    if (!user) {
      setCorrectionError('Sign in to save material corrections.');
      return;
    }
    if (!consentChecked) {
      setCorrectionError('Please confirm consent to share your correction before saving.');
      return;
    }
    setCorrectionSaving(true);
    setCorrectionError(null);
    setCorrectionMessage(null);

    try {
      if (!profile?.share_corrections) {
        await onUpdateProfileConsent(true);
      }
      if (savedScanId) {
        await scansApi.submitCorrection(getToken, savedScanId, selectedCorrection);
      }
      setCorrectionMessage(
        `Saved correction as ${msg.classes[selectedCorrection]}. Thank you for helping improve EcoSort.`
      );
      setShowCorrection(false);
    } catch (err) {
      setCorrectionError(
        err instanceof Error ? err.message : 'Unable to save correction right now.'
      );
    } finally {
      setCorrectionSaving(false);
    }
  };

  const lowConfidence = result
    ? isLowConfidence(result.confidence, tipsConfig.confidence_threshold)
    : false;
  const resolvedTip =
    result && !lowConfidence
      ? lookupDisposalTip(tipsConfig, result.predicted_class, region, language)
      : null;

  const activeRegionLabel =
    tipsConfig.regions.find((r) => r.code === region)?.label || 'Generic (Default)';

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-10">
      {/* Screen-reader live announcement for predictions */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {result &&
          (lowConfidence
            ? `${msg.lowConfidenceMessage}. Top guess: ${msg.classes[result.predicted_class]} at ${Math.round(result.confidence * 100)} percent.`
            : `Identified material: ${msg.classes[result.predicted_class]} with ${Math.round(result.confidence * 100)} percent confidence. Place in ${resolvedTip?.binName}. ${resolvedTip?.tipText}`)}
      </div>

      {/* Header copy */}
      <div className="max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-4xl">
          {msg.heroTitle}
        </h1>
        <p className="mt-2.5 text-base leading-relaxed text-slate-600 dark:text-slate-300">
          {msg.heroSubtitle}
        </p>
      </div>

      {/* Main 2-column desktop workspace */}
      <div className="mt-7 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        {/* Left column: Capture / Drag-and-drop / Preview */}
        <section aria-label="Image upload and preview" className="lg:col-span-7">
          <input
            ref={mobileCameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            aria-label="Take photo with device camera"
            onChange={(e) => handleFileSelect(e.target.files?.[0])}
          />
          <input
            ref={uploadInputRef}
            data-testid="file-upload-input"
            type="file"
            accept=".jpg,.jpeg,.png,.heic,.heif,image/jpeg,image/png,image/heic,image/heif"
            className="hidden"
            aria-label="Upload waste item image"
            onChange={(e) => handleFileSelect(e.target.files?.[0])}
          />

          {!previewUrl ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`rounded-3xl border-2 border-dashed p-6 sm:p-8 transition-colors ${
                isDragging
                  ? 'border-[#1E8E5A] bg-emerald-50/70 dark:bg-emerald-950/30'
                  : 'border-slate-300 dark:border-slate-700 bg-[#F7F9F8] dark:bg-[#151F1B]'
              }`}
            >
              <div className="mx-auto flex max-w-md flex-col items-center text-center py-4">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100/80 text-[#1E8E5A] dark:bg-emerald-950/80 dark:text-[#34B377]">
                  <ImageUp className="h-7 w-7" aria-hidden="true" />
                </div>

                <p className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">
                  {msg.dropHint}
                </p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {msg.fileSpec}
                </p>

                <div className="mt-7 grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={handleTakePhotoClick}
                    className="inline-flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#1E8E5A] px-5 py-3.5 text-base font-semibold text-white shadow-xs transition-all hover:bg-[#167448] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E8E5A] whitespace-nowrap"
                  >
                    <Camera className="h-5 w-5" aria-hidden="true" />
                    {msg.takePhoto}
                  </button>

                  <button
                    type="button"
                    onClick={() => uploadInputRef.current?.click()}
                    className="inline-flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1411] px-5 py-3.5 text-base font-semibold text-slate-900 dark:text-slate-100 transition-all hover:bg-slate-50 dark:hover:bg-slate-800/70 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E8E5A] whitespace-nowrap"
                  >
                    <Upload className="h-5 w-5" aria-hidden="true" />
                    {msg.uploadImage}
                  </button>
                </div>

                <p className="mt-5 text-xs text-slate-500 dark:text-slate-400">
                  Photos are analyzed in memory and never stored unless you sign in and opt in.
                </p>
              </div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800 bg-[#F7F9F8] dark:bg-[#151F1B]">
              <div className="relative aspect-4/3 w-full bg-slate-100 dark:bg-[#0D1411]">
                <img
                  src={previewUrl}
                  alt="Selected waste item preview"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              </div>

              <div className="p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="truncate max-w-[240px] font-medium text-slate-700 dark:text-slate-200">
                    {selectedFile?.name}
                  </span>
                  <span className="font-mono-tabular">
                    {selectedFile ? `${(selectedFile.size / (1024 * 1024)).toFixed(2)} MB` : ''}
                  </span>
                </div>

                {user && profile?.keep_images && (
                  <label className="mt-4 flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={savePhotoToHistory}
                      onChange={(e) => setSavePhotoToHistory(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-[#1E8E5A] focus:ring-[#1E8E5A]"
                    />
                    Save thumbnail to my private scan history
                  </label>
                )}

                <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                  <button
                    type="button"
                    data-testid="analyze-button"
                    onClick={handleAnalyze}
                    disabled={isAnalyzing}
                    className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#1E8E5A] px-6 py-3 text-base font-semibold text-white transition-all hover:bg-[#167448] disabled:opacity-60 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E8E5A] whitespace-nowrap"
                  >
                    {isAnalyzing ? (
                      <>
                        <RefreshCw className="h-5 w-5 animate-spin" aria-hidden="true" />
                        {msg.analyzing}
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-5 w-5" aria-hidden="true" />
                        {msg.analyze}
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleRetake}
                    disabled={isAnalyzing}
                    className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1411] px-5 py-3 text-base font-semibold text-slate-800 dark:text-slate-100 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    {msg.retake}
                  </button>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-3 rounded-2xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 p-4 text-sm text-rose-900 dark:text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
              <div className="flex-1">
                <p className="font-semibold">Could not analyze image</p>
                <p className="mt-0.5 leading-relaxed">{error}</p>
              </div>
            </div>
          )}

          <div className="mt-8">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                {msg.sampleItemsTitle}
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                One tap loads into preview
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {SAMPLE_ITEMS.map((sample) => (
                <button
                  key={sample.material}
                  type="button"
                  onClick={() => handleLoadSample(sample)}
                  className="group overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151F1B] text-left transition-colors hover:border-[#1E8E5A] dark:hover:border-[#34B377] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E8E5A]"
                >
                  <div className="aspect-4/3 w-full overflow-hidden bg-slate-100 dark:bg-slate-900">
                    <img
                      src={sample.src}
                      alt={sample.label}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                  </div>
                  <div className="px-3 py-2.5">
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {sample.label}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Right column: Results panel / Loading skeleton / Empty guidance */}
        <section aria-label="Classification results" className="lg:col-span-5">
          {isAnalyzing ? (
            <div
              aria-busy="true"
              aria-label="Analyzing photo"
              className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151F1B] p-6 space-y-6"
            >
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
                <div className="flex-1 space-y-2.5">
                  <div className="h-5 w-32 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-4 w-48 animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
                </div>
              </div>
              <div className="space-y-2">
                <div className="h-3 w-24 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-3 w-full animate-pulse rounded-full bg-slate-100 dark:bg-slate-800/70" />
              </div>
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="h-4 w-40 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-16 w-full animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/70" />
              </div>
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="h-3 w-32 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-3 w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
                <div className="h-3 w-4/5 animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
                <div className="h-3 w-3/5 animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
              </div>
            </div>
          ) : result ? (
            <div
              data-testid="classification-result"
              className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151F1B] p-6"
            >
              <div className="flex items-start gap-4">
                <div
                  className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${MATERIAL_META[result.predicted_class].bgLight} ${MATERIAL_META[result.predicted_class].bgDark} ${MATERIAL_META[result.predicted_class].textLight} ${MATERIAL_META[result.predicted_class].textDark}`}
                >
                  <MaterialIcon material={result.predicted_class} className="h-7 w-7" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Predicted material
                  </p>
                  <h2
                    data-testid="predicted-class"
                    className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50"
                  >
                    {msg.classes[result.predicted_class]}
                  </h2>
                  {resolvedTip && (
                    <p className="mt-1 text-sm font-medium text-[#1E8E5A] dark:text-[#34B377]">
                      {resolvedTip.binName}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-6">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {msg.confidence}
                  </span>
                  <span
                    data-testid="confidence-percent"
                    className="font-mono-tabular text-base font-semibold text-slate-900 dark:text-slate-100"
                  >
                    {Math.round(result.confidence * 100)}%
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label={`${msg.confidence} for ${msg.classes[result.predicted_class]}`}
                  aria-valuenow={Math.round(result.confidence * 100)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
                >
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      lowConfidence
                        ? 'bg-amber-500'
                        : 'bg-[#1E8E5A] dark:bg-[#34B377]'
                    }`}
                    style={{ width: `${Math.max(4, Math.round(result.confidence * 100))}%` }}
                  />
                </div>
              </div>

              <div className="mt-6 border-t border-slate-100 dark:border-slate-800 pt-5">
                {lowConfidence ? (
                  <div
                    role="status"
                    data-testid="low-confidence-banner"
                    className="flex items-start gap-3 rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 p-4 text-amber-950 dark:text-amber-100"
                  >
                    <AlertTriangle
                      className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-sm font-semibold">{msg.lowConfidenceTitle}</p>
                      <p className="mt-1 text-sm leading-relaxed">
                        {msg.lowConfidenceMessage}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 text-sm">
                        {msg.disposalTip}
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate('settings')}
                        className="text-xs font-medium text-[#1E8E5A] dark:text-[#34B377] hover:underline whitespace-nowrap"
                      >
                        {activeRegionLabel}
                      </button>
                    </div>
                    <p
                      data-testid="disposal-tip"
                      className="mt-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200"
                    >
                      {resolvedTip?.tipText}
                    </p>
                  </div>
                )}
              </div>

              <div
                className="mt-6 border-t border-slate-100 dark:border-slate-800 pt-5"
                role="region"
                aria-label={msg.topPredictions}
              >
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {msg.topPredictions}
                </h3>
                <ul
                  data-testid="top3-chart"
                  aria-label="Top three predicted material probabilities"
                  className="mt-3 space-y-3"
                >
                  {result.top_3.map((entry, idx) => {
                    const pct = Math.round(entry.confidence * 100);
                    return (
                      <li key={entry.class}>
                        <div className="flex items-center justify-between text-xs">
                          <span
                            className={`font-medium ${
                              idx === 0
                                ? 'text-slate-900 dark:text-slate-100'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {msg.classes[entry.class]}
                          </span>
                          <span className="font-mono-tabular text-slate-600 dark:text-slate-300">
                            {pct}%
                          </span>
                        </div>
                        <div
                          role="img"
                          aria-label={`${msg.classes[entry.class]} probability ${pct} percent`}
                          className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
                        >
                          <div
                            className={`h-full rounded-full ${
                              idx === 0
                                ? MATERIAL_META[entry.class].barColor
                                : 'bg-slate-400 dark:bg-slate-600'
                            }`}
                            style={{ width: `${Math.max(2, pct)}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="mt-6 border-t border-slate-100 dark:border-slate-800 pt-5">
                {correctionMessage ? (
                  <div className="flex items-start gap-2.5 text-sm text-[#1E8E5A] dark:text-[#34B377]">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <p>{correctionMessage}</p>
                  </div>
                ) : !showCorrection ? (
                  <button
                    type="button"
                    onClick={() => setShowCorrection(true)}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    {msg.wrongResult}
                  </button>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Select the correct material
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowCorrection(false)}
                        className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                      >
                        Cancel
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {WASTE_CLASSES.map((cls) => {
                        const active = selectedCorrection === cls;
                        return (
                          <button
                            key={cls}
                            type="button"
                            onClick={() => setSelectedCorrection(cls)}
                            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                              active
                                ? 'border-[#1E8E5A] bg-emerald-50 text-[#1E8E5A] dark:border-[#34B377] dark:bg-emerald-950/60 dark:text-[#34B377]'
                                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                            {msg.classes[cls]}
                          </button>
                        );
                      })}
                    </div>

                    {user ? (
                      <>
                        <label className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={consentChecked}
                            onChange={(e) => setConsentChecked(e.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#1E8E5A] focus:ring-[#1E8E5A]"
                          />
                          <span>
                            I agree to store and share my material correction with my account to improve model training accuracy.
                          </span>
                        </label>

                        {correctionError && (
                          <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                            {correctionError}
                          </p>
                        )}

                        <button
                          type="button"
                          onClick={handleSubmitCorrection}
                          disabled={correctionSaving}
                          className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#1E8E5A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#167448] disabled:opacity-50"
                        >
                          {correctionSaving ? 'Saving correction…' : 'Save correction'}
                        </button>
                      </>
                    ) : (
                      <div className="rounded-xl bg-[#F7F9F8] dark:bg-[#0D1411] p-3.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        <p>
                          Corrections are only stored when you are signed in and have agreed to share them.
                        </p>
                        <button
                          type="button"
                          onClick={() => onNavigate('account')}
                          className="mt-2 font-semibold text-[#1E8E5A] dark:text-[#34B377] hover:underline"
                        >
                          Sign in to save corrections →
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 dark:border-slate-800 pt-4 text-xs text-slate-500 dark:text-slate-400">
                <span>Model: {result.model_name || 'EcoSort MobileNetV2-v1'}</span>
                <span aria-hidden="true">·</span>
                <span>Rules: {activeRegionLabel}</span>
              </div>
            </div>
          ) : (
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151F1B] p-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-[#1E8E5A] dark:bg-emerald-950/60 dark:text-[#34B377]">
                  <Info className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Tips for an accurate scan
                </h2>
              </div>

              <ul className="mt-4 space-y-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                <li>Place one item at a time in the center of the frame.</li>
                <li>Use bright, even daylight and avoid heavy shadows or glare.</li>
                <li>
                  Results below 60% confidence prompt you to check the recycling label instead of guessing.
                </li>
              </ul>

              <div className="mt-6 border-t border-slate-100 dark:border-slate-800 pt-5">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Recognized material classes
                </p>
                <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                  {WASTE_CLASSES.map((cls) => (
                    <div key={cls} className="flex items-center gap-2">
                      <span
                        className={`flex h-7 w-7 items-center justify-center rounded-lg ${MATERIAL_META[cls].bgLight} ${MATERIAL_META[cls].bgDark} ${MATERIAL_META[cls].textLight} ${MATERIAL_META[cls].textDark}`}
                      >
                        <MaterialIcon material={cls} className="h-4 w-4" />
                      </span>
                      <span>{msg.classes[cls]}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      <CameraModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => handleFileSelect(file)}
      />
    </div>
  );
}

export const WASTE_CLASSES = [
  'cardboard',
  'glass',
  'metal',
  'paper',
  'plastic',
  'trash',
] as const;

export type WasteClass = (typeof WASTE_CLASSES)[number];

export type RegionCode = 'generic' | 'in' | 'us' | 'eu' | 'uk' | 'ca' | 'jp';

export type LanguageCode = 'en' | 'hi' | 'es' | 'fr' | 'de';

export type AppPage = 'scan' | 'history' | 'about' | 'settings' | 'account';

export interface ClassProbability {
  class: WasteClass;
  confidence: number;
}

export interface ClassificationResult {
  predicted_class: WasteClass;
  confidence: number;
  probabilities: Record<WasteClass, number>;
  top_3: ClassProbability[];
  low_confidence: boolean;
  model_name?: string;
}

export interface TipEntry {
  bin: Record<string, string>;
  default: Record<string, string>;
  regions: Record<string, Record<string, string>>;
}

export interface TipsConfig {
  version: string;
  confidence_threshold: number;
  classes: WasteClass[];
  regions: Array<{ code: RegionCode; label: string }>;
  tips: Record<WasteClass, TipEntry>;
}

export interface PerClassMetric {
  class: WasteClass;
  precision: number;
  recall: number;
  f1: number;
  support: number;
}

export interface MetricsConfig {
  model_name: string;
  architecture: string;
  input_resolution: string;
  num_classes: number;
  classes: WasteClass[];
  dataset_name: string;
  eval_samples: number;
  last_evaluated: string;
  test_accuracy: number;
  macro_f1: number;
  confidence_threshold: number;
  per_class_metrics: PerClassMetric[];
}

export interface UserProfile {
  user_id: string;
  display_name: string;
  region: RegionCode;
  share_corrections: boolean;
  keep_images: boolean;
  created_at: string;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName?: string;
}

export interface ScanRecord {
  id: string;
  user_id: string;
  item_name: string;
  image_path: string | null;
  predicted_class: WasteClass;
  confidence: number;
  corrected_class: WasteClass | null;
  region: RegionCode;
  created_at: string;
}

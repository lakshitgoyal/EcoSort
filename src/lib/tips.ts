import defaultTipsJson from '../../config/tips.json';
import defaultMetricsJson from '../../config/metrics.json';
import type {
  LanguageCode,
  MetricsConfig,
  RegionCode,
  TipsConfig,
  WasteClass,
} from '../types';

export const CONFIDENCE_THRESHOLD = 0.6;

export const FALLBACK_TIPS_CONFIG = defaultTipsJson as unknown as TipsConfig;
export const FALLBACK_METRICS_CONFIG = defaultMetricsJson as unknown as MetricsConfig;

export interface ResolvedTip {
  binName: string;
  tipText: string;
  isRegionalVariant: boolean;
  regionCode: RegionCode;
}

/**
 * Look up disposal tip and bin label from config/tips.json.
 * Prefers regional variant when defined for the selected region and language,
 * falling back cleanly to the generic default tip in the active language or English.
 */
export function lookupDisposalTip(
  config: TipsConfig,
  material: WasteClass,
  region: RegionCode = 'generic',
  language: LanguageCode = 'en'
): ResolvedTip {
  const entry = config.tips[material];
  if (!entry) {
    return {
      binName: 'Local Recycling Guidance',
      tipText: 'Check your local municipal guidelines before disposing of this item.',
      isRegionalVariant: false,
      regionCode: 'generic',
    };
  }

  const binName = entry.bin[language] || entry.bin.en || 'Recycling Bin';

  if (region !== 'generic') {
    const regional = entry.regions?.[region];
    if (regional) {
      const localizedRegional = regional[language] || regional.en;
      if (localizedRegional) {
        return {
          binName,
          tipText: localizedRegional,
          isRegionalVariant: true,
          regionCode: region,
        };
      }
    }
  }

  const defaultText =
    entry.default[language] ||
    entry.default.en ||
    'Check your local recycling rules for this material.';

  return {
    binName,
    tipText: defaultText,
    isRegionalVariant: false,
    regionCode: 'generic',
  };
}

export function isLowConfidence(
  confidence: number,
  threshold: number = CONFIDENCE_THRESHOLD
): boolean {
  return confidence < threshold;
}

export async function fetchTipsConfig(): Promise<TipsConfig> {
  try {
    const res = await fetch('/api/config/tips');
    if (!res.ok) throw new Error('Failed to load tips config');
    return (await res.json()) as TipsConfig;
  } catch {
    return FALLBACK_TIPS_CONFIG;
  }
}

export async function fetchMetricsConfig(): Promise<MetricsConfig> {
  try {
    const res = await fetch('/api/config/metrics');
    if (!res.ok) throw new Error('Failed to load metrics config');
    return (await res.json()) as MetricsConfig;
  } catch {
    return FALLBACK_METRICS_CONFIG;
  }
}

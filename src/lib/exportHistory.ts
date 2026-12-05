import type { LanguageCode, RegionCode, ScanRecord, TipsConfig } from '../types';
import { lookupDisposalTip } from './tips';

/**
 * Neutralize spreadsheet formula injection and apply RFC-4180 CSV escaping.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildHistoryCsv(
  scans: ScanRecord[],
  tipsConfig: TipsConfig,
  region: RegionCode,
  language: LanguageCode
): string {
  const headers = [
    'Scan ID',
    'Item',
    'Material Class',
    'Confidence (%)',
    'Disposal Bin',
    'Corrected Class',
    'Region',
    'Scanned At (ISO)',
  ];

  const rows = scans.map((scan) => {
    const tip = lookupDisposalTip(
      tipsConfig,
      scan.predicted_class,
      (scan.region as RegionCode) || region,
      language
    );
    return [
      scan.id,
      scan.item_name,
      scan.predicted_class,
      (scan.confidence * 100).toFixed(1),
      tip.binName,
      scan.corrected_class || '',
      scan.region || region,
      scan.created_at,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
}

export function buildHistoryJson(
  scans: ScanRecord[],
  tipsConfig: TipsConfig,
  region: RegionCode,
  language: LanguageCode
): string {
  const exportPayload = scans.map((scan) => {
    const tip = lookupDisposalTip(
      tipsConfig,
      scan.predicted_class,
      (scan.region as RegionCode) || region,
      language
    );
    return {
      id: scan.id,
      item_name: scan.item_name,
      predicted_class: scan.predicted_class,
      confidence_percent: Number((scan.confidence * 100).toFixed(1)),
      disposal_bin: tip.binName,
      corrected_class: scan.corrected_class,
      region: scan.region || region,
      created_at: scan.created_at,
    };
  });
  return JSON.stringify(exportPayload, null, 2);
}

export function triggerFileDownload(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

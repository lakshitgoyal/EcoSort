import { describe, expect, it } from 'vitest';
import type { ScanRecord } from '../../types';
import { buildHistoryCsv, buildHistoryJson, escapeCsvCell } from '../exportHistory';
import { FALLBACK_TIPS_CONFIG } from '../tips';

const SAMPLE_SCANS: ScanRecord[] = [
  {
    id: 'scan-1',
    user_id: 'user_123',
    item_name: 'Shipping box',
    image_path: null,
    predicted_class: 'cardboard',
    confidence: 0.942,
    corrected_class: null,
    region: 'in',
    created_at: '2026-12-01T10:30:00.000Z',
  },
  {
    id: 'scan-2',
    user_id: 'user_123',
    item_name: '=SUM(A1:A2)',
    image_path: null,
    predicted_class: 'plastic',
    confidence: 0.815,
    corrected_class: 'glass',
    region: 'generic',
    created_at: '2026-12-02T14:00:00.000Z',
  },
];

describe('History export utilities', () => {
  it('neutralizes CSV formula injection and quotes commas cleanly', () => {
    expect(escapeCsvCell('=1+1')).toBe("'=1+1");
    expect(escapeCsvCell('+cmd')).toBe("'+cmd");
    expect(escapeCsvCell('Paper, Cardboard')).toBe('"Paper, Cardboard"');
  });

  it('builds a valid CSV table with headers and sanitized rows', () => {
    const csv = buildHistoryCsv(SAMPLE_SCANS, FALLBACK_TIPS_CONFIG, 'in', 'en');
    const lines = csv.split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('Scan ID,Item,Material Class,Confidence (%)');
    expect(lines[1]).toContain('Shipping box,cardboard,94.2');
    expect(lines[2]).toContain("'=SUM(A1:A2)");
    expect(lines[2]).toContain('glass');
  });

  it('builds a structured JSON export with rounded confidence percentages', () => {
    const raw = buildHistoryJson(SAMPLE_SCANS, FALLBACK_TIPS_CONFIG, 'in', 'en');
    const parsed = JSON.parse(raw) as Array<{ id: string; confidence_percent: number }>;
    expect(parsed).toHaveLength(2);
    expect(parsed[0].id).toBe('scan-1');
    expect(parsed[0].confidence_percent).toBe(94.2);
  });
});

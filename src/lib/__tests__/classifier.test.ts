import { describe, expect, it } from 'vitest';
import { WASTE_CLASSES } from '../../types';
import {
  MAX_UPLOAD_BYTES,
  buildResultFromVector,
  mapHttpErrorMessage,
  validateImageFile,
} from '../classifier';

function mockFile(name: string, type: string, size: number): File {
  return {
    name,
    type,
    size,
  } as unknown as File;
}

describe('Client file validation', () => {
  it('accepts valid JPG, PNG, and HEIC images under 10 MB', () => {
    expect(validateImageFile(mockFile('box.jpg', 'image/jpeg', 120_000))).toBeNull();
    expect(validateImageFile(mockFile('jar.png', 'image/png', 250_000))).toBeNull();
    expect(validateImageFile(mockFile('can.heic', 'image/heic', 500_000))).toBeNull();
  });

  it('rejects empty files with 400', () => {
    const err = validateImageFile(mockFile('empty.jpg', 'image/jpeg', 0));
    expect(err?.status).toBe(400);
  });

  it('rejects files over 10 MB with 413', () => {
    const err = validateImageFile(mockFile('huge.jpg', 'image/jpeg', MAX_UPLOAD_BYTES + 1));
    expect(err?.status).toBe(413);
  });

  it('rejects unsupported MIME types and extensions with 415', () => {
    const err = validateImageFile(mockFile('doc.pdf', 'application/pdf', 20_000));
    expect(err?.status).toBe(415);
  });
});

describe('Classifier output normalization & error mapping', () => {
  it('normalizes 6-class vectors, preserves exact class order, and ranks top 3', () => {
    const result = buildResultFromVector([0.1, 0.2, 0.7, 0.05, 0.15, 0.0], 'mock_stub');
    expect(Object.keys(result.probabilities)).toEqual([...WASTE_CLASSES]);
    expect(result.predicted_class).toBe('metal');
    expect(result.top_3).toHaveLength(3);
    expect(result.top_3[0].class).toBe('metal');
    expect(result.top_3[1].class).toBe('glass');
    expect(result.top_3[2].class).toBe('plastic');
    expect(result.low_confidence).toBe(true); // 0.7 / 1.2 = 0.5833 < 0.60
  });

  it('throws on incorrect vector length', () => {
    expect(() => buildResultFromVector([0.5, 0.5], 'mock_stub')).toThrow();
  });

  it('maps HTTP 400, 413, 415, 429, and 500 codes to clear user messages', () => {
    expect(mapHttpErrorMessage(400)).toMatch(/valid image/i);
    expect(mapHttpErrorMessage(413)).toMatch(/10 MB/i);
    expect(mapHttpErrorMessage(415)).toMatch(/JPG, PNG, or HEIC/i);
    expect(mapHttpErrorMessage(429)).toMatch(/wait a minute/i);
    expect(mapHttpErrorMessage(500)).toMatch(/error/i);
  });
});

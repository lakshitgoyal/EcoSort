import { describe, expect, it } from 'vitest';
import { WASTE_CLASSES } from '../../types';
import {
  CONFIDENCE_THRESHOLD,
  FALLBACK_TIPS_CONFIG,
  isLowConfidence,
  lookupDisposalTip,
} from '../tips';

describe('Disposal tip lookup', () => {
  it('defines tips for all 6 classes in exact order', () => {
    expect(FALLBACK_TIPS_CONFIG.classes).toEqual([...WASTE_CLASSES]);
    for (const cls of WASTE_CLASSES) {
      const tip = lookupDisposalTip(FALLBACK_TIPS_CONFIG, cls, 'generic', 'en');
      expect(tip.binName.length).toBeGreaterThan(0);
      expect(tip.tipText.length).toBeGreaterThan(10);
      expect(tip.isRegionalVariant).toBe(false);
    }
  });

  it('lists India as the first region immediately after Generic (Default)', () => {
    expect(FALLBACK_TIPS_CONFIG.regions[0].code).toBe('generic');
    expect(FALLBACK_TIPS_CONFIG.regions[1].code).toBe('in');
    expect(FALLBACK_TIPS_CONFIG.regions[1].label).toBe('India');
  });

  it('returns India regional tips in both English and Hindi', () => {
    const inEn = lookupDisposalTip(FALLBACK_TIPS_CONFIG, 'cardboard', 'in', 'en');
    const inHi = lookupDisposalTip(FALLBACK_TIPS_CONFIG, 'cardboard', 'in', 'hi');
    expect(inEn.isRegionalVariant).toBe(true);
    expect(inEn.regionCode).toBe('in');
    expect(inEn.tipText.toLowerCase()).toContain('dry waste');
    expect(inHi.isRegionalVariant).toBe(true);
    expect(inHi.binName).toContain('नीला');
    expect(inHi.tipText).toContain('गत्ते');
  });

  it('returns localized default tip for Hindi and Spanish in generic region', () => {
    const hiTip = lookupDisposalTip(FALLBACK_TIPS_CONFIG, 'plastic', 'generic', 'hi');
    const esTip = lookupDisposalTip(FALLBACK_TIPS_CONFIG, 'glass', 'generic', 'es');
    expect(hiTip.binName).toContain('प्लास्टिक');
    expect(esTip.binName).toContain('Vidrio');
  });

  it('flags predictions below 60% confidence as low confidence', () => {
    expect(CONFIDENCE_THRESHOLD).toBe(0.6);
    expect(isLowConfidence(0.599)).toBe(true);
    expect(isLowConfidence(0.6)).toBe(false);
    expect(isLowConfidence(0.92)).toBe(false);
  });
});

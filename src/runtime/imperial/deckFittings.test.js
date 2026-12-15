import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FITTINGS, fileOf, scaleOf } from './deckFittings';

describe('the new rooms’ fittings', () => {
  it('has a committed file for every fitting at every level: Low draws the same things, a lighter cut', () => {
    for (const name of Object.keys(FITTINGS)) {
      for (const level of ['ultra', 'high', 'mid', 'low']) expect(existsSync(`public${fileOf(name, level)}`), fileOf(name, level)).toBe(true);
    }
    expect(fileOf('seat', 'low')).toMatch(/\.lo\.glb$/);
    expect(fileOf('seat', 'ultra')).toMatch(/\.ultra\.glb$/);
    expect(fileOf('seat', 'nothing listed')).toBe(fileOf('seat', 'high'));
  });
  it('stands each at its real size: a seat’s back to 1.2 m, a yoke’s grips at 1.08 m, a 0.22 m handset, a 2.7 m capacitor', () => {
    // the models come 1.9 units along their longest side
    expect(scaleOf('seat', 1.9) * 1.9).toBeCloseTo(1.2);
    expect(scaleOf('yoke', 1.9) * 1.9).toBeCloseTo(1.08);
    expect(scaleOf('handset', 1.9) * 1.9).toBeCloseTo(0.22);
    expect(scaleOf('capacitor', 1.9) * 1.9).toBeCloseTo(2.7);
    expect(scaleOf('seat', 0)).toBe(1);
  });
  it('lights the capacitor’s own gauge paint and nothing else’s', () => {
    expect(FITTINGS.capacitor.glow).toBeGreaterThan(0);
    for (const name of ['seat', 'yoke', 'handset']) expect(FITTINGS[name].glow).toBeUndefined();
  });
});

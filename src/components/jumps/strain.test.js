import { describe, expect, it } from 'vitest';
import { T } from '../hyperspace3d/timeline';
import { STRAIN, strainAt, strainOf } from './strain';

describe('strainOf', () => {
  it('is how hard the hole had the ship, 0 to 1, or 0 for none', () => {
    expect(strainOf(0.5)).toBe(0.5);
    expect(strainOf(1.4)).toBe(1);
    expect(strainOf(0)).toBe(0);
    expect(strainOf(-0.3)).toBe(0);
    expect(strainOf(undefined)).toBe(0);
    expect(strainOf(NaN)).toBe(0);
  });
});

describe('strainAt', () => {
  it('draws nothing for an unstrained jump, or once the tunnel opens', () => {
    expect(strainAt(0, 200).gone).toBe(true);
    expect(strainAt(0.6, T.tunnel).gone).toBe(true);
  });

  it('holds the hole while the jump drifts, wider the harder it held', () => {
    const weak = strainAt(0.2, T.drift);
    const hard = strainAt(1, T.drift);
    expect(weak.hole).toBeGreaterThan(STRAIN.hole);
    expect(hard.hole).toBeCloseTo(STRAIN.hole + STRAIN.more, 6);
    expect(hard.hole).toBeGreaterThan(weak.hole);
    expect(hard.burst).toBe(0);
  });

  it('draws the hole in as the jump accelerates, and tears it open at the flash', () => {
    const drift = strainAt(0.8, T.drift);
    const late = strainAt(0.8, T.flash - 50);
    const torn = strainAt(0.8, T.flash + 100);
    expect(late.hole).toBeLessThan(drift.hole);
    expect(torn.hole).toBe(0);
    expect(torn.burst).toBeGreaterThan(STRAIN.hole);
    expect(torn.flare).toBeGreaterThan(0);
    expect(strainAt(0.8, T.tunnel - 1).flare).toBeLessThan(0.01);
  });

  it('fades in from its first frame, and shakes within its reach', () => {
    expect(strainAt(0.5, 0).show).toBe(0);
    expect(strainAt(0.5, STRAIN.fadeIn).show).toBe(1);
    for (let ms = 0; ms < T.tunnel; ms += 37) {
      const f = strainAt(1, ms);
      expect(Math.abs(f.x)).toBeLessThanOrEqual(STRAIN.shake);
      expect(Math.abs(f.y)).toBeLessThanOrEqual(STRAIN.shake);
    }
  });
});

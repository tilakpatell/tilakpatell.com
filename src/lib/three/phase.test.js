import { describe, expect, it } from 'vitest';
import { PHASE, PHASE_GLSL, hg, lift } from './phase';

// the sphere's mean of f(cos θ): half the integral of f over c from −1 to 1
const mean = (f, n = 20000) => {
  let s = 0;
  for (let i = 0; i < n; i++) s += f(-1 + (2 * (i + 0.5)) / n);
  return s / n;
};

describe('the phase', () => {
  it('averages 1 over the sphere, whatever g, so the dust is no brighter on the whole', () => {
    for (const g of [0, 0.3, 0.5, 0.7]) expect(mean((c) => hg(c, g))).toBeCloseTo(1, 3);
    for (const p of Object.values(PHASE)) expect(mean((c) => lift(c, p))).toBeCloseTo(1, 3);
  });

  it('is even at g 0, and brightest looking at the star, dimmest with it behind', () => {
    expect(hg(0.3, 0)).toBeCloseTo(1, 12);
    for (const p of Object.values(PHASE)) {
      expect(lift(1, p)).toBeGreaterThan(2);
      expect(lift(-1, p)).toBeLessThan(0.75);
      expect(lift(-1, p)).toBeGreaterThan(0.4);
      expect(lift(0.5, p)).toBeGreaterThan(lift(0, p));
    }
  });

  it('is the same sum in GLSL', () => {
    expect(PHASE_GLSL).toContain('float hgPhase(float c, float g)');
    expect(PHASE_GLSL).toContain('(1.0 - g * g) / (k * sqrt(k))');
    expect(PHASE_GLSL).toContain('1.0 + weight * (hgPhase(c, g) - 1.0)');
  });
});

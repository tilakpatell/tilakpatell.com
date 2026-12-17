import { describe, expect, it } from 'vitest';
import { RING_LIGHT, RING_LIGHT_GLSL, ringPhase, ringReflect, ringShine, ringThroughSlant } from './ringLight';

// the mean of the phase over the sphere: ½ ∫ P dcos
const sphereMean = (dust) => {
  let m = 0;
  const n = 20000;
  for (let i = 0; i < n; i++) m += ringPhase(-1 + (2 * (i + 0.5)) / n, dust);
  return m / n;
};

describe('a ring’s light', () => {
  it('scatters, over every way, what it takes in (the phase’s mean is 1, less the surge)', () => {
    expect(sphereMean(1)).toBeCloseTo(1, 2);
    // (the opposition surge adds a few per cent at the very back)
    expect(sphereMean(0)).toBeGreaterThan(0.99);
    expect(sphereMean(0)).toBeLessThan(1.02);
  });
  it('throws big ice back toward the sun and dust forward', () => {
    expect(ringPhase(1, 0)).toBeGreaterThan(ringPhase(-0.9, 0) * 10);
    expect(ringPhase(-0.95, 1)).toBeGreaterThan(ringPhase(1, 1) * 10);
  });
  it('is dark where there is nothing and the unlit face dark where the ring is thickest', () => {
    const at = { albedo: 0.6, dust: 0, mu0: 0.4, mu: 0.6, cosPhase: 0.3 };
    expect(ringReflect({ ...at, tau: 0, lit: true })).toBe(0);
    expect(ringReflect({ ...at, tau: 0, lit: false })).toBe(0);
    expect(ringReflect({ ...at, tau: 50, lit: false })).toBeLessThan(1e-6);
    // (the unlit face is brightest where τ is about the slant, as Cassini saw the A ring outshine the B from below)
    const mid = ringReflect({ ...at, tau: 0.5, lit: false });
    expect(mid).toBeGreaterThan(ringReflect({ ...at, tau: 3, lit: false }) * 5);
    expect(mid).toBeGreaterThan(ringReflect({ ...at, tau: 0.02, lit: false }));
    // (the lit face only brightens as it thickens, to the semi-infinite layer's)
    let last = 0;
    for (const tau of [0.01, 0.1, 0.5, 1, 2, 5]) {
      const v = ringReflect({ ...at, tau, lit: true });
      expect(v).toBeGreaterThan(last);
      last = v;
    }
    const P = ringPhase(0.3, 0);
    expect(ringReflect({ ...at, tau: 60, lit: true })).toBeCloseTo((0.6 * P * 0.4) / (4 * (0.4 + 0.6)) + RING_LIGHT.multiple * 0.36 * 0.4 * 0.5, 6);
  });
  it('is continuous where the eye’s slant meets the sun’s on the unlit face', () => {
    const at = { tau: 0.7, albedo: 0.5, dust: 0.2, mu0: 0.5, cosPhase: -0.2, lit: false };
    expect(ringReflect({ ...at, mu: 0.5 })).toBeCloseTo(ringReflect({ ...at, mu: 0.50002 }), 5);
  });
  it('lets e^−τ/μ through, the grazing slant held finite', () => {
    expect(ringThroughSlant(1, 1)).toBeCloseTo(Math.exp(-1), 12);
    expect(ringThroughSlant(1, 0)).toBeCloseTo(Math.exp(-1 / RING_LIGHT.grazing), 12);
  });
  it('takes the planet’s day side’s light, falling off as the square of the distance', () => {
    const near = ringShine({ tau: 1, albedo: 0.5, at: 1.2, radius: 1, sunUp: 1 });
    const far = ringShine({ tau: 1, albedo: 0.5, at: 2.4, radius: 1, sunUp: 1 });
    expect(near / far).toBeCloseTo(4, 6);
    expect(ringShine({ tau: 1, albedo: 0.5, at: 1.2, radius: 1, sunUp: -1 })).toBe(0);
  });
  it('is the same sums in GLSL', () => {
    for (const k of ['ringPhase', 'ringReflect', 'ringThroughSlant', 'ringShine']) expect(RING_LIGHT_GLSL).toContain(`float ${k}(`);
    expect(RING_LIGHT_GLSL).toContain(String(RING_LIGHT.dustG));
    expect(RING_LIGHT_GLSL).toContain('0.8488263632');
    expect(8 / (3 * Math.PI)).toBeCloseTo(0.8488263632, 9);
  });
});

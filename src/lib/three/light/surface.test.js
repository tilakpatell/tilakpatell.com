import { describe, expect, it } from 'vitest';
import { SURFACE, SURFACE_GLSL, bounceGain, horizonFade, microShadow, multiBounce, normalVariance, specularAA } from './surface';

describe('lighting engine v2’s surface terms (the papers’ own numbers)', () => {
  it('widens the lobe by the normal’s spread, never narrows it, and caps the spread (Kaplanyan & Hill 2016)', () => {
    expect(specularAA(0.5, 0)).toBe(0.5);
    expect(specularAA(0.1, 0.05)).toBeGreaterThan(0.1);
    // (alpha² + variance, back to perceptual: 0.1⁴ + 0.05 → its fourth root)
    expect(specularAA(0.1, 0.05)).toBeCloseTo((0.1 ** 4 + 0.05) ** 0.25, 10);
    expect(specularAA(1, 0.18)).toBe(1);
    expect(normalVariance([0, 0, 0], [0, 0, 0])).toBe(0);
    expect(normalVariance([0.2, 0, 0], [0, 0.2, 0])).toBeCloseTo(0.25 * 0.08, 10);
    expect(normalVariance([4, 0, 0], [0, 4, 0])).toBe(SURFACE.specAA.max);
  });

  it('micro-shadows the direct light by the occlusion’s cone, nothing taken where the sky is open (Chan 2018)', () => {
    expect(microShadow(1, 0.3)).toBe(1);
    expect(microShadow(0, 0.9)).toBe(0);
    expect(microShadow(0.5, 0.9)).toBeCloseTo(0.4, 10);
    expect(microShadow(0.5, 0.2)).toBe(0);
  });

  it('puts the bounce back by the albedo, never darker than the occlusion, warmer on a warm albedo (Jimenez et al. 2016)', () => {
    expect(multiBounce(1, [0.5, 0.5, 0.5]).every((v) => Math.abs(v - 1) < 0.01)).toBe(true);
    const sand = multiBounce(0.4, [0.8, 0.55, 0.35]);
    expect(sand.every((v) => v >= 0.4)).toBe(true);
    expect(sand[0]).toBeGreaterThan(sand[2]);
    // (black takes no bounce: the occlusion as it was)
    expect(multiBounce(0.4, [0, 0, 0])[0]).toBeCloseTo(0.4, 10);
    // bounceGain is multiBounce over the occlusion, never under 1
    for (const ao of [0.05, 0.3, 0.7, 1]) {
      const g = bounceGain(ao, [0.8, 0.55, 0.35]);
      const m = multiBounce(ao, [0.8, 0.55, 0.35]);
      g.forEach((v, i) => expect(v * ao).toBeCloseTo(m[i], 10));
      expect(g.every((v) => v >= 1)).toBe(true);
    }
  });

  it('fades a reflection that points under the geometry’s horizon, keeps one above it (Lagarde & de Rousiers 2014)', () => {
    expect(horizonFade(0.5)).toBe(1);
    expect(horizonFade(0)).toBe(1);
    expect(horizonFade(-1)).toBe(0);
    expect(horizonFade(-0.3)).toBeCloseTo((1 - 1.3 * 0.3) ** 2, 10);
  });

  it('carries the same numbers into its GLSL', () => {
    for (const name of ['lkSpecularAA', 'lkMicroShadow', 'lkBounceGain', 'lkHorizon']) expect(SURFACE_GLSL).toContain(name);
    expect(SURFACE_GLSL).toContain('2.0404 * albedo');
    expect(SURFACE_GLSL).toContain('min(0.25 * (dot(dndx, dndx) + dot(dndy, dndy)), 0.18)');
    expect(SURFACE_GLSL).toContain('1.3 * dot(r, ng)');
  });
});

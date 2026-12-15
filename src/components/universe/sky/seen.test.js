import { describe, expect, it } from 'vitest';
import { SEEN, SEEN_GLSL, STOPS_PER_MAG, seenUniforms, setSeen } from './seen';

describe("how much of the map's sky is seen", () => {
  it('is the owner’s pick, the Curve’s count: points kept only 5.5 magnitudes over their cut, the band and gas at Astra’s, no lit frame', () => {
    expect(SEEN).toEqual({ dim: 5.5, lit: 0, band: 1 });
  });

  it('counts a magnitude as 0.4 log2 10 stops of light', () => {
    expect(STOPS_PER_MAG).toBeCloseTo(1.328771, 6);
    expect(2 ** (-STOPS_PER_MAG * 5)).toBeCloseTo(0.01, 9);
  });

  it('shares one set of uniforms with every sky material, set in one place', () => {
    const a = seenUniforms();
    expect(seenUniforms()).toBe(a);
    setSeen({ dim: 1, lit: 2, band: 0.5 });
    expect([a.uSeenDim.value, a.uSeenLit.value, a.uSeenBand.value]).toEqual([1, 2, 0.5]);
    // (a lit frame never brightens the sky, nor a band go under nothing)
    setSeen({ lit: -3, band: -1 });
    expect([a.uSeenLit.value, a.uSeenBand.value]).toEqual([0, 0]);
    setSeen(SEEN);
    expect([a.uSeenDim.value, a.uSeenLit.value, a.uSeenBand.value]).toEqual([SEEN.dim, SEEN.lit, SEEN.band]);
  });

  it('declares the uniforms its GLSL reads', () => {
    for (const name of Object.keys(seenUniforms())) expect(SEEN_GLSL).toContain(`uniform float ${name};`);
    for (const fn of ['seenMag()', 'seenStops()', 'seenLit()', 'seenDiffuse()']) expect(SEEN_GLSL).toContain(fn);
  });
});

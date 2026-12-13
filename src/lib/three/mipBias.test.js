import { describe, expect, it, vi } from 'vitest';
import { MIP_BIAS, SPATIAL_FLOOR, biasFor, spatialBias, mipBias, onMipBias, setMipBias, setMipState } from './mipBias';

describe('biasFor', () => {
  it('is log2(scale) − 1 under an upscaler', () => {
    expect(biasFor(0.5)).toBeCloseTo(-2, 6);
    expect(biasFor(0.77)).toBeCloseTo(Math.log2(0.77) - 1, 6);
    expect(biasFor(0.67, { temporal: true })).toBeCloseTo(Math.log2(0.67) - 1, 6);
  });
  it('is −0.5 at native under TRAA, and 0 at native without it or on the classic renderer', () => {
    expect(biasFor(1, { temporal: true })).toBe(-0.5);
    expect(biasFor(1)).toBe(0);
    expect(biasFor(0.5, { classic: true })).toBe(0);
    expect(MIP_BIAS._source).toMatch(/FSR2/);
  });
});

describe('setMipBias', () => {
  it('holds one value and tells whoever listens when it changes', () => {
    const fn = vi.fn();
    const off = onMipBias(fn);
    setMipBias(-1.5);
    expect(mipBias()).toBe(-1.5);
    setMipBias(-1.5);
    expect(fn).toHaveBeenCalledTimes(1);
    off();
    setMipBias(0);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(mipBias()).toBe(0);
  });
  it('takes nothing that is not a number as 0', () => {
    setMipBias(NaN);
    expect(mipBias()).toBe(0);
  });
});

describe('setMipState', () => {
  it('keeps each part from where it was last given', () => {
    setMipState({ scale: 1, temporal: true, classic: false });
    expect(mipBias()).toBe(-0.5);
    setMipState({ scale: 0.5 });
    expect(mipBias()).toBeCloseTo(-2, 6);
    setMipState({ classic: true });
    expect(mipBias()).toBe(0);
    setMipState({ scale: 1, temporal: false, classic: false });
    expect(mipBias()).toBe(0);
  });
});

describe('spatialBias', () => {
  it('is log2(scale) under the spatial upscaler, so a texel’s mip is the screen’s again', () => {
    expect(spatialBias(0.5)).toBeCloseTo(-1, 9);
    expect(spatialBias(0.75)).toBeCloseTo(Math.log2(0.75), 9);
    // (the footprint at render scale s is 1/s the screen’s: its mip plus the bias is the screen’s)
    for (const s of [0.5, 0.6, 0.83, 0.99]) expect(Math.log2(3 / s) + spatialBias(s)).toBeCloseTo(Math.log2(3), 9);
  });

  it('is nothing at native or above, and for a scale that is not one', () => {
    for (const s of [1, 1.5, 0, -1, NaN, undefined, Infinity]) expect(spatialBias(s)).toBe(0);
  });

  it('never sharpens past its floor, and is sharper the further down the picture is drawn', () => {
    expect(spatialBias(0.01)).toBe(SPATIAL_FLOOR);
    let was = spatialBias(0.2);
    for (let s = 0.21; s < 1; s += 0.01) {
      const now = spatialBias(s);
      expect(now).toBeGreaterThanOrEqual(was);
      expect(now).toBeLessThanOrEqual(0);
      was = now;
    }
  });
});

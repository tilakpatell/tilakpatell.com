import { describe, expect, it } from 'vitest';
import { BAR, filmMeasure, luma, misses, percentile } from './film-measure.mjs';

const image = (width, height, at) => {
  const data = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(at(x, y), (y * width + x) * 3);
  return { data, width, height, channels: 3 };
};

describe('luma', () => {
  it('is Rec. 709 weights over 8 bits', () => {
    expect(luma(255, 255, 255)).toBeCloseTo(1, 6);
    expect(luma(0, 0, 0)).toBe(0);
    expect(luma(0, 255, 0)).toBeCloseTo(0.7152, 4);
  });
});

describe('percentile', () => {
  it('reads a sorted list at a share of its length', () => {
    const s = Float32Array.from({ length: 101 }, (_, i) => i / 100);
    expect(percentile(s, 0.01)).toBeCloseTo(0.01, 6);
    expect(percentile(s, 0.5)).toBeCloseTo(0.5, 6);
    expect(percentile(s, 0.99)).toBeCloseTo(0.99, 6);
  });
});

describe('filmMeasure', () => {
  it('a flat grey has no spread, no saturation and no detail', () => {
    const m = filmMeasure(image(40, 30, () => [128, 128, 128]));
    expect(m.spread).toBeCloseTo(0, 6);
    expect(m.saturation).toBe(0);
    expect(m.detail).toBe(0);
    expect(m.median).toBeCloseTo(128 / 255, 4);
  });

  it('a black-to-white ramp spans the range', () => {
    const m = filmMeasure(image(256, 4, (x) => [x, x, x]));
    expect(m.dark).toBeLessThan(0.02);
    expect(m.bright).toBeGreaterThan(0.98);
    expect(m.spread).toBeGreaterThan(0.96);
  });

  it('a milky veil (the faded picture) lifts the darks and narrows the spread', () => {
    const ramp = filmMeasure(image(256, 4, (x) => [x, x, x]));
    const veil = filmMeasure(image(256, 4, (x) => { const v = Math.round(77 + x * 0.6); return [v, v, v]; }));
    expect(veil.dark).toBeGreaterThan(0.29);
    expect(veil.spread).toBeLessThan(ramp.spread * 0.65);
  });

  it('saturation is the mean of (max − min) / max', () => {
    const m = filmMeasure(image(8, 8, () => [200, 100, 100]));
    expect(m.saturation).toBeCloseTo(0.5, 6);
  });

  it('a checker has fine detail; its blur has less', () => {
    const sharp = filmMeasure(image(32, 32, (x, y) => ((x + y) % 2 ? [255, 255, 255] : [0, 0, 0])));
    const soft = filmMeasure(image(32, 32, (x) => { const v = Math.round(127 + 60 * Math.sin(x / 4)); return [v, v, v]; }));
    expect(sharp.detail).toBeGreaterThan(1);
    expect(soft.detail).toBeLessThan(0.05);
  });
});

describe('misses', () => {
  it('names each of the bar’s numbers a picture falls short of', () => {
    expect(misses({ dark: 0.3, spread: 0.52, detail: 0.016 })).toEqual(['dark', 'spread', 'detail']);
    expect(misses({ dark: 0.04, spread: 0.95, detail: 0.124 })).toEqual([]);
    expect(BAR).toEqual({ dark: 0.06, spread: 0.8, detail: 0.05, width: 1400 });
  });
});

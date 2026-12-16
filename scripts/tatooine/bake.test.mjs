import { describe, expect, it } from 'vitest';
import { bakeSheet, repeatsFor, rnm, sample, stretch } from './bake.mjs';

const img = (w, h, rgba) => ({ w, h, data: new Uint8Array(Array.from({ length: w * h }, () => rgba).flat()) });

describe('the layer bake', () => {
  it('lays the scan a whole number of times, at least once', () => {
    expect(repeatsFor(12, 2)).toBe(6);
    expect(repeatsFor(13, 2)).toBe(7);
    expect(repeatsFor(0.5, 2)).toBe(1);
  });
  it('measures a sheet’s metres along U and V apart', () => {
    // a 4 m × 1 m wall whose UVs run 0..1 both ways
    const pos = [0, 0, 0, 4, 0, 0, 4, 1, 0, 0, 1, 0];
    const uv = [0, 0, 1, 0, 1, 1, 0, 1];
    const k = stretch(pos, uv, [0, 1, 2, 0, 2, 3]);
    expect(k.u).toBeCloseTo(4);
    expect(k.v).toBeCloseTo(1);
  });
  it('leaves a flat normal flat and tilts it by a detail', () => {
    expect(rnm([0, 0, 1], [0, 0, 1]).map((v) => Math.round(v * 1e6) / 1e6)).toEqual([0, 0, 1]);
    const n = rnm([0, 0, 1], [0.6, 0, 0.8]);
    expect(n[0]).toBeCloseTo(0.6);
    expect(Math.hypot(...n)).toBeCloseTo(1);
  });
  it('samples with wrap', () => {
    const im = img(2, 1, [0, 0, 0, 255]);
    im.data.set([255, 255, 255, 255], 4);
    const out = [0, 0, 0, 0];
    expect(sample(im, 0.75, 0.5, out)[0]).toBeCloseTo(1);
  });
  it('keeps the sheet’s colour where the scan is at its mean, and makes every map', () => {
    const size = 8;
    const unique = { color: img(size, size, [200, 150, 100, 128]), normal: null, alpha: true };
    const flat = img(4, 4, [128, 128, 128, 255]);
    const detail = { color: flat, normal: img(4, 4, [128, 128, 255, 255]), arm: img(4, 4, [255, 128, 0, 255]), mean: [128 / 255, 128 / 255, 128 / 255] };
    const out = bakeSheet({ size, unique, detail, repeats: [2, 3] });
    expect([...out.color.slice(0, 3)]).toEqual([200, 150, 100]);
    expect(out.normal[2]).toBeGreaterThan(250);
    expect(out.orm[0]).toBe(255);
    expect(out.orm[1]).toBeGreaterThan(0);
  });
});

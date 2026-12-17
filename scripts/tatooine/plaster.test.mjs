import { describe, expect, it } from 'vitest';
import { bakeSheet, junk, junkMask, repeatsFor, rnm, sample, stretch } from './plaster.mjs';

const img = (w, h, rgba) => ({ w, h, data: new Uint8Array(Array.from({ length: w * h }, () => rgba).flat()) });

describe('the layer bake', () => {
  it('tells the export’s padding from plaster', () => {
    expect(junk(200, 190, 170)).toBe(false);
    expect(junk(230, 40, 200)).toBe(true);
    expect(junk(40, 210, 60)).toBe(true);
    expect(junk(5, 5, 5)).toBe(true);
  });
  it('fills the padding from the plaster round it', async () => {
    const { inpaint } = await import('./plaster.mjs');
    const im = img(3, 1, [200, 190, 170, 255]);
    im.data.set([230, 40, 200, 0], 4);
    const out = inpaint(im, Uint8Array.from([0, 255, 0]));
    expect([...out.data.slice(4, 8)]).toEqual([200, 190, 170, 255]);
  });
  it('widens the padding’s mask over its smeared edge', () => {
    const im = img(5, 1, [200, 190, 170, 255]);
    im.data.set([230, 40, 200, 255], 0);
    expect([...junkMask(im, 2)]).toEqual([255, 255, 255, 255, 0]);
  });
  it('takes a bare strip for padding, never one rough texel', () => {
    const im = img(3, 2, [200, 190, 170, 200]);
    im.data[7] = 0; // one rough texel in the first row
    for (const i of [3, 4, 5]) im.data[i * 4 + 3] = 0; // the whole second row bare
    expect([...junkMask(im, 0, 120, true)]).toEqual([0, 0, 0, 255, 255, 255]);
    expect([...junkMask(im, 0, 120, false)]).toEqual([0, 0, 0, 0, 0, 0]);
  });
  it('finds the streaked padding however plain its colours', () => {
    const im = img(4, 1, [200, 190, 170, 255]);
    im.data.set([60, 55, 50, 255], 8);
    expect([...junkMask(im, 0)]).toEqual([0, 255, 255, 255]);
  });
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

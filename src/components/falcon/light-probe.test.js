import { DataUtils } from 'three';
import { describe, expect, it } from 'vitest';
import { foldRows, radiance } from './light-probe';

const lookup = Float32Array.from({ length: 256 }, (_, i) => radiance(i));
const toHalf = DataUtils.toHalfFloat;
const fromHalf = DataUtils.fromHalfFloat;

// `rows` rows of a `w`-wide RGBA picture, every pixel from f(x, y)
function picture(w, rows, f) {
  const bytes = new Uint8Array(w * rows * 4);
  for (let y = 0; y < rows; y++) for (let x = 0; x < w; x++) bytes.set([...f(x, y), 255], 4 * (y * w + x));
  return bytes;
}

describe('the flight deck’s light capture', () => {
  it('stores fourteen stops in a byte: black at 0, 64 at 255, each step brighter', () => {
    expect(radiance(0)).toBe(0);
    expect(radiance(255)).toBeCloseTo((2 ** 14 - 1) / 256, 6);
    for (let i = 1; i < 256; i++) expect(radiance(i)).toBeGreaterThan(radiance(i - 1));
  });

  it('averages each block as light, so one bright LED among dark pixels keeps its energy', () => {
    // 4 × 4 into 2 × 2: the top-left block has one pixel at full, three black
    const bytes = picture(4, 4, (x, y) => (x === 0 && y === 0 ? [255, 255, 255] : [0, 0, 0]));
    const out = new Uint16Array(2 * 2 * 4);
    foldRows(bytes, 4, 4, 2, 0, 2, 2, out, lookup, toHalf, toHalf(1));
    // (the picture’s top row is the probe’s last: three reads a data texture from the other end)
    const topLeft = 1 * 2 * 4;
    expect(fromHalf(out[topLeft])).toBeCloseTo(radiance(255) / 4, 1);
    // an average of the bytes instead would be 64 of 255: a hundredth of the light
    expect(fromHalf(out[topLeft])).toBeGreaterThan(50 * radiance(64));
    expect(fromHalf(out[topLeft + 3])).toBe(1);
    for (const px of [0, 4, topLeft + 4]) expect(fromHalf(out[px])).toBe(0);
  });

  it('keeps the channels apart and writes every row of the probe once, tile by tile', () => {
    const w = 8;
    const out = new Uint16Array(4 * 2 * 4);
    const colour = (x, y) => [y < 2 ? 200 : 20, 100, x < 4 ? 0 : 255];
    // two tiles of two rows each, as the decoder walks a tall picture
    for (const y of [0, 2]) foldRows(picture(w, 2, (x, row) => colour(x, row + y)), w, 2, 2, y, 4, 2, out, lookup, toHalf, toHalf(1));
    const at = (u, v) => [0, 1, 2].map((c) => fromHalf(out[(v * 4 + u) * 4 + c]));
    // (probe row 1 is the picture’s top)
    expect(at(0, 1)[0]).toBeCloseTo(radiance(200), 1);
    expect(at(0, 0)[0]).toBeCloseTo(radiance(20), 3);
    expect(at(0, 1)[1]).toBeCloseTo(radiance(100), 2);
    expect(at(1, 1)[2]).toBe(0);
    expect(at(2, 1)[2]).toBeCloseTo(radiance(255), 0);
    expect([...out].filter((_, i) => i % 4 === 3).every((a) => a === toHalf(1))).toBe(true);
  });
});

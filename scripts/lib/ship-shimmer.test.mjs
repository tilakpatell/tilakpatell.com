import { describe, expect, it } from 'vitest';
import { boxDown, crop, flickerShare, lineFor, stitch, tilesFor, wrongShare } from './ship-shimmer.mjs';

const img = (width, height, f) => {
  const data = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.fill(f(x, y), 3 * (y * width + x), 3 * (y * width + x) + 3);
  return { width, height, data };
};
const all = (n) => new Uint8Array(n).fill(1);

describe('ship shimmer against its truth', () => {
  it('boxes a 4x image down to its averages, in linear light', () => {
    const big = img(8, 4, (x) => (x % 2 ? 200 : 0));
    const small = boxDown(big, 4);
    expect([small.width, small.height]).toEqual([2, 1]);
    expect(small.data[0]).toBe(146); // (half of 200's light, not half its byte)
    expect(boxDown(img(4, 4, () => 77), 4).data[0]).toBe(77);
  });

  it('stitches tiles row-major', () => {
    const a = img(2, 1, () => 10), b = img(2, 1, () => 20), c = img(2, 1, () => 30), d = img(2, 1, () => 40);
    const s = stitch([a, b, c, d], 2, 2);
    expect([s.width, s.height]).toEqual([4, 2]);
    expect([s.data[0], s.data[3 * 2], s.data[3 * 4], s.data[3 * 7]]).toEqual([10, 20, 30, 40]);
  });

  it('covers a small box with one tile and the whole canvas with k by k', () => {
    const one = tilesFor({ x0: 100, y0: 50, x1: 140, y1: 70 }, 640, 360, 4);
    expect(one.tiles.length).toBe(1);
    expect(one.tiles[0]).toEqual({ x: 400, y: 200 });
    expect([one.width, one.height]).toEqual([160, 90]);
    const whole = tilesFor({ x0: 0, y0: 0, x1: 640, y1: 360 }, 640, 360, 4);
    expect(whole.tiles.length).toBe(16);
    expect([whole.left, whole.top]).toEqual([0, 0]);
  });

  it('keeps the covered part inside the canvas', () => {
    const edge = tilesFor({ x0: 600, y0: 340, x1: 639, y1: 359 }, 640, 360, 4);
    expect(edge.left + edge.width).toBeLessThanOrEqual(640);
    expect(edge.top + edge.height).toBeLessThanOrEqual(360);
    const part = crop(img(640, 360, (x) => x % 256), edge);
    expect(part.data[0]).toBe(edge.left % 256);
  });

  it('counts the mask pixels off the truth', () => {
    const truth = img(4, 1, () => 100);
    const frame = img(4, 1, (x) => (x === 0 ? 160 : 105));
    expect(wrongShare(frame, truth, all(4))).toBe(0.25);
    expect(wrongShare(frame, truth, new Uint8Array([0, 1, 1, 1]))).toBe(0);
    expect(wrongShare(frame, truth, new Uint8Array(4))).toBe(null);
  });

  it('counts a change the truth does not make as flicker, and a real one as none', () => {
    const t0 = img(2, 1, () => 100), t1 = img(2, 1, (x) => (x ? 160 : 100));
    // the frame follows the truth's change on the right, and sparkles on the left
    const f0 = img(2, 1, () => 100), f1 = img(2, 1, () => 160);
    expect(flickerShare([f0, f1], [t0, t1], all(2))).toBe(0.5);
    expect(flickerShare([t0, t1], [t0, t1], all(2))).toBe(0);
  });

  it('holds a row to the line', () => {
    expect(lineFor({ wrong: 0.02, flicker: 0.01 })).toBe('ok');
    expect(lineFor({ wrong: 0.12, flicker: 0.01 })).toBe('over');
    expect(lineFor({ wrong: 0.01, flicker: 0.09 })).toBe('over');
  });
});

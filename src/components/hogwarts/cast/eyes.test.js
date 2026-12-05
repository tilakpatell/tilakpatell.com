import { describe, expect, it } from 'vitest';
import { eyesOf, lit } from './eyes';

// a picture of skin, W texels square, with what each test paints on it
const W = 256;
const SKIN = [236, 196, 170];
const picture = (paint) => {
  const p = new Uint8ClampedArray(W * W * 4);
  for (let i = 0; i < W * W; i++) p.set([...SKIN, 255], i * 4);
  paint((x, y, rgb) => p.set([...rgb, 255], (y * W + x) * 4));
  return p;
};
const disc = (put, cx, cy, r, rgb) => {
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r) put(x, y, rgb);
};

describe('a light in the eyes', () => {
  it('finds a round dark eye in the skin, and not a brow, nor dark hair at the face’s edge', () => {
    const p = picture((put) => {
      disc(put, 16, 20, 3, [12, 10, 10]); // an eye
      for (let x = 30; x < 50; x++) put(x, 12, [20, 14, 12]), put(x, 13, [20, 14, 12]); // a brow: long and thin
      for (let y = 200; y < W; y++) for (let x = 0; x < W; x++) put(x, y, [18, 14, 12]); // hair: dark, and big
    });
    const eyes = eyesOf(p, W);
    expect(eyes).toHaveLength(1);
    expect(Math.abs(eyes[0].x - 16)).toBeLessThan(1);
    expect(eyes[0].r).toBeCloseTo(3, 0);
  });

  it('puts a soft white catch-light in the eye’s upper part, inside its own paint, and leaves the rest', () => {
    const p = picture((put) => disc(put, 32, 32, 6, [10, 10, 12]));
    const out = lit(p, W);
    const at = (x, y) => out[(y * W + x) * 4];
    // (brightest up and to one side of the middle)
    expect(at(30, 29)).toBeGreaterThan(180);
    expect(at(35, 35)).toBeLessThan(30);
    // (the skin round it as painted)
    expect([...out.slice(0, 4)]).toEqual([...SKIN, 255]);
    expect(lit(picture(() => {}), W)).toEqual(picture(() => {}));
  });
});

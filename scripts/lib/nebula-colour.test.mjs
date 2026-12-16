import { describe, expect, it } from 'vitest';
import { colourOf, figureOf, skyOf } from './nebula-colour.mjs';

const W = 320;
const H = 320;
// a frame painted by a rule: (x, y) → [r, g, b] or null for black
const paint = (rule) => {
  const img = new Uint8Array(W * H * 4);
  const mask = new Uint8Array(W * H);
  const light = new Float64Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const c = rule(x - W / 2, y - H / 2);
      const p = y * W + x;
      img[p * 4 + 3] = 255;
      if (!c) continue;
      img.set(c, p * 4);
      mask[p] = 1;
      light[p] = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    }
  return { img, mask, light };
};
const TEAL = [30, 200, 180];
const RED = [210, 40, 50];

describe('a cloud’s colour', () => {
  it('reads one colour as no spread, and red beside teal as over a radian', () => {
    const one = colourOf(...Object.values(paint((x, y) => (Math.hypot(x, y) < 100 ? TEAL : null))).slice(0, 2));
    expect(one.hue).toBeLessThan(0.01);
    expect(one.coloured).toBe(1);
    const two = paint((x, y) => (Math.hypot(x, y) < 100 ? (x < 0 ? TEAL : RED) : null));
    expect(colourOf(two.img, two.mask).hue).toBeGreaterThan(1);
  });
  it('counts a pixel with any channel at 250 as clipped, and grey as no colour', () => {
    const f = paint((x, y) => (Math.hypot(x, y) < 100 ? (x < 0 ? [252, 252, 252] : [120, 120, 120]) : null));
    const c = colourOf(f.img, f.mask);
    expect(c.white).toBeCloseTo(0.5, 1);
    expect(c.hue).toBeNull();
    expect(c.coloured).toBe(0);
  });
  it('is nothing of nothing', () => {
    expect(colourOf(new Uint8Array(16), new Uint8Array(4))).toEqual({ n: 0, white: 0, hue: null, coloured: 0 });
  });
});

describe('whether a figure reads as a disc or a ring', () => {
  it('a disc: all of its hull, every reach the same', () => {
    const f = figureOf(paint((x, y) => (Math.hypot(x, y) < 100 ? TEAL : null)).light, W);
    expect(f.fill).toBeGreaterThan(0.95);
    expect(f.rimSpread).toBeLessThan(0.02);
  });
  it('a ring: little of its hull, but every reach the same', () => {
    const f = figureOf(paint((x, y) => (Math.abs(Math.hypot(x, y) - 100) < 5 ? TEAL : null)).light, W);
    expect(f.fill).toBeLessThan(0.25);
    expect(f.rimSpread).toBeLessThan(0.02);
  });
  it('an oval filled with filaments, as the Veil was: over half its hull', () => {
    const f = figureOf(paint((x, y) => ((x / 130) ** 2 + (y / 90) ** 2 < 1 && (Math.sin(x / 3) * Math.sin(y / 4) > -0.2 || (x / 130) ** 2 + (y / 90) ** 2 > 0.8) ? TEAL : null)).light, W);
    expect(f.fill).toBeGreaterThan(0.5);
    expect(f.rimSpread).toBeLessThan(0.3);
  });
  it('a remnant’s arcs, each at its own distance with gaps between: neither', () => {
    // (three arcs, at 110, 75 and 50 from the middle, a third of the way round between them)
    const arcs = [[110, -3, -2], [75, -0.9, 0.2], [50, 1.4, 2.3]];
    const f = figureOf(paint((x, y) => {
      const r = Math.hypot(x, y), a = Math.atan2(y, x);
      return arcs.some(([at, from, to]) => Math.abs(r - at) < 4 && a > from && a < to) ? (r > 100 ? TEAL : RED) : null;
    }).light, W);
    expect(f.fill).toBeLessThan(0.4);
    expect(f.rimSpread).toBeGreaterThan(0.35);
  });
  it('is not judged of a speck', () => {
    expect(figureOf(paint((x, y) => (Math.hypot(x, y) < 5 ? TEAL : null)).light, W)).toBeNull();
  });
});

describe('the sky away from a cloud', () => {
  it('gives the black’s level and the stars’ colour, the cloud left out', () => {
    const f = paint((x, y) => (Math.hypot(x, y) < 60 ? RED : Math.hypot(x - 100, y - 100) < 3 ? [240, 240, 240] : Math.hypot(x + 100, y - 100) < 3 ? [240, 160, 160] : [4, 4, 4]));
    const cloud = new Uint8Array(W * H);
    for (let p = 0; p < W * H; p++) cloud[p] = Math.hypot((p % W) - W / 2, Math.floor(p / W) - H / 2) < 60 ? 1 : 0;
    const sky = skyOf(f.img, cloud);
    expect(sky.black).toBeCloseTo(4, 5);
    expect(sky.stars).toBeGreaterThan(40);
    expect(sky.starSaturation).toBeGreaterThan(0.1); // (one of the two stars is pink: a third of its light gone from two channels)
    expect(sky.starSaturation).toBeLessThan(0.25);
  });
});

import { describe, expect, it } from 'vitest';
import { aerial, banding, clipping, colour, fft, holes, lab, likeness, repetition, shimmer, straightness } from './photoreal.mjs';

// pictures made for each measure: { width, height, data } RGB bytes
const make = (w, h, fn) => {
  const data = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, g, b] = fn(x, y);
    const i = 3 * (y * w + x);
    data[i] = Math.max(0, Math.min(255, Math.round(r)));
    data[i + 1] = Math.max(0, Math.min(255, Math.round(g)));
    data[i + 2] = Math.max(0, Math.min(255, Math.round(b)));
  }
  return { width: w, height: h, data };
};
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const noise = (w, h) => { const n = new Float32Array(w * h); for (let i = 0; i < n.length; i++) n[i] = rnd(); return n; };

describe('photoreal measures', () => {
  it('lab: white is L 100 with no chroma, a pure red is red', () => {
    const [L, a, b] = lab(255, 255, 255);
    expect(L).toBeCloseTo(100, 0);
    expect(Math.abs(a) + Math.abs(b)).toBeLessThan(1);
    expect(lab(255, 0, 0)[1]).toBeGreaterThan(70);
  });

  it('colour: a saturated picture measures more chroma than a grey one', () => {
    const grey = colour(make(32, 32, () => [120, 120, 120]));
    const green = colour(make(32, 32, () => [40, 200, 40]));
    expect(grey.chroma).toBeLessThan(1);
    expect(green.chroma).toBeGreaterThan(50);
    expect(green.saturation).toBeGreaterThan(0.7);
  });

  it('clipping: counts burnt whites and crushed blacks', () => {
    const c = clipping(make(10, 10, (x) => (x < 3 ? [255, 255, 255] : x < 5 ? [0, 0, 0] : [128, 128, 128])));
    expect(c.white).toBeCloseTo(0.3);
    expect(c.black).toBeCloseTo(0.2);
  });

  it('fft: a round trip gives back the signal', () => {
    const re = Float64Array.from([1, 2, 3, 4, 0, -1, 5, 2]), im = new Float64Array(8), keep = [...re];
    fft(re, im);
    fft(re, im, true);
    keep.forEach((v, i) => expect(re[i]).toBeCloseTo(v, 9));
  });

  it('repetition: a tiled texture peaks at its period, noise does not', () => {
    const tile = noise(32, 32);
    const tiled = make(128, 128, (x, y) => { const v = 60 + 120 * tile[(y % 32) * 32 + (x % 32)]; return [v, v, v]; });
    const free = noise(128, 128);
    const natural = make(128, 128, (x, y) => { const v = 60 + 120 * free[y * 128 + x]; return [v, v, v]; });
    const t = repetition(tiled, { x: 0, y: 0, n: 128 });
    const n = repetition(natural, { x: 0, y: 0, n: 128 });
    expect(t.peak).toBeGreaterThan(0.3);
    expect(Math.abs(t.lag[0]) % 32 + Math.abs(t.lag[1]) % 32).toBe(0);
    expect(n.peak).toBeLessThan(0.15);
  });

  it('straightness: a ruled edge is a long line, blotches are not', () => {
    const ruled = make(128, 96, (x, y) => { const v = 40 + 160 * Math.min(1, Math.max(0, y - 40 - x * 0.25 + 0.5)); return [v, v, v]; }); // anti-aliased, as a renderer draws it
    const f = noise(16, 12);
    const blotch = make(128, 96, (x, y) => { const v = 40 + 160 * f[Math.floor(y / 8) * 16 + Math.floor(x / 8)] * (0.6 + 0.4 * Math.sin(x * 0.37 + y * 0.21)); return [v, v, v]; });
    expect(straightness(ruled).line).toBeGreaterThan(0.6);
    expect(straightness(ruled).axial).toBeLessThan(0.2);
    const grid = make(128, 96, (x, y) => (x % 16 < 8 !== y % 16 < 8 ? [200, 200, 200] : [40, 40, 40]));
    expect(straightness(grid).axial).toBeGreaterThan(0.8);
    expect(straightness(blotch).line).toBeLessThan(straightness(ruled).line);
  });

  it('banding: a stepped gradient bands, a dithered one does not', () => {
    const stepped = make(256, 32, (x) => { const v = 60 + 4 * Math.floor(x / 16); return [v, v, v]; });
    const smooth = make(256, 32, (x) => { const v = 60 + x / 4 + (rnd() - 0.5) * 1.6; return [v, v, v]; });
    expect(banding(stepped).perThousand).toBeGreaterThan(20);
    expect(banding(smooth).perThousand).toBeLessThan(2);
  });

  it('aerial: haze toward the horizon lowers far contrast; flat contrast does not', () => {
    const tex = noise(160, 120);
    const hazy = make(160, 120, (x, y) => {
      if (y < 32) return [150, 175, 215];
      const far = 1 - (y - 32) / 88; // 1 at the horizon, 0 at the bottom
      const v = 90 + 70 * (tex[y * 160 + x] - 0.5) * (1 - 0.85 * far);
      return [v + 40 * far, v + 45 * far, v + 70 * far];
    });
    const flat = make(160, 120, (x, y) => {
      if (y < 32) return [150, 175, 215];
      const v = 90 + 70 * (tex[y * 160 + x] - 0.5);
      return [v, v, v];
    });
    const h = aerial(hazy), f = aerial(flat);
    expect(h.horizonRow).toBe(32);
    expect(h.contrastRatio).toBeLessThan(0.5);
    expect(h.blueShift).toBeGreaterThan(10);
    expect(f.contrastRatio).toBeGreaterThan(0.8);
    expect(aerial(make(160, 120, () => [rnd() * 255, 90, 90]))).toBeNull();
  });

  it('shimmer: a shifted copy is stable, a re-noised one sparkles', () => {
    const tex = noise(100, 80);
    const at = (dx) => make(96, 72, (x, y) => { const v = 40 + 160 * tex[(y + 2) * 100 + x + 2 + dx]; return [v, v, v]; });
    const a = at(0), b = at(2);
    const s = shimmer(a, b);
    expect(s.shift).toEqual([-2, 0]); // b is a moved two pixels left
    expect(s.ratio).toBeLessThan(0.05);
    const c = make(96, 72, () => { const v = 40 + 160 * rnd(); return [v, v, v]; });
    expect(shimmer(a, c).ratio).toBeGreaterThan(0.8);
  });

  it('holes: a black pinhole in a lit field and error magenta are found', () => {
    const h = holes(make(40, 40, (x, y) => (x === 20 && y === 20 ? [0, 0, 0] : x === 5 && y === 5 ? [255, 0, 255] : [150, 150, 150])));
    expect(h.holes).toBeCloseTo(1 / 1600);
    expect(h.errors).toBeCloseTo(1 / 1600);
    expect(holes(make(40, 40, () => [0, 0, 0])).holes).toBe(0);
  });

  it('likeness: the same picture is alike, another colour and shape is not', () => {
    const tex = noise(128, 96);
    const a = make(128, 96, (x, y) => { const v = 40 + 160 * tex[y * 128 + x] * (x / 128); return [v, v * 0.9, v * 0.7]; });
    const same = likeness(a, a);
    expect(same.ssim).toBeCloseTo(1, 5);
    expect(same.deltaE).toBeCloseTo(0, 5);
    const other = make(128, 96, (x, y) => { const v = 40 + 160 * tex[(95 - y) * 128 + x]; return [v * 0.5, v, v]; });
    const diff = likeness(a, other);
    expect(diff.ssim).toBeLessThan(0.5);
    expect(diff.deltaE).toBeGreaterThan(10);
  });
});

describe('scale', () => {
  it('flags a tree drawn far under or over its true height, and passes one within it', async () => {
    const { scale } = await import('./photoreal.mjs');
    const truth = { Oak: [20, 30], Pine: [24, 45], Willow: [9, 20] };
    const r = scale([{ name: 'Oak', height: 13 }, { name: 'Pine', height: 30 }, { name: 'Willow', height: 30 }, { name: 'Fern', height: 1 }], truth);
    expect(r.map((x) => [x.name, x.wrong])).toEqual([['Oak', true], ['Pine', false], ['Willow', true]]);
    expect(r[0].under).toBeCloseTo(0.65);
  });
});

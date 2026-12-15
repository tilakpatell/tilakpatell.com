import { describe, expect, it } from 'vitest';
import { aerial, banding, clipping, colour, fft, holes, lab, likeness, repetition, sample, shimmer, shimmerExcess, straightness } from './photoreal.mjs';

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

  // a ground with no detail finer than `cut` cycles a pixel, read exactly at any position: what a stable renderer draws
  const ground = (cut, count = 160) => {
    const waves = Array.from({ length: count }, () => {
      const f = cut * Math.sqrt(rnd()), th = rnd() * 2 * Math.PI;
      return [2 * Math.PI * f * Math.cos(th), 2 * Math.PI * f * Math.sin(th), rnd() * 2 * Math.PI];
    });
    return (x, y) => { let s = 0; for (const [kx, ky, ph] of waves) s += Math.cos(kx * x + ky * y + ph); return 128 + (60 * s) / Math.sqrt(count / 2); };
  };
  const grey = (w, h, fn) => make(w, h, (x, y) => { const v = fn(x, y); return [v, v, v]; });

  it('sample: the picture’s own value on a pixel, and between two of a ramp', () => {
    const Y = Float32Array.from({ length: 8 * 4 }, (_, i) => 10 * (i % 8));
    expect(sample(Y, 8, 4, 3, 2)).toBeCloseTo(30, 5);
    expect(sample(Y, 8, 4, 3.25, 1.5)).toBeCloseTo(32.5, 5);
  });

  // the judge's own fault, 2026-12-15: the survey's 0.23 degree turn moves a 512 pixel frame 1.46 pixels at its
  // middle and 2.2 at its edges, and a whole-pixel alignment read a perfectly stable picture as a third to a half changed
  it('shimmer: a stable picture turned by part of a pixel, more at the edges, is still read as stable', () => {
    const fn = ground(0.35), W = 192, H = 96, f = 137;
    const turn = (x) => { const th = Math.atan((x - W / 2) / f); return f * (Math.tan(th + 0.0107) - Math.tan(th)); }; // 1.46 px at the middle, 2.2 at the edges
    const a = grey(W, H, fn), b = grey(W, H, (x, y) => fn(x + turn(x), y));
    expect(turn(W / 2)).toBeCloseTo(1.46, 1);
    expect(turn(0)).toBeGreaterThan(2.1);
    const whole = shimmer(a, b, { block: 0 }), fine = shimmer(a, b);
    expect(whole.ratio).toBeGreaterThan(0.3); // the old reading: over the 25% threshold with nothing wrong
    expect(fine.ratio).toBeLessThan(0.12);
    expect(fine.drift).toBeGreaterThan(0.3);
    expect(fine.drift).toBeLessThanOrEqual(1.9);
  });

  it('shimmer: detail that is new in the second frame still reads as changed, however it is aligned', () => {
    const W = 192, H = 96;
    const a = grey(W, H, ground(0.35)), other = grey(W, H, ground(0.35));
    expect(shimmer(a, other).ratio).toBeGreaterThan(0.8);
  });

  // the judge's own fault, 2026-12-15: 2 km over Pelara's jungle the haze leaves fine detail of 0.5 to 1.4 levels,
  // rounding and nothing else, and it was read as 76% shimmer
  it('shimmer: grain of a level in a flat picture is rounding, not detail, and is not counted', () => {
    const W = 160, H = 96;
    const flat = () => grey(W, H, (x) => 128 + 0.02 * x + 1.6 * (rnd() - 0.5));
    const a = flat(), b = flat();
    expect(shimmer(a, b, { floor: 0 }).ratio).toBeGreaterThan(0.8); // every pixel counted: the old reading
    const s = shimmer(a, b);
    expect(s.visible).toBeLessThan(0.005);
    expect(shimmerExcess(a, a, b).measurable).toBe(false);
    // a picture with real detail is counted nearly everywhere
    const real = shimmerExcess(grey(W, H, ground(0.3)), grey(W, H, ground(0.3)), grey(W, H, ground(0.3)));
    expect(real.moved.visible).toBeGreaterThan(0.8);
    expect(real.measurable).toBe(true);
  });

  it('shimmer: a stable picture whose detail is faint, three levels deep and rounded, is still read as stable', () => {
    const fn = ground(0.35, 96), W = 128, H = 72;
    const faint = (dx) => grey(W, H, (x, y) => 128 + (fn(x + dx, y) - 128) / 20);
    const s = shimmer(faint(0), faint(1.46));
    expect(s.visible).toBeGreaterThan(0.2); // enough of it is over two levels to be read
    expect(s.ratio).toBeLessThan(0.2); // under the 25% threshold
  });

  it('shimmerExcess: what changes with the camera still is taken off what changes with it turned', () => {
    const fn = ground(0.3, 96), W = 128, H = 72;
    // wind: a patch of the ground whose detail is different a few frames later, whether or not the camera moved
    const gust = ground(0.3, 96);
    const windy = (dx) => grey(W, H, (x, y) => (x > 30 && x < 90 && y > 20 && y < 56 ? gust(x + dx, y) : fn(x + dx, y)));
    const a = grey(W, H, fn);
    const calm = shimmerExcess(a, a, grey(W, H, (x, y) => fn(x + 1.46, y)));
    expect(calm.still.ratio).toBe(0);
    expect(calm.excess).toBeLessThan(0.12);
    const wind = shimmerExcess(a, windy(0), windy(1.46));
    expect(wind.still.ratio).toBeGreaterThan(0.15); // the wind alone moves the fine detail
    expect(wind.moved.ratio).toBeGreaterThan(0.15); // and would be read as the camera's shimmer
    expect(wind.excess).toBeLessThan(0.12); // but for the still recapture
    // a picture that sparkles when the camera turns and not when it is still: all of it is the move's
    const sparkle = shimmerExcess(a, a, grey(W, H, ground(0.3, 96)));
    expect(sparkle.excess).toBeGreaterThan(0.8);
    expect(sparkle.excess).toBeCloseTo(sparkle.moved.ratio, 10);
    // more change still than moved is no shimmer at all, never a negative one
    expect(shimmerExcess(a, grey(W, H, ground(0.3, 96)), a).excess).toBe(0);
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

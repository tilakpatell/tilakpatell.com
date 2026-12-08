import { describe, expect, it } from 'vitest';
import { discOf, shade, TH, TW } from './flatPlanet';

// the disc's map as Planet.jsx's setup made it, for a canvas `size` across:
// five float32s a pixel
function mapAsItWas(size) {
  const light = [-0.55, -0.45, 0.7];
  const ll = Math.hypot(...light);
  const R = size * 0.4;
  const c = size / 2;
  const cells = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x - c) / R;
      const ny = (y - c) / R;
      const d2 = nx * nx + ny * ny;
      if (d2 > 1) continue;
      const nz = Math.sqrt(1 - d2);
      const u = Math.atan2(nx, nz) / (Math.PI * 2) + 0.5;
      const v = Math.min(TH - 1, Math.max(0, Math.floor((0.5 + Math.asin(ny) / Math.PI) * TH)));
      const lit = Math.max(0, (nx * light[0] + ny * light[1] + nz * light[2]) / ll);
      cells.push((y * size + x) * 4, u, v, 0.12 + lit * 0.95, Math.pow(1 - nz, 3));
    }
  }
  return Float32Array.from(cells);
}

// the frame as Planet.jsx drew it before it moved here
function asItWas(d, map, tex, spin, flick) {
  d.fill(0);
  for (let i = 0; i < map.length; i += 5) {
    const p = map[i];
    const tu = Math.floor(((map[i + 1] + spin) % 1) * TW);
    const t = (map[i + 2] * TW + tu) * 4;
    const lit = map[i + 3];
    const rim = map[i + 4];
    d[p] = Math.min(255, tex.albedo[t] * lit + tex.glow[t] * flick + rim * 60);
    d[p + 1] = Math.min(255, tex.albedo[t + 1] * lit + tex.glow[t + 1] * flick + rim * 110);
    d[p + 2] = Math.min(255, tex.albedo[t + 2] * lit + tex.glow[t + 2] * flick + rim * 170);
    d[p + 3] = 255;
  }
}

// bytes all over, the glow bright enough that sums go past 255
function texture(seed) {
  let s = seed >>> 0;
  const next = () => (s = (s * 1664525 + 1013904223) >>> 0) >>> 24;
  const albedo = new Uint8ClampedArray(TW * TH * 4).map(next);
  const glow = new Uint8ClampedArray(TW * TH * 4).map(() => (next() < 40 ? 255 : next() >> 2));
  return { albedo, glow };
}

// where two frames first differ, or -1
const firstDiff = (a, b) => a.findIndex((v, i) => v !== b[i]);

describe('the flat planet’s frame', () => {
  const tex = texture(1984);

  it('maps the disc to the numbers it did, a pixel at a time', () => {
    for (const size of [160, 333, 640]) {
      const old = mapAsItWas(size);
      const { at, f, n } = discOf(size);
      expect(n).toBe(old.length / 5);
      const differ = [];
      for (let k = 0; k < n; k++) {
        const now = [at[2 * k], f[3 * k], at[2 * k + 1] / TW, f[3 * k + 1], f[3 * k + 2]];
        if (now.some((v, i) => !Object.is(v, old[5 * k + i]))) differ.push([size, k, now, [...old.subarray(5 * k, 5 * k + 5)]]);
      }
      expect(differ.slice(0, 3)).toEqual([]);
    }
  });

  it('is the same bytes as the frame it was, at every turn of the spin', () => {
    for (const size of [160, 333]) {
      const old = mapAsItWas(size);
      const map = discOf(size);
      for (const spin of [0, 0.18, 0.25, 0.5, 0.749999, 0.75, 0.9999999]) {
        for (const flick of [0.7, 0.85, 1]) {
          const want = new Uint8ClampedArray(size * size * 4);
          asItWas(want, old, tex, spin, flick);
          const got = new Uint8ClampedArray(size * size * 4);
          shade(got, map, tex.albedo, tex.glow, spin, flick);
          expect([size, spin, flick, firstDiff(got, want)]).toEqual([size, spin, flick, -1]);
        }
      }
    }
  });

  it('needs no clearing between frames: a frame drawn over another is the frame', () => {
    const size = 240;
    const old = mapAsItWas(size);
    const map = discOf(size);
    const d = new Uint8ClampedArray(size * size * 4);
    let spin = 0.18;
    for (let f = 0; f < 6; f++) {
      spin = (spin + 0.137) % 1;
      shade(d, map, tex.albedo, tex.glow, spin, 0.7 + f * 0.05);
      const want = new Uint8ClampedArray(size * size * 4);
      asItWas(want, old, tex, spin, 0.7 + f * 0.05);
      expect([f, firstDiff(d, want)]).toEqual([f, -1]);
    }
  });
});

// The hull's scorch and burn decals (lib/three/fx/scorchDecals.js), made
// here rather than found: no CC0 scorch decal set exists (ambientCG,
// Sketchfab's CC0 filter and ShareTextures had none on 16 Dec 2026), so these
// six are drawn from noise, seeded, and are the site's own work. Each is a
// square RGBA picture, transparent where the hull is untouched: a soot-black
// core, a ring of burnt paint browning toward its edge, a band of heat tint
// (straw, bronze, blue) where the metal was hot but not burnt, and the
// variant's own shape.
//
//   node scripts/scorch-decals.mjs [size=4096] [out=public/textures/scorch]
//
// Writes <out>/scorch-<name>.webp (and a 1024 .lo.webp for Low and Mid).

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const size = Number(process.argv[2] ?? 4096);
const out = process.argv[3] ?? 'public/textures/scorch';
mkdirSync(out, { recursive: true });

// value noise on a hashed lattice, and its sum over octaves
const hash = (x, y, s) => {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const smooth = (t) => t * t * (3 - 2 * t);
function noise(x, y, s) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = smooth(x - xi);
  const v = smooth(y - yi);
  const a = hash(xi, yi, s);
  const b = hash(xi + 1, yi, s);
  const c = hash(xi, yi + 1, s);
  const d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, s, oct = 6) {
  let sum = 0;
  let amp = 0.5;
  let f = 1;
  for (let o = 0; o < oct; o++) {
    sum += amp * noise(x * f, y * f, s + o * 17);
    amp *= 0.5;
    f *= 2.03;
  }
  return sum;
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ss = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// the variants: how far a point is from the burn's heart (0 there, 1 at its
// edge), from its place (−1…1 across the square), its angle and the noise
const VARIANTS = {
  // a bolt's strike: round, its edge torn by streaks thrown out from the middle
  strike: { seed: 11, reach: (x, y, r, a, n) => r / (0.62 + 0.22 * Math.pow(fbm(Math.cos(a) * 3 + 9, Math.sin(a) * 3, 11, 4), 2) * 2.2 + 0.12 * n) },
  // a burst: a wide blast mark, long radial streaks
  burst: { seed: 23, reach: (x, y, r, a, n) => r / (0.5 + 0.38 * Math.pow(fbm(a * 5 + 40, r * 2, 23, 3), 2.5) * 1.8 + 0.12 * n) },
  // a graze: a shot that slid along the plate, drawn out along x
  graze: { seed: 37, reach: (x, y, r, a, n) => Math.sqrt((x / 0.92) ** 2 + (y / 0.3) ** 2) / (0.85 + 0.25 * n) },
  // a splash: an even soot splash, soft and wide
  splash: { seed: 41, reach: (x, y, r, a, n) => r / (0.7 + 0.28 * n) },
  // a cluster: a few hits close together
  cluster: {
    seed: 53,
    reach: (x, y, r, a, n) => {
      const hits = [[-0.3, -0.2, 0.42], [0.28, -0.05, 0.36], [-0.05, 0.35, 0.32], [0.35, 0.42, 0.2]];
      return Math.min(...hits.map(([hx, hy, hr]) => Math.hypot(x - hx, y - hy) / (hr * (0.8 + 0.4 * n))));
    },
  },
  // a melt: a deep burn whose paint blistered back in a broad ring
  melt: { seed: 67, reach: (x, y, r, a, n) => r / (0.58 + 0.3 * n) },
};

function draw(name, { seed, reach }, n = size) {
  const px = Buffer.alloc(n * n * 4);
  const melt = name === 'melt';
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = (i / n) * 2 - 1;
      const y = (j / n) * 2 - 1;
      const r = Math.hypot(x, y);
      const a = Math.atan2(y, x);
      const fine = fbm(x * 6, y * 6, seed);
      const d = reach(x, y, r, a, fine * 2 - 1);
      // the soot: black in the heart, broken by the grain of the plate
      const grain = fbm(x * 48, y * 48, seed + 5, 4);
      const soot = ss(1.0, 0.25, d) * (0.75 + 0.25 * grain);
      // the burnt paint: brown, toward the edge
      const burnt = ss(1.15, 0.7, d) * (1 - ss(0.5, 0.2, d));
      // the heat tint: past the burn, where the metal ran hot
      const tint = ss(1.45, 1.05, d) * (1 - ss(1.05, 0.85, d));
      // a melt's blistered ring
      const blister = melt ? ss(0.95, 0.75, d) * (1 - ss(0.75, 0.55, d)) * ss(0.55, 0.75, fbm(x * 30, y * 30, seed + 9, 3)) : 0;
      // the colours (linear-ish sRGB values 0..1)
      const t = clamp01((d - 1.05) / 0.4);
      const tr = 0.42 - 0.3 * t;
      const tg = 0.3 - 0.14 * t;
      const tb = 0.14 + 0.3 * t; // (straw to bronze to blue, outward)
      let R = 0.02;
      let G = 0.018;
      let B = 0.016;
      let alpha = soot;
      const mix = (c, k) => {
        R = R * (1 - k) + c[0] * k;
        G = G * (1 - k) + c[1] * k;
        B = B * (1 - k) + c[2] * k;
      };
      if (burnt > 0) mix([0.16, 0.09, 0.04], burnt * (1 - soot));
      if (tint > 0) mix([tr, tg, tb], tint * (1 - soot) * (1 - burnt));
      if (blister > 0) mix([0.32, 0.3, 0.27], blister);
      alpha = clamp01(Math.max(soot, burnt * 0.85, tint * 0.16, blister * 0.9) * (0.85 + 0.15 * grain));
      // the edge, torn by the fine noise rather than a clean ring
      alpha *= ss(1.6, 1.35, d + 0.15 * (fine - 0.5));
      const o = (j * n + i) * 4;
      px[o] = Math.round(clamp01(R) * 255);
      px[o + 1] = Math.round(clamp01(G) * 255);
      px[o + 2] = Math.round(clamp01(B) * 255);
      px[o + 3] = Math.round(alpha * 255);
    }
  }
  return px;
}

for (const [name, v] of Object.entries(VARIANTS)) {
  const t0 = Date.now();
  const px = draw(name, v);
  const img = sharp(px, { raw: { width: size, height: size, channels: 4 } });
  await img.clone().webp({ quality: 88, alphaQuality: 90, effort: 5 }).toFile(join(out, `scorch-${name}.webp`));
  await img.clone().resize(1024, 1024).webp({ quality: 85, alphaQuality: 90 }).toFile(join(out, `scorch-${name}.lo.webp`));
  console.log(name, `${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

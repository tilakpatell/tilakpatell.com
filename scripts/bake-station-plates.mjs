// The home stations’ plating (universe/stations.js, through kit.js’s hull):
// two tiling sets drawn here from a seeded height field, in place of the
// 512-texel ambientCG scans they wore (scripts/build-universe-textures.py),
// which tiled visibly and had no recesses for the light to find. The audit of
// 2026-12-13 (docs/research/2026-12-13-high-definition-audit.md): a film
// model’s skin, panels of many sizes with recessed seams that catch the
// light, hatches, louvres and rivet rows, each panel its own tone and sheen.
//
//   plates   the clean set: crisp panels, few marks (Home, Experience, Contact…)
//   hull     the worked set: bigger panels, scuffs and streaks (the Résumé’s
//            projector, the Projects yard, the Terminal’s slab)
//
// Each is three pictures, 1,024 square, and a `-sm` copy at 512 for a weak
// device (planetMaps.js picks it): <set>.webp the colour (near white, so a
// part’s own paint shows through it), <set>-normal.webp (OpenGL, +y up) and
// <set>-rough.webp packed as three’s maps read it: red the occlusion of the
// seams and recesses (aoMap), green the roughness (roughnessMap), blue the
// metal (metalnessMap). The same seed gives the same bytes.
//
//   node scripts/bake-station-plates.mjs [--out public/textures/universe]

import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { panelLayout, plateFields } from './lib/platesBake.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const argv = process.argv.slice(2);
const out = resolve(ROOT, argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : 'public/textures/universe');
const N = 1024;

const SETS = {
  plates: { seed: 'station-plates', min: 40, worn: 0.2, tone: 0.06, hatches: 0.2, louvres: 0.12, rivets: 0.35 },
  hull: { seed: 'station-hull', min: 64, worn: 0.7, tone: 0.06, hatches: 0.14, louvres: 0.16, rivets: 0.5 },
};

const bytes = (f, n, k = 255) => {
  const a = new Uint8Array(n * n * 3);
  for (let i = 0; i < n * n; i++) {
    const [r, g, b] = f(i);
    a[i * 3] = Math.max(0, Math.min(255, Math.round(r * k)));
    a[i * 3 + 1] = Math.max(0, Math.min(255, Math.round(g * k)));
    a[i * 3 + 2] = Math.max(0, Math.min(255, Math.round(b * k)));
  }
  return a;
};

await mkdir(out, { recursive: true });
for (const [name, set] of Object.entries(SETS)) {
  const panels = panelLayout({ n: N, seed: set.seed, min: set.min });
  const f = plateFields({ n: N, panels, ...set });
  const pictures = {
    [name]: bytes((i) => [f.colour[i * 3], f.colour[i * 3 + 1], f.colour[i * 3 + 2]], N),
    [`${name}-normal`]: bytes((i) => [f.normal[i * 3] * 0.5 + 0.5, f.normal[i * 3 + 1] * 0.5 + 0.5, f.normal[i * 3 + 2] * 0.5 + 0.5], N),
    [`${name}-rough`]: bytes((i) => [f.ao[i], f.rough[i], f.metal[i]], N),
  };
  for (const [file, raw] of Object.entries(pictures)) {
    const img = sharp(Buffer.from(raw), { raw: { width: N, height: N, channels: 3 } });
    const quality = file.endsWith('-normal') ? 92 : 88;
    const full = await img.clone().webp({ quality, effort: 6 }).toFile(join(out, `${file}.webp`));
    const sm = await img.clone().resize(N / 2, N / 2, { kernel: 'lanczos3' }).webp({ quality, effort: 6 }).toFile(join(out, `${file}-sm.webp`));
    console.log(`${file.padEnd(14)} ${Math.round(full.size / 1024)} KB, -sm ${Math.round(sm.size / 1024)} KB`);
  }
}

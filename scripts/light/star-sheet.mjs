// A ship under each kind of star, drawn by the reference renderer (./trace.mjs), the light's colour as the
// map had it before 2026-12-16 (a three-band Planck curve to the power 0.52) over what it is now (a black body
// through the CIE 1931 observer, white-balanced to the Sun: src/lib/light/realStar.js). The same light on a
// face in each tile (luminance 1 times the bench's key), the same film and exposure as the bench's reference,
// so only the colour differs. Software only: the reference is the CPU path tracer.
//
//   node scripts/light/star-sheet.mjs [--ship xwing|falcon|tie|destroyer] [--spp 48] [--w 320 --h 180]
//
// Writes $OUT (or .scratch/light)/star-colour-<ship>.png and prints each tile's mean colour on the ship.

import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { BENCH_SUN, stageOf } from '../../src/lib/light/benchScene.js';
import { CLASS_KELVIN, starColour } from '../../src/lib/light/realStar.js';
import { pictureOf } from './display.mjs';
import { loadGlb } from './glbScene.mjs';
import { render, sceneOf } from './trace.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const val = (k, d) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : d;
};
const FILES = { xwing: 'public/models/galaxy/hero/xwing.glb', falcon: 'public/models/universe/arrivals/falcon.glb', tie: 'public/models/imperial/tie-fighter.glb', destroyer: 'public/models/imperial/star-destroyer.glb' };
const SHIP = val('--ship', 'xwing');
const W = Number(val('--w', 320));
const H = Number(val('--h', 180));
const SPP = Number(val('--spp', 48));
const OUT = process.env.OUT ?? join(ROOT, '.scratch', 'light');
mkdirSync(OUT, { recursive: true });

// the map's colour before 2026-12-16 (lib/space/starSpectrum.js as it was), for the "before" row
const OLD_K = { O: 35000, B: 16000, A: 8500, F: 6600, G: 5772, K: 4500, M: 3200 };
function oldColour(cls) {
  const bands = [610, 550, 460].map((nm) => 1.438777e7 / nm);
  const rgb = bands.map((b) => (Math.expm1(b / OLD_K.G) / Math.expm1(b / OLD_K[cls])) ** 0.52);
  const y = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  return rgb.map((c) => c / y);
}

const CLASSES = ['M', 'K', 'G', 'A', 'B'];
const ship = await loadGlb(join(ROOT, FILES[SHIP]));
const base = stageOf({ box: ship.box, view: 'three', light: 'deep', aspect: W / H });
const label = (t) => Buffer.from(`<svg width="${W}" height="22"><rect width="100%" height="100%" fill="#000"/><text x="6" y="16" font-family="sans-serif" font-size="13" fill="#ddd">${t}</text></svg>`);
const parts = [];
for (const [row, name, colourOf] of [
  [0, 'before', oldColour],
  [1, 'now', (c) => starColour(CLASS_KELVIN[c])],
]) {
  for (const [col, cls] of CLASSES.entries()) {
    const colour = colourOf(cls);
    const stage = { ...base, star: { ...base.star, colour } };
    const t = Date.now();
    const img = await render(sceneOf({ mesh: ship, stage }), { width: W, height: H, spp: SPP });
    const png = await sharp(pictureOf(img, { tone: 'film', exposure: 0.84 / (BENCH_SUN / Math.PI) }), { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
    // the ship's mean colour, linear, where it covers the frame
    const m = [0, 0, 0];
    let n = 0;
    for (let i = 0; i < W * H; i++) if (img.alpha[i] > 0.5) {
      for (let k = 0; k < 3; k++) m[k] += img.rgb[i * 3 + k];
      n++;
    }
    const mean = m.map((v) => v / Math.max(1, n));
    console.log(`${name} ${cls} (${CLASS_KELVIN[cls]} K): light ${colour.map((v) => v.toFixed(2)).join(' ')}, ship mean r/b ${(mean[0] / mean[2]).toFixed(2)}, ${((Date.now() - t) / 1000).toFixed(1)} s`);
    parts.push({ input: label(`${name}: ${cls} star, ${CLASS_KELVIN[cls]} K`), left: col * W, top: row * (H + 22) });
    parts.push({ input: png, left: col * W, top: row * (H + 22) + 22 });
  }
}
const file = join(OUT, `star-colour-${SHIP}.png`);
await sharp({ create: { width: W * CLASSES.length, height: 2 * (H + 22), channels: 3, background: '#000' } }).composite(parts).png().toFile(file);
console.log(file);

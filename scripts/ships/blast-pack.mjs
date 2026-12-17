// blast-pack.mjs: a baked blast's atlases (scripts/houdini/ships/blast_bake.py's
// <name>-{pos,neg,mv}.png and <name>.json) packed for the site: each atlas as
// lossless WebP at the two sizes the player loads (384-pixel tiles on Ultra
// and High, 192 below: lib/three/fx/blastPlan.js), and its JSON with the
// fire's curve, frame by frame (its heat, over its hottest frame's, and the
// temperature it shows, heat-weighted), for the light it throws.
//
// The atlases' alphas are data (opacity; heat; the temperature seen), so
// colour and alpha are resized apart (sharp premultiplies when it resizes an
// image with alpha, which would wipe out the colour under a clear alpha) and
// written with `exact`, which keeps the colour where alpha is 0.
//
//   node scripts/ships/blast-pack.mjs <bake dir> <name> [--out public/blasts/v1]
//
// Writes <out>/<name>-{pos,neg,mv}-{384,192}.webp and <out>/<name>.json.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const SIZES = [384, 192];

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

async function raw(path) {
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

// one channel set (3 or 1 channels) of an RGBA image resized by itself
async function resized(img, channels, width, height) {
  const n = img.width * img.height;
  const pick = Buffer.alloc(n * channels.length);
  for (let i = 0; i < n; i++) for (let c = 0; c < channels.length; c++) pick[i * channels.length + c] = img.data[i * 4 + channels[c]];
  // (sharp hands a one-channel image back as three: the stride is what it says, not what went in)
  const { data, info } = await sharp(pick, { raw: { width: img.width, height: img.height, channels: channels.length } })
    .resize(width, height, { kernel: 'lanczos3', fit: 'fill' })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, stride: info.channels };
}

// an RGBA image resized to width × height, its colour and its alpha apart (sharp would premultiply them)
export async function joined(img, width, height) {
  const [rgb, a] = await Promise.all([resized(img, [0, 1, 2], width, height), resized(img, [3], width, height)]);
  const out = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    out[i * 4] = rgb.data[i * rgb.stride];
    out[i * 4 + 1] = rgb.data[i * rgb.stride + 1];
    out[i * 4 + 2] = rgb.data[i * rgb.stride + 2];
    out[i * 4 + 3] = a.data[i * a.stride];
  }
  return out;
}

async function pack(img, tile, meta, path) {
  const width = meta.cols * tile;
  const height = meta.rows * tile;
  await sharp(await joined(img, width, height), { raw: { width, height, channels: 4 } }).webp({ lossless: true, exact: true, effort: 6 }).toFile(path);
}

// the fire's heat and the temperature it shows, frame by frame, from the full-size atlases
function fireCurve(neg, mv, meta) {
  const t = meta.tile;
  const heat = [];
  const temp = [];
  for (let f = 0; f < meta.frames; f++) {
    const cx = (f % meta.cols) * t;
    const cy = Math.floor(f / meta.cols) * t;
    let h = 0;
    let ht = 0;
    for (let y = cy; y < cy + t; y++) {
      for (let x = cx; x < cx + t; x++) {
        const i = (y * neg.width + x) * 4;
        const v = (neg.data[i + 3] / 255) ** 2;
        h += v;
        ht += v * (mv.data[i + 3] / 255);
      }
    }
    heat.push(h);
    temp.push(h > 0 ? ht / h : 0);
  }
  const top = Math.max(...heat, 1e-9);
  return { heat: heat.map((v) => Number((v / top).toFixed(4))), temp: temp.map((v) => Number(v.toFixed(4))) };
}

async function main() {
  const [dir, name] = process.argv.slice(2);
  if (!dir || !name) throw new Error('usage: node scripts/ships/blast-pack.mjs <bake dir> <name> [--out public/blasts/v1]');
  const out = arg('--out', 'public/blasts/v1');
  mkdirSync(out, { recursive: true });
  const meta = JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8'));
  // (every flipbook states its true size: docs/health/SCALE.md; a bake from before the solve was in metres has none)
  if (!(meta.extentMetres?.length === 3 && meta.extentMetres.every((m) => m > 0))) throw new Error(`${name}: no extentMetres in its JSON: bake it again in metres`);
  const maps = {};
  for (const k of ['pos', 'neg', 'mv']) maps[k] = await raw(join(dir, `${name}-${k}.png`));
  for (const tile of SIZES) for (const k of ['pos', 'neg', 'mv']) await pack(maps[k], tile, meta, join(out, `${name}-${k}-${tile}.webp`));
  const curve = fireCurve(maps.neg, maps.mv, meta);
  const site = { ...meta, tiles: SIZES, curve };
  writeFileSync(join(out, `${name}.json`), `${JSON.stringify(site, null, 1)}\n`);
  console.log(`${name}: ${SIZES.map((s) => `${meta.cols * s}px`).join(', ')}; heat peaks at frame ${curve.heat.indexOf(1)}`);
}

// (run, not imported by its test)
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}

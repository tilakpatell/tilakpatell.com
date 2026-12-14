// Saturn's rings by radius, from what was measured: how much of a star's
// light they stop (Cassini UVIS, β Centauri seen through them, a kilometre
// a sample), how bright they are lit and unlit (Voyager 2's and Voyager 1's
// scans, two kilometres a sample) and their hue (Cassini's natural-colour
// strip). Nothing is made up between the samples: a texel is the mean of
// the samples that fall in it. docs/assets/saturn-rings.md credits each.
//
//   node scripts/ring-maps.mjs fetch <folder>           the four measurements, each held to its size and SHA-256
//   node scripts/ring-maps.mjs bake <folder> [--width 8192]
//                                                       the strips, into public/textures/solar/

import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, readFileSync } from 'node:fs';
import { mkdir, rename, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'textures', 'solar');
export const SOURCES = Object.freeze(JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'data', 'ring-sources.json'), 'utf8')));

const sha256 = (path) =>
  new Promise((done, fail) => {
    const hash = createHash('sha256');
    createReadStream(path).on('data', (d) => hash.update(d)).on('end', () => done(hash.digest('hex'))).on('error', fail);
  });

async function fetchAll(dir) {
  await mkdir(dir, { recursive: true });
  for (const s of SOURCES) {
    const path = join(dir, s.file);
    if (existsSync(path) && (await stat(path)).size === s.bytes && (await sha256(path)) === s.sha256) continue;
    console.log(`fetch ${s.url}`);
    // (Zenodo refuses a request that names no client)
    const res = await fetch(s.url, { headers: { 'user-agent': 'giant-maps fetch (node)' } });
    if (!res.ok) throw new Error(`${s.url}: ${res.status}`);
    await pipeline(Readable.fromWeb(res.body), createWriteStream(`${path}.part`));
    await rename(`${path}.part`, path);
    if ((await sha256(path)) !== s.sha256) throw new Error(`${s.file}: a different SHA-256`);
  }
}

// The mean colour, in linear light, of a box of a photograph (the box as shares of its width and height).
async function patch(path, [x0, y0, x1, y1]) {
  const { width, height } = await sharp(path, { limitInputPixels: false }).metadata();
  const box = { left: Math.round(x0 * width), top: Math.round(y0 * height), width: Math.max(1, Math.round((x1 - x0) * width)), height: Math.max(1, Math.round((y1 - y0) * height)) };
  const { data } = await sharp(path, { limitInputPixels: false }).extract(box).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const sum = [0, 0, 0];
  for (let i = 0; i < data.length; i += 3) for (let c = 0; c < 3; c++) sum[c] += toLinear(data[i + c] / 255);
  return sum.map((v) => v / (data.length / 3));
}
const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toDisplay = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

const table = (path, cols) =>
  readFileSync(path, 'utf8')
    .split('\n')
    .filter((l) => /^\s*-?\d/.test(l))
    .map((l) => l.trim().split(/[\s,]+/).map(Number))
    .filter((r) => r.length > Math.max(...cols))
    .map((r) => cols.map((c) => r[c]));

const LEVELS = [16384, 8192, 4096, 2048, 1024];
const LABEL = { 16384: '16k', 8192: '8k', 4096: '4k', 2048: '2k', 1024: '1k' };

// Saturn's rings, by radius: a strip RING.inner to RING.outer kilometres
// from the planet's middle, left to right. Two files a size:
//   saturn-rings: the colour (Cassini's strip, its hue; Voyager's lit scan, its brightness), and in alpha how much
//     of a ray straight through is stopped (1 − e^−τ, Cassini UVIS, averaged over the texel)
//   saturn-rings-light: red, the lit side's brightness (Voyager 2); green, the unlit side's (Voyager 1: what comes
//     through); blue, the optical depth itself over 5, for a renderer that slants its rays
export const RING = Object.freeze({ inner: 74000, outer: 141000 });
async function bakeRings(dir, W) {
  console.log('rings');
  const u = (r) => (r - RING.inner) / (RING.outer - RING.inner);
  const bin = (rows, value) => {
    const sum = new Float64Array(W);
    const n = new Uint32Array(W);
    for (const [r, v] of rows) {
      const i = Math.floor(u(r) * W);
      if (i < 0 || i >= W || !Number.isFinite(v)) continue;
      sum[i] += value(v);
      n[i]++;
    }
    const out = new Float64Array(W).fill(NaN);
    for (let i = 0; i < W; i++) if (n[i]) out[i] = sum[i] / n[i];
    return out;
  };
  // (UVIS: column 1 the radius, column 5 the normal optical depth, −1 where the star was lost)
  const tau = table(join(dir, 'UVIS_HSP_2008_231_BETCEN_I_TAU01KM.TAB'), [0, 4]).filter(([, t]) => t >= 0);
  const stopped = bin(tau, (t) => 1 - Math.exp(-t));
  const depth = bin(tau, (t) => Math.min(5, t));
  const lit = bin(table(join(dir, 'IS2_P0001_V01_KM002.TAB'), [0, 1]), (v) => Math.max(0, v));
  const unlit = bin(table(join(dir, 'IS1_P0001_V01_KM002.TAB'), [0, 1]), (v) => Math.max(0, v));
  const zero = (p) => p.map((v) => (Number.isNaN(v) ? 0 : v));
  const litMax = Math.max(...zero(lit));
  const unlitMax = Math.max(...zero(unlit));
  // the hue by radius: Cassini's strip, 74,565 to 136,780 km left to right, each column's median
  const strip = join(dir, 'PIA06175.tif');
  const { width: sw, height: sh } = await sharp(strip).metadata();
  const { data: sdata } = await sharp(strip).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  // (a column too dark to have a hue, the gaps and past the A ring's edge, or burnt out to white, the brightest of
  // the B ring, takes the hue of the nearest column that has one)
  const hues = [];
  for (let x = 0; x < sw; x++) {
    const col = [[], [], []];
    for (let y = Math.round(sh * 0.3); y < sh * 0.7; y += 8) for (let c = 0; c < 3; c++) col[c].push(sdata[(y * sw + x) * 3 + c]);
    const raw = col.map((v) => v.sort((a, b) => a - b)[v.length >> 1]);
    const med = raw.map((v) => toLinear(v / 255));
    const top = Math.max(...med);
    hues.push(top < 0.02 || Math.max(...raw) >= 235 ? null : med.map((v) => v / top));
  }
  for (let x = 0, last = null; x < sw; x++) {
    if (hues[x]) last = hues[x];
    else if (last) hues[x] = last;
  }
  for (let x = sw - 1, last = null; x >= 0; x--) {
    if (hues[x]) last = hues[x];
    else hues[x] = last ?? [1, 0.93, 0.85];
  }
  // the hue taken broadly (about 600 km of radius), since the strip's three colours are not registered to a texel at
  // a sharp edge; and never bluer than grey: the rings' ice reflects less toward the blue at every radius measured
  const broad = hues.map((_, x) => {
    const sum = [0, 0, 0];
    let n = 0;
    for (let k = -30; k <= 30; k++) {
      const hgt = hues[Math.min(sw - 1, Math.max(0, x + k * 2))];
      for (let c = 0; c < 3; c++) sum[c] += hgt[c];
      n++;
    }
    const m = sum.map((v) => v / n);
    return [1, Math.min(1, m[1] / m[0]), Math.min(m[1] / m[0], m[2] / m[0])];
  });
  // The strip's balance is set by Cassini's natural-colour portrait of the whole planet (PIA06193), where the B ring
  // is a warm tan and the A ring a greyer one: the strip's green and blue are scaled so its B ring (at 105,000 km)
  // and its A ring (at 129,000 km) have the portrait's, and between and beyond by the nearer's share.
  const column = (r) => Math.min(sw - 1, Math.max(0, Math.round(((r - 74565) / (136780 - 74565)) * (sw - 1))));
  const portrait = join(dir, 'PIA06193.tif');
  const tone = async (box) => {
    const c = await patch(portrait, box);
    return [1, c[1] / c[0], c[2] / c[0]];
  };
  const anchors = [[105000, await tone([0.153, 0.465, 0.168, 0.475])], [129000, await tone([0.095, 0.465, 0.125, 0.475])]];
  const fix = anchors.map(([r, want]) => [r, want.map((v, c) => v / broad[column(r)][c])]);
  const hue = (r) => {
    const t = Math.min(1, Math.max(0, (r - fix[0][0]) / (fix[1][0] - fix[0][0])));
    const h = broad[column(r)];
    const out = h.map((v, c) => v * (fix[0][1][c] * (1 - t) + fix[1][1][c] * t));
    return [1, Math.min(1, out[1]), Math.min(out[1], out[2])];
  };
  const rgba = Buffer.alloc(W * 4);
  const light = Buffer.alloc(W * 3);
  const L = zero(lit);
  const U = zero(unlit);
  const S = zero(stopped);
  const T = zero(depth);
  for (let i = 0; i < W; i++) {
    const r = RING.inner + ((i + 0.5) / W) * (RING.outer - RING.inner);
    const h = hue(r);
    // where Voyager's scan stops short (past 138,700 km) the brightness follows what is stopped
    const bright = Number.isNaN(lit[i]) ? S[i] * 0.6 : Math.min(1, L[i] / litMax);
    // (the brightest ring is put at 0.72 of white, about the planet's own cloud tops', not at white; a gap keeps a
    // little of its hue, so a smaller level's average of colours is not dragged to black by it)
    for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.round(toDisplay(Math.min(1, h[c] * 0.72 * (0.12 + 0.88 * bright))) * 255);
    rgba[i * 4 + 3] = Math.round(S[i] * 255);
    light[i * 3] = Math.round(Math.min(1, L[i] / litMax) * 255);
    light[i * 3 + 1] = Math.round(Math.min(1, U[i] / unlitMax) * 255);
    light[i * 3 + 2] = Math.round((T[i] / 5) * 255);
  }
  await mkdir(OUT, { recursive: true });
  for (const w of LEVELS.filter((v) => v <= W)) {
    for (const [file, buf, channels] of [[`saturn-rings-${LABEL[w]}.webp`, rgba, 4], [`saturn-rings-light-${LABEL[w]}.webp`, light, 3]]) {
      // (eight rows of the one line: a strip, kept lossless so the gaps stay sharp)
      const rowsOf = Buffer.concat(new Array(8).fill(buf));
      let img = sharp(rowsOf, { raw: { width: W, height: 8, channels } });
      if (w !== W) img = img.resize(w, 8, { kernel: 'lanczos3', fit: 'fill' });
      await img.webp({ lossless: true, effort: 6 }).toFile(join(OUT, file));
      console.log(`  solar/${file}  ${w} × 8  ${((await stat(join(OUT, file))).size / 1024).toFixed(0)} kB`);
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [cmd, dir, ...rest] = process.argv.slice(2);
  if (!dir || !['fetch', 'bake'].includes(cmd)) {
    console.error('usage: node scripts/ring-maps.mjs fetch|bake <folder> [--width 8192]');
    process.exit(1);
  }
  if (cmd === 'fetch') await fetchAll(dir);
  else await bakeRings(dir, rest.includes('--width') ? Number(rest[rest.indexOf('--width') + 1]) : 8192);
}

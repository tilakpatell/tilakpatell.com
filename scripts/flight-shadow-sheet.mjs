// The sheets of the sun's shadow on every level, from the shots scripts/flight-shadow-shots.mjs
// took: for each view and sun one titled sheet, Ultra, High, Mid and Low one under the other (never
// side by side), each a piece of its 3,840 × 2,160 frame at the frame's own pixels (cut out, never
// made smaller or larger), where the shadow lies; and each whole frame filed beside it at its own
// size, as a WebP under a megabyte (its quality lowered until it fits, its size never).
//
//   node scripts/flight-shadow-sheet.mjs <shots folder> <out folder> [--tag new] [--name 2026-12-15-shadow]
//
// Prints the table of what each level pays, in Markdown, from the shots' .json files. Refuses a
// shot that is not 3,840 × 2,160.
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const args = process.argv.slice(2);
const flag = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i < 0 ? d : args.splice(i, 2)[1];
};
const tag = flag('tag', 'new');
const name = flag('name', '2026-12-15-shadow');
const [dir, out] = args;
if (!dir || !out) {
  console.error('usage: node scripts/flight-shadow-sheet.mjs <shots folder> <out folder> [--tag new] [--name …]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });

const W = 3840, H = 2160;
const LEVELS = ['ultra', 'high', 'mid', 'low'];
const VIEWS = { landed: 'from the landed ship', foot: 'on foot, the walker’s own shadow' };
const SUNS = { high: 'the sun 55° up', low: 'the sun 11.5° up' };
// the piece of the frame each view's sheet shows, at the frame's own pixels: [left, top] of 1,920 × 1,080
const PIECE = { landed: [960, 760], foot: [1150, 1080] };
const PW = 1920, PH = 1080, BAR = 64, HEAD = 120;
const MAX = 1000000;
const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const text = (w, h, t, size, fill = '#f2f2f2', bg = '#101214') =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${bg}"/><text x="28" y="${Math.round(h / 2 + size * 0.35)}" font-family="Helvetica, Arial, sans-serif" font-size="${size}" fill="${fill}">${esc(t)}</text></svg>`);
const cm = (m) => (m * 100).toFixed(m < 0.1 ? 2 : 1);

let failed = 0;
const rows = [];
for (const view of Object.keys(VIEWS)) for (const sun of Object.keys(SUNS)) {
  const parts = [];
  for (const level of LEVELS) {
    const base = join(dir, `${tag}-${view}-${sun}-${level}`);
    if (!existsSync(`${base}.png`)) continue;
    const meta = await sharp(`${base}.png`).metadata();
    if (meta.width !== W || meta.height !== H) {
      console.error(`refused ${base}.png: ${meta.width} × ${meta.height}, not ${W} × ${H}`);
      failed++;
      continue;
    }
    const facts = JSON.parse(readFileSync(`${base}.json`, 'utf8'));
    // the whole frame at its own size, under a megabyte
    const whole = join(out, `${name}-${view}-${sun}-${level}.webp`);
    for (let q = 90; q >= 40; q -= 6) {
      await sharp(`${base}.png`).webp({ quality: q, effort: 5 }).toFile(whole);
      if (statSync(whole).size <= MAX) break;
    }
    if (statSync(whole).size > MAX) {
      console.error(`refused ${whole}: over a megabyte at the least quality`);
      failed++;
    }
    const [left, top] = PIECE[view];
    const piece = await sharp(`${base}.png`).extract({ left, top, width: PW, height: PH }).toBuffer();
    const sq = facts.squares ?? [];
    const label = facts.light.shadows
      ? `${level[0].toUpperCase()}${level.slice(1)}  ·  map ${facts.light.map}${sq.length > 1 ? ' × 2' : ''}  ·  texel ${sq.map((q) => `${cm(q.texel)} cm`).join(' near, ')}${sq.length > 1 ? ' far' : ''}  ·  edge ${sq.map((q) => `${cm(q.edge)} cm`).join(' / ')}  ·  ${facts.taps} samples`
      : `${level[0].toUpperCase()}${level.slice(1)}  ·  no shadow map`;
    parts.push({ label, piece });
    rows.push({ view, sun, level, facts, sq });
  }
  if (!parts.length) continue;
  const height = HEAD + parts.length * (BAR + PH);
  const layers = [{ input: text(PW, HEAD, `The sun’s shadow, ${VIEWS[view]}, ${SUNS[sun]}  ·  pieces of 3,840 × 2,160 frames at their own pixels`, 34), left: 0, top: 0 }];
  parts.forEach((p, i) => {
    const y = HEAD + i * (BAR + PH);
    layers.push({ input: text(PW, BAR, p.label, 26, '#ffd9a0'), left: 0, top: y }, { input: p.piece, left: 0, top: y + BAR });
  });
  const sheet = join(out, `${name}-sheet-${tag}-${view}-${sun}.jpg`);
  for (let q = 88; q >= 50; q -= 6) {
    await sharp({ create: { width: PW, height, channels: 3, background: '#101214' } }).composite(layers).jpeg({ quality: q, mozjpeg: true }).toFile(sheet);
    if (statSync(sheet).size <= MAX) break;
  }
  console.error(`${sheet} ${statSync(sheet).size} bytes`);
}

// what each level pays (the counts from the on-foot frame at the high sun where there is one)
console.log('| level | map (two squares) | reach | texel near / far | texels a metre near / far | edge near / far | samples a pixel | the map’s draw calls | the map’s triangles | the frame’s draw calls | the frame’s triangles |');
console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const level of LEVELS) {
  const r = rows.find((x) => x.level === level && x.view === 'foot' && x.sun === 'high') ?? rows.find((x) => x.level === level);
  if (!r) continue;
  const { facts, sq } = r;
  const n = (v) => Number(v).toLocaleString('en-GB');
  console.log(`| ${level} | ${facts.light.map} × ${facts.light.map}${sq.length > 1 ? ' × 2' : ''} | ${sq.at(-1)?.end ?? '—'} m | ${sq.map((q) => `${cm(q.texel)} cm`).join(' / ')} | ${sq.map((q) => (1 / q.texel).toFixed(1)).join(' / ')} | ${sq.map((q) => `${cm(q.edge)} cm`).join(' / ')} | ${facts.taps} | ${n(facts.mapCalls)} | ${n(facts.mapTris)} | ${n(facts.withMap.calls)} | ${n(facts.withMap.tris)} |`);
}
process.exit(failed ? 1 : 0);

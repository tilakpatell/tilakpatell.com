// The census of every model and picture the Universe ships under public/:
// for each file its triangles, each map's slot and size, whether it has a
// normal map and a metal-roughness map, its bytes, the source files that
// load it and the world they belong to, and the runtime cuts those files
// apply, ranked by how close and how large the thing is seen
// (scripts/lib/asset-census.mjs says how; Battlefront's data is left out,
// it is bf2-web's).
//
//   node scripts/asset-census.mjs [--top 50] [--out <file.tsv>] [--only <prefix>]
//
// Prints the worst rows; with --out writes every row as tab-separated text,
// worst first. The dated census and its reading are under
// docs/superpowers/evidence/asset-census/ and docs/research/.

import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { inspect } from './ai-e2e/assets/glb.mjs';
import { styleOf, trisTarget, flatIn, topOfFamily, mapsSummary, capsIn, exrSize, fixFor, hdrSize, isCut, kindOf, ktx2Size, loadersOf, mapKind, memMiB, refsIn, score, seenOf, areaOf } from './lib/asset-census.mjs';
import { LIGHTER } from '../src/lib/three/lighterCuts.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PUBLIC = join(ROOT, 'public');
const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(`--${k}`) ? argv[argv.indexOf(`--${k}`) + 1] : d);
const TOP = Number(opt('top', 50));
const OUT = opt('out', null);
const ONLY = opt('only', '');

function walk(dir, keep, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === 'bf2017') continue;
      walk(p, keep, out);
    } else if (keep(p)) out.push(p);
  }
  return out;
}

// What every source file names, and every manifest under public/.
function sourceIndex() {
  // (the credits name every model and load none)
  const src = walk(join(ROOT, 'src'), (p) => /\.(jsx?|json)$/.test(p) && !/\.test\.|\.fixture\.|modelCredits\.json$/.test(p));
  const index = [];
  const text = new Map();
  for (const f of src) {
    const t = readFileSync(f, 'utf8');
    const file = relative(ROOT, f);
    text.set(file, t);
    const refs = refsIn(t);
    if (refs.length) index.push({ file, refs });
  }
  for (const f of walk(PUBLIC, (p) => p.endsWith('.json') && !/bf2017|battlefront|changes\//.test(p))) {
    const t = readFileSync(f, 'utf8');
    const file = relative(ROOT, f);
    const dir = posix.dirname(relative(PUBLIC, f));
    const refs = refsIn(t);
    for (const m of t.matchAll(/"([^"\s]+\.(?:glb|webp|jpe?g|png|ktx2|hdr|exr|avif))"/g)) {
      if (!m[1].startsWith('/') && !/^https?:/.test(m[1])) refs.push({ path: posix.normalize(posix.join(dir, m[1])), prefix: false });
    }
    if (refs.length) index.push({ file, refs });
  }
  return { index, text };
}

const lighter = new Set(Object.entries(LIGHTER).flatMap(([d, names]) => names.map((n) => `${d}/${n}.glb`)));

async function pictureSize(abs, rel) {
  if (rel.endsWith('.ktx2')) return ktx2Size(readFileSync(abs).subarray(0, 32));
  if (rel.endsWith('.hdr')) return hdrSize(readFileSync(abs).subarray(0, 1024).toString('latin1'));
  if (rel.endsWith('.exr')) return exrSize(readFileSync(abs).subarray(0, 4096));
  const m = await sharp(abs).metadata();
  return [m.width, m.height];
}

async function rowOf(abs, idx) {
  const rel = relative(PUBLIC, abs).split('\\').join('/');
  const kind = kindOf(rel);
  // a file with a sibling on a higher rung (.hq.glb beside .glb, -xl beside
  // -hq beside the plain) is a cut of it
  const dir = posix.dirname(rel);
  const top = topOfFamily(rel, (idx.siblings.get(dir) ?? []).map((b) => `${dir}/${b}`));
  const row = { file: rel, kind, cut: isCut(rel) || !top, bytes: statSync(abs).size, tris: 0, maps: '', maxMap: 0, normal: false, mr: false, memMiB: 0 };
  if (kind === 'model') {
    const m = await inspect(abs).catch((e) => ({ error: e.message }));
    if (m.error) return { ...row, maps: `unreadable: ${m.error.slice(0, 60)}` };
    row.tris = m.tris;
    row.clip = m.tris === 0 && m.textures.length === 0;
    const maps = m.maps.length ? m.maps : m.textures.map((t) => ({ slot: '?', w: t.w, h: t.h }));
    row.maps = mapsSummary(maps);
    row.maxMap = Math.max(0, ...maps.filter((x) => x.slot === 'baseColor' || x.slot === '?').map((x) => Math.max(x.w, x.h)));
    row.normal = maps.some((x) => x.slot === 'normal');
    row.mr = maps.some((x) => x.slot === 'metallicRoughness');
    row.memMiB = Math.round(m.textures.reduce((s, t) => s + memMiB(t.w, t.h), 0) * 10) / 10;
    // a GLB whose colour map lives beside it (the cruiser's -hq.webp)
    if (!row.maxMap && m.textures.length === 0) row.maps = 'none (vertex colours or plain materials)';
  } else {
    const size = await pictureSize(abs, rel).catch(() => null);
    const [w, h] = size ?? [0, 0];
    const slot = mapKind(rel);
    row.maps = `${slot} ${w}×${h}`;
    row.maxMap = Math.max(w, h);
    row.memMiB = memMiB(w, h, { bpp: kind === 'env' ? 8 : rel.endsWith('.ktx2') ? 1 : 4, mips: kind !== 'env' });
    // a colour map's set: a normal and a roughness map beside it
    const base = rel.replace(/[-_.]?(col(or|our)?|albedo|diff(use)?|basecolor|base|c)?(-sm|-512)?\.[a-z0-9]+$/i, '');
    const sibs = idx.siblings.get(posix.dirname(rel)) ?? [];
    row.normal = slot === 'normal' || sibs.some((s) => s.startsWith(posix.basename(base)) && mapKind(s) === 'normal');
    row.mr = ['roughness', 'orm'].includes(slot) || sibs.some((s) => s.startsWith(posix.basename(base)) && ['roughness', 'orm'].includes(mapKind(s)));
  }
  const loaders = loadersOf(rel, idx.index);
  row.loaders = loaders;
  row.areas = [...new Set(loaders.map(areaOf))].join(', ');
  const caps = new Set();
  for (const f of loaders) for (const c of capsIn(idx.text.get(f) ?? '')) caps.add(c);
  // a swap that keeps the colour map costs nothing when there was nothing else
  if (!row.normal && !row.mr) caps.delete('material swap keeps colour only');
  if (kind === 'model' && lighter.has(rel)) caps.add('Mid and Low fetch the .lo cut (1,024)');
  row.caps = [...caps];
  const flat = new Set();
  for (const f of loaders) {
    if (idx.flatAreas.has(areaOf(f))) flat.add(`house look (${areaOf(f)})`);
    if (flatIn(idx.text.get(f) ?? '').includes('Lambert or toon')) flat.add('Lambert or toon in its loader');
  }
  row.flattened = [...flat];
  row.seen = seenOf(rel).cls;
  row.trisTarget = kind === 'model' ? trisTarget(rel) : 0;
  row.style = styleOf(rel, row.areas);
  row.score = score(row);
  row.fix = fixFor({ ...row, caps: row.caps.filter((c) => !c.startsWith('Mid and Low')) });
  return row;
}

async function main() {
  const files = walk(PUBLIC, (p) => kindOf(relative(PUBLIC, p).split('\\').join('/')) && (!ONLY || relative(PUBLIC, p).startsWith(ONLY)));
  const { index, text } = sourceIndex();
  const siblings = new Map();
  for (const f of files) {
    const rel = relative(PUBLIC, f);
    const d = posix.dirname(rel);
    if (!siblings.has(d)) siblings.set(d, []);
    siblings.get(d).push(posix.basename(rel));
  }
  // the worlds that wear the house look, and the files that make a Lambert
  const flatAreas = new Map();
  // (a world's own files: src/lib defines the look and wears none of it)
  for (const [file, t] of text) if (file.startsWith('src/components/')) for (const f of flatIn(t)) if (f === 'house look') flatAreas.set(areaOf(file), f);
  const idx = { index, text, siblings, flatAreas };
  const rows = [];
  const queue = [...files];
  const work = Array.from({ length: 6 }, async () => {
    while (queue.length) {
      const f = queue.shift();
      rows.push(await rowOf(f, idx));
      if (rows.length % 250 === 0) process.stderr.write(`${rows.length}/${files.length}\n`);
    }
  });
  await Promise.all(work);
  rows.sort((a, b) => b.score - a.score || b.bytes - a.bytes || a.file.localeCompare(b.file));
  const cols = ['score', 'file', 'kind', 'clip', 'cut', 'seen', 'tris', 'trisTarget', 'maps', 'maxMap', 'normal', 'mr', 'bytes', 'memMiB', 'areas', 'caps', 'flattened', 'style', 'fix', 'loaders'];
  const cell = (r, c) => {
    const v = r[c];
    // (a cut's and a clip file's loaders are its full file's: left out, so the table stays under 1 MB)
    if (c === 'loaders' && (r.cut || r.clip)) return '';
    if (c === 'loaders' && v.length > 2) return `${v.slice(0, 2).join('; ')}; +${v.length - 2} more`;
    if (Array.isArray(v)) return v.join('; ');
    if (typeof v === 'boolean') return v ? 'yes' : 'no';
    return String(v ?? '');
  };
  if (OUT) {
    writeFileSync(OUT, [cols.join('\t'), ...rows.map((r) => cols.map((c) => cell(r, c)).join('\t'))].join('\n') + '\n');
    process.stderr.write(`${rows.length} rows to ${OUT}\n`);
  }
  for (const r of rows.slice(0, TOP)) console.log([r.score, r.file, r.seen, r.tris, r.maps, r.areas, r.caps.join('; '), r.fix].join(' | '));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();

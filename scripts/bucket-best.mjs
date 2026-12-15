// The bucket's best against the site's: for every model of the 2017 game a
// visitor sees in the Universe, what each quality level draws (triangles,
// its largest map) and what the private bucket `bf2017-assets` holds of the
// same model at full quality (the game's LOD 0, its maps at their native
// size), and the gap. docs/assets/bucket-best.md reads the table.
//
//   node scripts/bucket-best.mjs <rows.json> [--out docs/superpowers/evidence/bucket-best]
//     [--root <folder with extract/models.jsonl and library/texlib.jsonl>]
//
// rows.json: [{ group, kind, from?, ultra, high, mid, low, max? }] (a URL a level,
// Ultra measured at its `max` where it has one, the cut it ends on;
// as the site's tables give them: galaxy/models.js's modelsAt and the
// surface catalog's modelUrlFor; scripts/bucket-best-rows.mjs writes it
// under vite-node, which those tables need). A site file is read from
// public/ when it is there, else from the public bucket through
// src/data/galaxyAssets.json's hash, and only its head and each picture's
// first bytes are asked for (lib/glb-head.mjs). The bucket's side is read from
// its two manifests, fetched once with the R2 keys (never printed):
// extract/models.jsonl (each model's LOD chain, its triangles and maps) and
// library/texlib.jsonl (each map's native size). A kit the space levels
// assemble (the capitals) is the sum of its parts at LOD 0, each part once
// as its space pack's `from` lists it, so its row is a floor.
//
// writes <out>/table.tsv and <out>/table.md

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from './lib/args.mjs';
import { glbJson, imageRanges, imageSize, jsonLength, trianglesOf } from './lib/glb-head.mjs';
import { PUBLIC, bucketEnv, objectUrl } from './lib/bucket.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LEVELS = ['ultra', 'high', 'mid', 'low'];

// the keys under either pair of names the environments give them
export const r2Env = (env = process.env) => ({ R2_ACCESS_KEY_ID: env.R2_ACCESS_KEY_ID ?? env.R2_ACCESS_KEY, R2_SECRET_ACCESS_KEY: env.R2_SECRET_ACCESS_KEY ?? env.R2_SECRET_KEY });

// a reader of byte ranges: a local file, or a URL by Range
function ranger(where) {
  if (!/^https?:/.test(where)) {
    return async (start, length) => {
      const fh = await open(where, 'r');
      try {
        const b = Buffer.alloc(length);
        const { bytesRead } = await fh.read(b, 0, length, start);
        return b.subarray(0, bytesRead);
      } finally {
        await fh.close();
      }
    };
  }
  return async (start, length) => {
    const r = await fetch(where, { headers: { range: `bytes=${start}-${start + length - 1}` } });
    if (!r.ok) throw new Error(`${r.status} ${where}`);
    return Buffer.from(await r.arrayBuffer());
  };
}

const manifest = JSON.parse(readFileSync(join(ROOT, 'src/data/galaxyAssets.json'), 'utf8'));
export const whereOf = (url) => {
  const path = url.replace(/^\//, '');
  const local = join(ROOT, 'public', path);
  if (existsSync(local)) return local;
  const m = manifest[path];
  return m ? `${PUBLIC}/${m.hash}/${path}` : null;
};

const measured = new Map();
export async function measure(url) {
  if (!url) return null;
  if (measured.has(url)) return measured.get(url);
  const p = (async () => {
    const where = whereOf(url);
    if (!where) return { missing: true };
    const read = ranger(where);
    const head = await read(0, 20);
    const n = jsonLength(head);
    if (n == null) return { missing: true };
    const { json, binStart } = glbJson(await read(0, 20 + n));
    let max = 0;
    let maps = 0;
    for (const img of imageRanges(json, binStart)) {
      const first = await read(img.start, Math.min(img.length, img.mime === 'image/jpeg' ? 65536 : 64));
      const s = imageSize(first);
      if (s) {
        maps++;
        max = Math.max(max, s.w, s.h);
      }
    }
    return { tris: trianglesOf(json), map: max, maps, from: manifest[url.replace(/^\//, '')]?.from ?? null };
  })();
  measured.set(url, p);
  return p;
}

async function bucketFile(env, key, root) {
  const local = join(root, key);
  if (existsSync(local)) return readFileSync(local, 'utf8');
  const r = await env.fetch(objectUrl('bf2017-assets', key));
  if (!r.ok) throw new Error(`${r.status} ${key}`);
  const text = await r.text();
  mkdirSync(dirname(local), { recursive: true });
  writeFileSync(local, text);
  return text;
}
const jsonl = (text) => text.split('\n').filter(Boolean).map((l) => JSON.parse(l));

// the space packs' kits: slug → the parts' names
function kits() {
  const out = new Map();
  for (const sys of ['endor', 'fondor', 'kamino', 'naboo']) {
    const f = join(ROOT, 'src/data/galaxy/space', `${sys}.json`);
    if (!existsSync(f)) continue;
    for (const [slug, m] of Object.entries(JSON.parse(readFileSync(f, 'utf8')).models)) out.set(slug, m.from ?? []);
  }
  return out;
}

// a site file's source names: its manifest `from` (a model, or a kit's slug in brackets)
export function sourcesOf(from, kitParts) {
  if (!from) return [];
  const slug = /\(([a-z0-9-]+):/.exec(from)?.[1];
  if (slug && kitParts.has(slug)) return kitParts.get(slug);
  return /^[a-z0-9_/.-]+$/.test(from) ? [from] : [];
}

export function best(names, models, tex) {
  let tris = 0;
  let map = 0;
  let found = 0;
  for (const name of names) {
    const m = models.get(name.toLowerCase());
    if (!m) continue;
    found++;
    tris += m.lods?.[0]?.triangles ?? m.triangles;
    for (const t of m.textures ?? []) {
      const x = tex.get(t.toLowerCase());
      if (x) map = Math.max(map, x.width, x.height);
    }
  }
  return found ? { tris, map, parts: names.length, found } : null;
}

async function main() {
  const flags = parseArgs(process.argv.slice(2));
  const rows = JSON.parse(readFileSync(flags._[0], 'utf8'));
  const out = flags.out ?? join(ROOT, 'docs/superpowers/evidence/bucket-best');
  const root = flags.root ?? join(ROOT, 'lab/assets/bf2017-bucket');
  const env = bucketEnv(r2Env());
  if (!env) throw new Error('no R2 keys in the environment');
  const models = new Map(jsonl(await bucketFile(env, 'extract/models.jsonl', root)).map((m) => [m.name.toLowerCase(), m]));
  const tex = new Map(jsonl(await bucketFile(env, 'library/texlib.jsonl', root)).map((t) => [t.path.toLowerCase(), t]));
  const kitParts = kits();
  const lines = [];
  for (const row of rows) {
    const at = Object.fromEntries(await Promise.all(LEVELS.map(async (l) => [l, await measure(l === 'ultra' && row.max ? row.max : row[l]).catch((e) => ({ error: e.message }))])));
    const from = row.from ?? (await measure(row.ultra).catch(() => null))?.from ?? at.ultra?.from ?? at.high?.from ?? at.mid?.from ?? null;
    const b = best(sourcesOf(from, kitParts), models, tex);
    if (!b) continue; // (not the game's: Meshy, Sketchfab, the owner's own)
    lines.push({ ...row, from, at, best: b });
  }
  mkdirSync(out, { recursive: true });
  const cell = (m) => (m ? (m.missing ? 'missing' : m.error ? 'error' : `${m.tris}`) : '');
  const mapCell = (m) => (m && !m.missing && !m.error ? `${m.map || '—'}` : '');
  const tsv = [['group', 'kind', 'from', ...LEVELS.flatMap((l) => [`${l}_url`, `${l}_tris`, `${l}_map`]), 'best_tris', 'best_map', 'parts'].join('\t')];
  for (const r of lines) tsv.push([r.group, r.kind, r.from, ...LEVELS.flatMap((l) => [(l === 'ultra' && r.max) || r[l] || '', cell(r.at[l]), mapCell(r.at[l])]), r.best.tris, r.best.map, r.best.parts].join('\t'));
  writeFileSync(join(out, 'table.tsv'), `${tsv.join('\n')}\n`);
  const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '');
  const md = ['| group | kind | ultra tris | ultra map | high tris | high map | low tris | low map | bucket tris | bucket map | ultra’s share of the triangles |', '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |'];
  for (const r of lines) md.push(`| ${r.group} | ${r.kind} | ${cell(r.at.ultra)} | ${mapCell(r.at.ultra)} | ${cell(r.at.high)} | ${mapCell(r.at.high)} | ${cell(r.at.low)} | ${mapCell(r.at.low)} | ${r.best.tris} | ${r.best.map} | ${pct(r.at.ultra?.tris ?? 0, r.best.tris)} |`);
  writeFileSync(join(out, 'table.md'), `${md.join('\n')}\n`);
  console.log(`${lines.length} rows of the game's models → ${out}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();

// Every model the site ships, held to one bar: its best cut's largest map
// (the owner's bar is 8,192 texels), whether its materials carry a normal
// map and a metal-roughness map (PBR), and how many triangles it has. Read
// from each GLB's header and its images' own headers, so nothing is decoded
// and 3,000 files take a minute. A model's cuts (<name>.lo, .hq, .ultra,
// .lod1, .far) are one model, judged by its best. Photorealism is not a
// number: the bar's three are what a file can be measured for, and a model
// that passes them is still looked at (scripts/model-compare.mjs).
//
//   node scripts/model-quality-audit.mjs [--csv out.csv] [--md out.md] [--only <path prefix under public/>] [--bucket <base url>]
//
// --bucket also measures the cuts that are not on disk but in the asset
// bucket (src/data/galaxyAssets.json: the 2017 people's full cuts, the
// surface's and the fleet's .ultra), by ranged reads of each file's header
// and its images' headers, so a model is judged by the best cut a visitor
// can be sent. Battlefront's own kits (bf2017/ but its crew/) are left out.
//
//   stemOf(file) → the model a cut belongs to                                   (pure)
//   statOf(json, sizes) → { tris, map, normal, mr, materials }                  (pure)
//     json: the GLB's JSON chunk; sizes: each image's [width, height], by index
//   grade(stat, bar?) → 'meets' | 'pbr-under' | 'partial' | 'colour-only' | 'no-map'   (pure)
//     meets: map at the bar with both maps; pbr-under: both maps, a smaller one;
//     partial: one of the two; colour-only: neither; no-map: no texture at all
//   best(stats) → the cut with the largest map, then the most triangles         (pure)
//   summary(rows) → Markdown: by area, the count at each grade and each map size (pure)

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const BAR = 8192;
const CUT = /\.(lo|hq|ultra|far|lod\d)\.glb$/;

export const stemOf = (file) => file.replace(CUT, '.glb');

export function statOf(json, sizes = []) {
  let tris = 0;
  for (const mesh of json.meshes ?? [])
    for (const p of mesh.primitives ?? []) {
      if ((p.mode ?? 4) !== 4) continue;
      const acc = json.accessors?.[p.indices ?? p.attributes?.POSITION];
      tris += Math.floor((acc?.count ?? 0) / 3);
    }
  const imageOf = (ref) => {
    const t = ref == null ? null : json.textures?.[ref.index];
    if (!t) return null;
    const ext = t.extensions ?? {};
    return ext.KHR_texture_basisu?.source ?? ext.EXT_texture_webp?.source ?? ext.EXT_texture_avif?.source ?? t.source ?? null;
  };
  let map = 0;
  let normal = false;
  let mr = false;
  const grow = (i) => {
    const s = i == null ? null : sizes[i];
    if (s) map = Math.max(map, s[0], s[1]);
  };
  for (const m of json.materials ?? []) {
    const pbr = m.pbrMetallicRoughness ?? {};
    const spec = m.extensions?.KHR_materials_pbrSpecularGlossiness ?? {};
    grow(imageOf(pbr.baseColorTexture ?? spec.diffuseTexture));
    if (m.normalTexture) (normal = true), grow(imageOf(m.normalTexture));
    const rough = pbr.metallicRoughnessTexture ?? spec.specularGlossinessTexture;
    if (rough) (mr = true), grow(imageOf(rough));
    grow(imageOf(m.occlusionTexture));
    grow(imageOf(m.emissiveTexture));
  }
  return { tris, map, normal, mr, materials: (json.materials ?? []).length };
}

export function grade(s, bar = BAR) {
  if (!s.map) return 'no-map';
  if (s.normal && s.mr) return s.map >= bar ? 'meets' : 'pbr-under';
  return s.normal || s.mr ? 'partial' : 'colour-only';
}

export const best = (stats) => [...stats].sort((a, b) => b.map - a.map || b.tris - a.tris)[0];

const BUCKETS = [8192, 4096, 2048, 1024, 512, 1];
const bucket = (map) => (map ? BUCKETS.find((b) => map >= b) : 0);
export function summary(rows) {
  const areas = new Map();
  for (const r of rows) {
    const a = areas.get(r.area) ?? { n: 0, grades: {}, maps: {} };
    a.n += 1;
    a.grades[r.grade] = (a.grades[r.grade] ?? 0) + 1;
    a.maps[bucket(r.map)] = (a.maps[bucket(r.map)] ?? 0) + 1;
    areas.set(r.area, a);
  }
  const g = ['meets', 'pbr-under', 'partial', 'colour-only', 'no-map'];
  const head = `| area | models | ${g.join(' | ')} | 8K | 4K | 2K | 1K | 512 | under | none |\n|---|---|${g.map(() => '---').join('|')}|---|---|---|---|---|---|---|`;
  const line = ([area, a]) => `| ${area} | ${a.n} | ${g.map((k) => a.grades[k] ?? 0).join(' | ')} | ${[...BUCKETS, 0].map((b) => a.maps[b] ?? 0).join(' | ')} |`;
  const total = { n: 0, grades: {}, maps: {} };
  for (const a of areas.values()) {
    total.n += a.n;
    for (const [k, v] of Object.entries(a.grades)) total.grades[k] = (total.grades[k] ?? 0) + v;
    for (const [k, v] of Object.entries(a.maps)) total.maps[k] = (total.maps[k] ?? 0) + v;
  }
  return [head, ...[...areas.entries()].sort((x, y) => y[1].n - x[1].n).map(line), line(['**all**', total])].join('\n');
}

// ── the files (not pure) ──

// an image's size from its own header: PNG, JPEG, WebP, KTX2
export function sizeOf(b) {
  if (b.length < 30) return null;
  if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.toString('latin1', 1, 6) === 'KTX 2') return [b.readUInt32LE(20), b.readUInt32LE(24)];
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
    const kind = b.toString('latin1', 12, 16);
    if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (kind === 'VP8L') {
      const v = b.readUInt32LE(21);
      return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)];
    }
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    let at = 2;
    while (at + 9 < b.length) {
      if (b[at] !== 0xff) return null;
      const mark = b[at + 1];
      if (mark >= 0xc0 && mark <= 0xcf && mark !== 0xc4 && mark !== 0xc8 && mark !== 0xcc) return [b.readUInt16BE(at + 7), b.readUInt16BE(at + 5)];
      at += 2 + b.readUInt16BE(at + 2);
    }
  }
  return null;
}

function read(path) {
  const b = readFileSync(path);
  if (b.length < 20 || b.readUInt32LE(0) !== 0x46546c67) return null;
  const jl = b.readUInt32LE(12);
  const json = JSON.parse(b.toString('utf8', 20, 20 + jl));
  const bin = 20 + jl + 8;
  const sizes = (json.images ?? []).map((im) => {
    try {
      if (im.bufferView != null) {
        const bv = json.bufferViews[im.bufferView];
        const at = bin + (bv.byteOffset ?? 0);
        return sizeOf(b.subarray(at, at + bv.byteLength));
      }
      if (im.uri && !im.uri.startsWith('data:')) return sizeOf(readFileSync(join(dirname(path), decodeURIComponent(im.uri))));
    } catch {
      return null;
    }
    return null;
  });
  return { ...statOf(json, sizes), bytes: b.length };
}

// the same from the bucket, by ranged reads: the header, the JSON chunk, then 64 KB of each image
async function range(url, from, to) {
  const r = await fetch(url, { headers: { Range: `bytes=${from}-${to}` } });
  if (r.status !== 206) throw new Error(`${r.status} ${url}`);
  return Buffer.from(await r.arrayBuffer());
}
async function readRemote(url, bytes) {
  const head = await range(url, 0, 19);
  if (head.readUInt32LE(0) !== 0x46546c67) return null;
  const jl = head.readUInt32LE(12);
  const json = JSON.parse((await range(url, 20, 19 + jl)).toString('utf8'));
  const bin = 20 + jl + 8;
  const sizes = [];
  for (const im of json.images ?? []) {
    const bv = im.bufferView == null ? null : json.bufferViews[im.bufferView];
    if (!bv) sizes.push(null);
    else {
      const at = bin + (bv.byteOffset ?? 0);
      sizes.push(sizeOf(await range(url, at, at + Math.min(bv.byteLength, 65536) - 1)));
    }
  }
  return { ...statOf(json, sizes), bytes };
}

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.glb')) out.push(p);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
  const only = opt('--only');
  const PUBLIC = join(ROOT, 'public');
  const by = new Map();
  for (const path of walk(PUBLIC)) {
    const file = relative(PUBLIC, path).split('\\').join('/');
    if (only && !file.startsWith(only)) continue;
    // (clips alone: a file with no mesh is not a model)
    const s = read(path);
    if (!s || !s.tris) continue;
    const stem = stemOf(file);
    by.set(stem, [...(by.get(stem) ?? []), { ...s, file }]);
  }
  const bucket = opt('--bucket');
  if (bucket) {
    const manifest = JSON.parse(readFileSync(join(ROOT, 'src/data/galaxyAssets.json'), 'utf8'));
    const todo = Object.entries(manifest).filter(([file]) => file.endsWith('.glb') && !existsSync(join(PUBLIC, file)) && (!only || file.startsWith(only)) && (!file.includes('/bf2017/') || file.includes('/bf2017/crew/')));
    let failed = 0;
    const work = async () => {
      for (let job = todo.pop(); job; job = todo.pop()) {
        const [file, { hash, bytes }] = job;
        const s = await readRemote(`${bucket.replace(/\/$/, '')}/${hash}/${file}`, bytes).catch(() => null);
        if (!s) failed += 1;
        else if (s.tris) by.set(stemOf(file), [...(by.get(stemOf(file)) ?? []), { ...s, file: `${file} (bucket)` }]);
      }
    };
    await Promise.all(Array.from({ length: 8 }, work));
    if (failed) console.error(`${failed} bucket files could not be read`);
  }
  const rows = [...by.entries()].map(([stem, cuts]) => {
    const b = best(cuts);
    const parts = stem.split('/');
    return { model: stem, area: parts.slice(0, parts[0] === 'models' || parts[0] === 'games' || parts[0] === 'kit' ? 2 : 1).join('/'), cut: b.file, cuts: cuts.length, tris: b.tris, map: b.map, normal: b.normal, mr: b.mr, grade: grade(b), kb: Math.round(b.bytes / 1024) };
  });
  rows.sort((a, b) => a.area.localeCompare(b.area) || a.map - b.map || a.tris - b.tris);
  const md = `${rows.length} models, each judged by its best cut on disk against a ${BAR.toLocaleString('en-GB')}-texel map with a normal and a metal-roughness map.\n\n${summary(rows)}\n`;
  const out = opt('--md');
  if (out) await mkdir(dirname(out), { recursive: true }).then(() => writeFile(out, md));
  else console.log(md);
  const csv = opt('--csv');
  if (csv) {
    await mkdir(dirname(csv), { recursive: true });
    await writeFile(csv, `model,best cut,cuts,triangles,largest map,normal,metal-roughness,grade,KB\n${rows.map((r) => [r.model, r.cut, r.cuts, r.tris, r.map, r.normal ? 'yes' : 'no', r.mr ? 'yes' : 'no', r.grade, r.kb].join(',')).join('\n')}\n`);
  }
}

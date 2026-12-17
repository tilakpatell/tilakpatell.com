// The gate that keeps skinless and unrigged models off the site: every GLB
// served from public/, read from its JSON chunk and its images' headers
// (nothing decoded: three thousand files in seconds), held to four faults:
//
//   flat      half or more of its triangles drawn with no colour map, no
//             emissive map and no vertex colour (a material's flat value)
//   palette   its largest colour map 64 px or less (a palette, not a skin),
//             unless a normal map of more than 256 px gives it a surface
//   unbound   a map no material uses, or a material's map on a primitive
//             without the UVs it reads
//   unrigged  a character or creature (by its folder: CHARACTER) with no skin
//
// A file may keep a fault only while it is in KNOWN (skin-audit.known.json):
// its owner and why, each row a fix still to come. The test
// (skin-audit.test.mjs) fails on a fault that isn't listed, and on a listed
// file that no longer has it, so the list only shrinks.
//
//   node scripts/skin-audit.mjs           every fault, listed or not
//   node scripts/skin-audit.mjs --new     only those not in the list
//
//   faultsOf(json, sizes, path) → ['flat' | 'palette' | 'unbound' | 'unrigged', …]   (pure)
//     json: the GLB's JSON chunk; sizes: each image's [width, height], by index

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { glbFile } from './lib/glb-file.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const PALETTE = 64;
export const BARE_SHARE = 0.5;
// folders whose files are characters or creatures: each must arrive rigged
export const CHARACTER = /(^|\/)(crew|creatures|people|peoples|folk|cast|invincible|avengers|farm)\//;

const MAPS = ['baseColorTexture', 'emissiveTexture', 'normalTexture', 'occlusionTexture'];
const texInfos = (m) => [
  ...MAPS.map((k) => m[k]).filter(Boolean),
  m.pbrMetallicRoughness?.baseColorTexture, m.pbrMetallicRoughness?.metallicRoughnessTexture,
  ...Object.values(m.extensions ?? {}).flatMap((e) => Object.entries(e ?? {}).filter(([k, v]) => /Texture$/.test(k) && v).map(([, v]) => v)),
].filter(Boolean);

export function faultsOf(json, sizes = [], path = '') {
  const faults = [];
  const mats = json.materials ?? [];
  const accessorCount = (i) => json.accessors?.[i]?.count ?? 0;
  let tris = 0, bare = 0;
  for (const mesh of json.meshes ?? []) {
    for (const p of mesh.primitives ?? []) {
      if ((p.mode ?? 4) !== 4) continue;
      const n = (p.indices != null ? accessorCount(p.indices) : accessorCount(p.attributes?.POSITION)) / 3;
      tris += n;
      const m = mats[p.material] ?? {};
      const colour = m.pbrMetallicRoughness?.baseColorTexture || m.emissiveTexture || p.attributes?.COLOR_0 != null;
      if (!colour) bare += n;
      for (const t of texInfos(m)) if (p.attributes?.[`TEXCOORD_${t.texCoord ?? 0}`] == null) { faults.push('unbound'); break; }
    }
  }
  if (tris && bare / tris >= BARE_SHARE) faults.push('flat');
  const imageOf = (ti) => {
    const tex = json.textures?.[ti.index];
    return tex?.source ?? tex?.extensions?.EXT_texture_webp?.source ?? tex?.extensions?.KHR_texture_basisu?.source ?? tex?.extensions?.EXT_texture_avif?.source;
  };
  const colourMaps = mats.map((m) => m.pbrMetallicRoughness?.baseColorTexture).filter(Boolean).map(imageOf).filter((i) => i != null);
  const largest = Math.max(0, ...colourMaps.map((i) => Math.max(...(sizes[i] ?? [Infinity]))));
  // (a one-colour body with a surface of its own, a rock's albedo under full normal and roughness maps, is a skin)
  const surfaces = mats.map((m) => m.normalTexture).filter(Boolean).map(imageOf).filter((i) => i != null);
  const surface = Math.max(0, ...surfaces.map((i) => Math.max(...(sizes[i] ?? [0]))));
  if (colourMaps.length && largest <= PALETTE && surface <= PALETTE * 4) faults.push('palette');
  // a map a material names in its extras (a height its world reads, heroRocks.js) is bound too
  const extrasOf = (m) => Object.values(m.extras ?? {}).filter((v) => v && typeof v === 'object' && Number.isInteger(v.index)).map((v) => v.index);
  const used = new Set(mats.flatMap((m) => [...texInfos(m).map((t) => t.index), ...extrasOf(m)]));
  if ((json.textures ?? []).some((_, i) => !used.has(i))) faults.push('unbound');
  // (a clip pack, `<name>-walk.glb`, carries motion and no mesh: nothing to rig)
  if (CHARACTER.test(path) && (json.meshes ?? []).length && !(json.skins?.length) && !/(\.far|-far|\.lod\d|\/lod\/)/.test(path)) faults.push('unrigged');
  return [...new Set(faults)];
}

// an image's size from its header: PNG, JPEG, WebP, KTX2
export function sizeOf(b) {
  if (b[0] === 0x89 && b[1] === 0x50) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const kind = b.toString('ascii', 12, 16);
    if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    if (kind === 'VP8L') { const v = b.readUInt32LE(21); return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)]; }
    return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  }
  if (b[0] === 0xab && b.toString('ascii', 1, 4) === 'KTX') return [b.readUInt32LE(20), b.readUInt32LE(24)];
  if (b[0] === 0xff && b[1] === 0xd8) {
    let o = 2;
    while (o < b.length) {
      const marker = b[o + 1], len = b.readUInt16BE(o + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return [b.readUInt16BE(o + 7), b.readUInt16BE(o + 5)];
      o += 2 + len;
    }
  }
  return null;
}

export function readGlb(file) {
  return glbFile(file, sizeOf);
}

const walk = (p) => (statSync(p).isDirectory() ? readdirSync(p).flatMap((f) => walk(join(p, f))) : p.endsWith('.glb') ? [p] : []);

// Battlefront's own kits (bf2017/ but its crew/) are bf2-web's and the asset lane's, as the quality audit leaves them
const LEFT_OUT = /^models\/galaxy\/bf2017\/(?!crew\/)/;

// An Astra sourced plant's form (public/astra/plants/<species>/) and a scanned stone (public/astra/rocks/<set>/)
// are geometry alone by design: their maps are kept beside them, listed in the index.json, and put on by
// src/astra/sourced.js and stones.js. A form or stone every material of which the index lists with a colour map is
// skinned (a plant's by its material, a stone's by its own name).
export function speciesSkinned(json, index) {
  const mats = json.materials ?? [];
  return mats.length > 0 && mats.every((m) => index?.materials?.[m.name]?.sizes?.length > 0 || index?.stones?.[m.name]?.maps?._c?.length > 0);
}
const speciesIndex = (rel) => {
  const dir = /^astra\/(?:plants|rocks)\/[^/]+\//.exec(rel)?.[0];
  const file = dir && join(ROOT, 'public', dir, 'index.json');
  return file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
};

export function audit() {
  const out = {};
  for (const file of walk(join(ROOT, 'public'))) {
    const rel = relative(join(ROOT, 'public'), file).split('\\').join('/');
    if (LEFT_OUT.test(rel)) continue;
    const g = readGlb(file);
    if (!g) continue;
    let f = faultsOf(g.json, g.sizes, rel);
    if (f.includes('flat') && speciesSkinned(g.json, speciesIndex(rel))) f = f.filter((x) => x !== 'flat');
    if (f.length) out[rel] = f;
  }
  return out;
}

export const KNOWN = () => JSON.parse(readFileSync(join(ROOT, 'scripts/skin-audit.known.json'), 'utf8'));

// faults not in the list, and listed faults that are gone
export function compare(found, known) {
  const fresh = [], stale = [];
  for (const [file, faults] of Object.entries(found)) for (const f of faults) if (!known[file]?.faults?.includes(f)) fresh.push(`${file}: ${f}`);
  for (const [file, row] of Object.entries(known)) for (const f of row.faults) if (!found[file]?.includes(f)) stale.push(`${file}: ${f}`);
  return { fresh, stale };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const found = audit();
  if (process.argv.includes('--write-known')) {
    // (a list made once from what is there; each row's owner and why written by hand)
    const known = KNOWN();
    const next = Object.fromEntries(Object.entries(found).map(([f, faults]) => [f, { faults, owner: known[f]?.owner ?? '?', why: known[f]?.why ?? '?' }]));
    console.log(JSON.stringify(next, null, 1));
  } else {
    const { fresh, stale } = compare(found, KNOWN());
    if (!process.argv.includes('--new')) for (const [f, faults] of Object.entries(found)) console.log(`${f}: ${faults.join(', ')}`);
    console.log(`\n${Object.keys(found).length} files with a fault; ${fresh.length} not in the list, ${stale.length} listed and fixed`);
    for (const x of fresh) console.log(`  new: ${x}`);
    for (const x of stale) console.log(`  fixed, take it off the list: ${x}`);
  }
}

// Every committed model read for a missing skin or rig, from its JSON chunk
// and its images' headers alone (no mesh is decoded), so all of public/ is
// read in seconds. What it flags, and why, is the audit's page:
// docs/superpowers/evidence/model-audit/README.md.
//
//   node scripts/model-audit.mjs [--json out.json] [--bare 0.5]
//
// Prints a line a flagged model: flat (no maps, no vertex colour); its bare
// share (the triangles drawn with no colour map, no vertex colour and no
// emissive map, at `--bare` or more; light cuts and far copies left out, as
// they are a model's cheaper forms); a palette (largest map 64 px or less); a
// map bound to nothing, or on a primitive with no UVs; and a skin with no
// JOINTS_0, JOINTS_0 with no skin, or a skin with no inverse bind matrices.
// Exits 0: it reports, it does not judge.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const CUT = /(\.far\.glb|-far\.glb|\/lod\/|\.lod\d|\.lo\.glb|lo\.glb$|impostor|\/clip|clips-)/i;

// an image's longest side, from its header (PNG, JPEG, WebP, KTX2)
export function imageSide(b) {
  const u32be = (o) => b.readUInt32BE(o);
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50) return Math.max(u32be(16), u32be(20));
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i < b.length - 9; ) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xc2) return Math.max(b.readUInt16BE(i + 5), b.readUInt16BE(i + 7));
      i += 2 + b.readUInt16BE(i + 2);
    }
    return 0;
  }
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
    const c = b.toString('latin1', 12, 16);
    if (c === 'VP8 ') return Math.max(b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff);
    if (c === 'VP8L') { const v = b.readUInt32LE(21); return Math.max((v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1); }
    if (c === 'VP8X') return Math.max(b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1);
  }
  if (b[0] === 0xab && b.toString('latin1', 1, 7) === 'KTX 20') return Math.max(b.readUInt32LE(20), b.readUInt32LE(24));
  return 0;
}

// the maps a material uses, by glTF's slots and any extension's
function mapsOf(m = {}) {
  const out = [];
  const pbr = m.pbrMetallicRoughness ?? {};
  for (const k of ['baseColorTexture', 'metallicRoughnessTexture']) if (pbr[k]) out.push([k, pbr[k].index]);
  for (const k of ['normalTexture', 'occlusionTexture', 'emissiveTexture']) if (m[k]) out.push([k, m[k].index]);
  for (const e of Object.values(m.extensions ?? {})) for (const [k, v] of Object.entries(e ?? {})) if (v && typeof v === 'object' && 'index' in v) out.push([k, v.index]);
  return out;
}

// one GLB's findings
export function audit(bytes, file = '') {
  const len = bytes.readUInt32LE(12);
  const j = JSON.parse(bytes.toString('utf8', 20, 20 + len));
  const bin = bytes.subarray(20 + len + 8);
  const mats = j.materials ?? [];
  const textures = j.textures ?? [];
  const used = new Set(mats.flatMap((m) => mapsOf(m).map(([, i]) => i)));
  const sides = (j.images ?? []).filter((im) => 'bufferView' in im).map((im) => {
    const bv = j.bufferViews[im.bufferView];
    const o = bv.byteOffset ?? 0;
    return imageSide(bin.subarray(o, o + Math.min(bv.byteLength, 4096)));
  });
  const prims = (j.meshes ?? []).flatMap((me) => me.primitives);
  const count = (pr) => Math.floor(j.accessors[pr.indices ?? pr.attributes.POSITION].count / 3);
  let tris = 0;
  let bare = 0;
  let noUV = 0;
  for (const pr of prims) {
    const m = mats[pr.material] ?? {};
    const maps = mapsOf(m);
    const n = count(pr);
    tris += n;
    const coloured = maps.some(([k]) => k === 'baseColorTexture' || k === 'diffuseTexture' || k === 'emissiveTexture') || 'COLOR_0' in pr.attributes;
    if (!coloured) bare += n;
    if (maps.length && !('TEXCOORD_0' in pr.attributes)) noUV++;
  }
  const vcol = prims.some((pr) => 'COLOR_0' in pr.attributes);
  const skins = j.skins ?? [];
  const joints = prims.some((pr) => 'JOINTS_0' in pr.attributes);
  const issues = [];
  if (prims.length && !textures.length && !vcol) issues.push('flat: no maps, no vertex colour');
  if (textures.length > used.size) issues.push(`${textures.length - used.size} map(s) bound to nothing`);
  if (noUV) issues.push(`${noUV} primitive(s) with a map but no UVs`);
  const side = Math.max(0, ...sides);
  if (textures.length && side && side <= 64) issues.push(`a palette: maps ≤ ${side} px`);
  if (!CUT.test(file) && tris > 200 && bare / tris >= ARGS.bare && !issues[0]?.startsWith('flat')) issues.push(`${Math.round((100 * bare) / tris)} % bare`);
  if (skins.length && !joints) issues.push('a skin with no JOINTS_0');
  if (joints && !skins.length) issues.push('JOINTS_0 with no skin');
  if (skins.some((s) => !('inverseBindMatrices' in s))) issues.push('a skin with no inverse bind matrices');
  return { file, tris, maps: textures.length, side, skins: skins.length, clips: (j.animations ?? []).length, issues };
}

const argv = process.argv.slice(2);
const ARGS = { json: argv[argv.indexOf('--json') + 1], bare: argv.includes('--bare') ? Number(argv[argv.indexOf('--bare') + 1]) : 0.5 };
if (!argv.includes('--json')) ARGS.json = null;

if (import.meta.url === `file://${process.argv[1]}`) {
  const files = execFileSync('git', ['ls-files', 'public/**/*.glb'], { encoding: 'utf8' }).split('\n').filter(Boolean);
  const rows = [];
  for (const file of files) {
    const bytes = readFileSync(file);
    if (bytes.toString('latin1', 0, 4) !== 'glTF') continue;
    const row = audit(bytes, file);
    if (row.issues.length) rows.push(row);
  }
  for (const r of rows) console.log(`${r.file.slice(7)}  ${r.tris} tris, ${r.maps} maps ≤ ${r.side} px, ${r.skins} skins: ${r.issues.join('; ')}`);
  console.log(`${rows.length} of ${files.length} models flagged`);
  if (ARGS.json) writeFileSync(ARGS.json, JSON.stringify(rows, null, 1));
}

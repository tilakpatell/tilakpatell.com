// The `landmarks` job (the 3D side's render performance design, “The owner's
// to decide”: the ultra landmarks' 8,192² maps, answered 2026-12-13 “KTX2 made
// on the desktop, the same picture, not a 4,096 cap”): the 13 surface
// landmarks' `.ultra.glb` (public/models/galaxy/surface/) carry their biggest
// maps as WebP, which the chip holds as RGBA8 with mips, about 341 MB an
// 8,192² map. Here each map over 4,096 is put in the same GLB as KTX2 UASTC at
// its own size (KHR_texture_basisu), which the chip holds compressed (BC7 or
// ASTC, a byte a texel: about 85 MB with mips). Nothing is downscaled.
//
// On the owner's desktop, for each landmark:
//
//   - each map whose longer side is over BIG decoded from the GLB (sharp) to a
//     PNG and encoded by toktx: UASTC at `LANDMARKS_QUALITY` (4), Zstandard 18,
//     every mip, sRGB for a colour or emissive map and linear for the rest, at
//     its own size; `LANDMARKS_RDO` (a λ, say 1) lets toktx trade bits for size
//   - measured: PSNR over RGB of the KTX2's top level against the WebP it
//     replaces (scripts/lib/ktx2-psnr.mjs), kept at MIN_DB or better
//   - the GLB written again with those maps in place (meshopt kept), and kept
//     when it is within the ultra cut's bytes (catalog/ultra.js's ULTRA.bytes,
//     which catalog.test.js holds): a file over it is left as it was and its
//     bytes reported, the cap being the owner's word, never raised to fit
//
//   node scripts/desktop/bf2017-landmarks.mjs [--dry] [--only theed] [--limit N] [--no-pr]
//
// The site needs nothing new: lib/three/gltf.js fetches the Basis transcoder
// for a model that uses KHR_texture_basisu, and fitTexture drops a compressed
// map's top mips below ultra rather than drawing it again (only ultra loads
// these files: catalog/ultra.js's usesUltra).

import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ULTRA } from '../../src/components/galaxy/surface/catalog/ultra.js';
import { decodeKtx2, masterRgba, psnr } from '../lib/ktx2-psnr.mjs';
import { runCli, step } from './bf2017-desk.mjs';

export const SURFACE = 'public/models/galaxy/surface';
export const BIG = 4096; // px: a map whose longer side is over this is the job's
export const MIN_DB = 40; // dB over RGB against the WebP: “the same picture”

// A GLB's JSON chunk and its binary chunk. → { json, bin }
export function readGlb(buf) {
  const b = Buffer.from(buf);
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB');
  let at = 12;
  let json = null;
  let bin = null;
  while (at < b.length) {
    const len = b.readUInt32LE(at);
    const type = b.readUInt32LE(at + 4);
    const body = b.subarray(at + 8, at + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(body.toString('utf8'));
    else if (type === 0x004e4942) bin = body;
    at += 8 + len;
  }
  return { json, bin };
}

// An image's size from its header (PNG, JPEG, WebP). → { width, height } | null
export function imageSize(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  if (b.length > 30 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const kind = b.toString('ascii', 12, 16);
    if (kind === 'VP8X') return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
    if (kind === 'VP8L') {
      const v = b.readUInt32LE(21);
      return { width: 1 + (v & 0x3fff), height: 1 + ((v >> 14) & 0x3fff) };
    }
    if (kind === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let at = 2;
    while (at + 9 < b.length) {
      if (b[at] !== 0xff) return null;
      const m = b[at + 1];
      const len = b.readUInt16BE(at + 2);
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { width: b.readUInt16BE(at + 7), height: b.readUInt16BE(at + 5) };
      at += 2 + len;
    }
  }
  return null;
}

// Each image's role, by the slots of the materials that bind it: colour
// (base colour, emissive: sRGB) or data (normal, occlusion, metal and
// roughness: linear). An image bound both ways is taken as colour.
// → Map(image index → 'colour' | 'data')
export function roles(json) {
  const out = new Map();
  const imageOf = (t) => {
    const tex = json.textures?.[t?.index];
    return tex?.source ?? tex?.extensions?.EXT_texture_webp?.source ?? tex?.extensions?.KHR_texture_basisu?.source;
  };
  const note = (t, role) => {
    const i = imageOf(t);
    if (i === undefined) return;
    if (out.get(i) !== 'colour') out.set(i, role);
  };
  for (const m of json.materials ?? []) {
    const pbr = m.pbrMetallicRoughness ?? {};
    note(pbr.baseColorTexture, 'colour');
    note(m.emissiveTexture, 'colour');
    note(m.normalTexture, 'data');
    note(m.occlusionTexture, 'data');
    note(pbr.metallicRoughnessTexture, 'data');
  }
  return out;
}

// One landmark's maps, from its GLB. → [{ image, mime, width, height, bytes, role }]
export function mapsOf(buf) {
  const { json, bin } = readGlb(buf);
  const role = roles(json);
  return (json.images ?? []).map((img, image) => {
    const view = json.bufferViews?.[img.bufferView];
    const bytes = view ? bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength) : Buffer.alloc(0);
    const size = imageSize(bytes) ?? { width: 0, height: 0 };
    return { image, mime: img.mimeType ?? null, ...size, bytes: bytes.length, role: role.get(image) ?? 'data' };
  });
}

// The chip's bytes for a map with its mips: RGBA8 as it is drawn from a
// WebP, a byte a texel compressed (BC7, ASTC 4×4, the UASTC's targets).
export const chipBytes = (w, h, perTexel) => Math.round(w * h * perTexel * (4 / 3));

// The job's items: one a landmark, with its maps over BIG. → [{ name, file, maps, big, size, bytes }]
export function landmarks(root) {
  const dir = join(root, SURFACE);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.ultra.glb'))
    .sort()
    .map((f) => {
      const buf = readFileSync(join(dir, f));
      const maps = mapsOf(buf);
      const big = maps.filter((m) => Math.max(m.width, m.height) > BIG);
      const top = Math.max(0, ...maps.map((m) => Math.max(m.width, m.height)));
      return { name: f.slice(0, -'.ultra.glb'.length), file: `${SURFACE}/${f}`, maps: maps.length, big: big.length, size: top, bytes: buf.length, chipNow: big.reduce((n, m) => n + chipBytes(m.width, m.height, 4), 0), chipKtx2: big.reduce((n, m) => n + chipBytes(m.width, m.height, 1), 0) };
    });
}

// toktx's arguments: UASTC at `quality`, Zstandard 18, every mip, the role's
// transfer, at the map's own size (no --resize: nothing is made smaller).
export function toktxArgs(src, out, { role, quality = 4, rdo = null }) {
  return ['--t2', '--encode', 'uastc', '--uastc_quality', String(quality), ...(rdo ? ['--uastc_rdo_l', String(rdo)] : []), '--zcmp', '18', '--genmipmap', '--assign_oetf', role === 'colour' ? 'srgb' : 'linear', out, src];
}

// Whether a landmark made again is kept: every map at MIN_DB or better, the file within the cap.
export const keep = ({ worst, bytes }, cap = ULTRA.bytes) => worst >= MIN_DB && bytes < cap;

const mb = (n) => (n / 1048576).toFixed(1);

export const spec = {
  job: 'landmarks',
  title: "The ultra landmarks' big maps in KTX2",
  vram: 2048,
  columns: ['name', 'big', 'size', 'bytes'],
  needs: () => [{ name: 'toktx (KTX-Software)', cmd: process.env.TOKTX ?? 'toktx', fix: 'winget install KhronosGroup.KTX-Software (toktx on PATH), or set TOKTX' }],
  async plan({ root }) {
    const all = landmarks(root);
    const items = all.filter((l) => l.big > 0);
    const sum = (k) => items.reduce((n, l) => n + l[k], 0);
    return {
      items: items.map((l) => ({ ...l, bytes: `${mb(l.bytes)} MB` })),
      notes: [
        `${all.length} landmarks (${SURFACE}/*.ultra.glb); ${items.length} with maps over ${BIG}, ${sum('big')} maps in all`,
        `on the chip at ultra, those maps: ${mb(sum('chipNow'))} MB as RGBA8 with mips today, about ${mb(sum('chipKtx2'))} MB as UASTC (a byte a texel)`,
        `kept where every map is at ${MIN_DB} dB or better against its WebP and the file stays under the ultra cut's ${mb(ULTRA.bytes)} MB (catalog/ultra.js); the rest are reported, unchanged`,
      ],
    };
  },
  async run(items, { root, env, log }) {
    const quality = Number(env.LANDMARKS_QUALITY ?? 4);
    const rdo = env.LANDMARKS_RDO ? Number(env.LANDMARKS_RDO) : null;
    const toktx = env.TOKTX ?? 'toktx';
    const { default: sharp } = await import('sharp');
    const { NodeIO } = await import('@gltf-transform/core');
    const { ALL_EXTENSIONS, KHRTextureBasisu } = await import('@gltf-transform/extensions');
    const { MeshoptDecoder, MeshoptEncoder } = await import('meshoptimizer');
    await MeshoptDecoder.ready;
    await MeshoptEncoder.ready;
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
    const rows = [];
    const work = mkdtempSync(join(tmpdir(), 'landmarks-'));
    try {
      for (const item of items) {
        const file = join(root, item.file);
        const before = readFileSync(file);
        const doc = await io.readBinary(new Uint8Array(before));
        const role = roles(readGlb(before).json);
        const images = doc.getRoot().listTextures();
        const maps = [];
        for (const [i, tex] of images.entries()) {
          const img = Buffer.from(tex.getImage() ?? []);
          const size = imageSize(img);
          if (!size || Math.max(size.width, size.height) <= BIG) continue;
          const png = join(work, `${item.name}-${i}.png`);
          const out = join(work, `${item.name}-${i}.ktx2`);
          await sharp(img, { limitInputPixels: false }).png().toFile(png);
          step(toktx, toktxArgs(png, out, { role: role.get(i) ?? 'data', quality, rdo }), { log });
          const ktx = readFileSync(out);
          const k = await decodeKtx2(ktx);
          const db = psnr(k.rgba, await masterRgba(readFileSync(png), k.width, k.height));
          maps.push({ i, role: role.get(i) ?? 'data', ...size, webp: img.length, ktx2: ktx.length, db });
          tex.setImage(new Uint8Array(ktx)).setMimeType('image/ktx2');
          log(`${item.name} map ${i} (${size.width}×${size.height}, ${role.get(i) ?? 'data'}): ${mb(img.length)} → ${mb(ktx.length)} MB, ${db} dB`);
        }
        if (!maps.length) continue;
        doc.createExtension(KHRTextureBasisu).setRequired(true);
        const after = Buffer.from(await io.writeBinary(doc));
        const worst = Math.min(...maps.map((m) => (Number.isFinite(m.db) ? m.db : 99)));
        const row = { name: item.name, maps, worst, before: before.length, bytes: after.length, chipNow: maps.reduce((n, m) => n + chipBytes(m.width, m.height, 4), 0), chipKtx2: maps.reduce((n, m) => n + chipBytes(m.width, m.height, 1), 0) };
        row.kept = keep(row);
        if (row.kept) writeFileSync(file, after);
        rows.push(row);
        log(`${item.name}: ${mb(before.length)} → ${mb(after.length)} MB, worst ${worst} dB, ${row.kept ? 'kept' : 'not kept'}`);
      }
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
    const dir = join(root, 'docs/superpowers/evidence/bf2017-picture/w/landmarks');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'maps.json'), `${JSON.stringify({ _source: `scripts/desktop/bf2017-landmarks.mjs on the owner's desktop: each map over ${BIG} in each .ultra.glb as UASTC quality ${quality}${rdo ? `, RDO λ ${rdo}` : ''} by toktx at its own size; PSNR over RGB of the top level against the WebP it replaces; kept at ${MIN_DB} dB or more and under ${mb(ULTRA.bytes)} MB a file`, at: new Date().toISOString(), rows }, null, 1)}\n`);
    const kept = rows.filter((r) => r.kept);
    const report = [
      `Made ${rows.length} of ${items.length}; kept ${kept.length}: on the chip at ultra ${mb(kept.reduce((n, r) => n + r.chipNow, 0))} → ${mb(kept.reduce((n, r) => n + r.chipKtx2, 0))} MB, the files ${mb(kept.reduce((n, r) => n + r.before, 0))} → ${mb(kept.reduce((n, r) => n + r.bytes, 0))} MB.`,
      '',
      '| landmark | maps | worst dB | file MB, before → after | kept |',
      '| --- | --: | --: | --- | --- |',
      ...rows.map((r) => `| ${r.name} | ${r.maps.length} | ${r.worst} | ${mb(r.before)} → ${mb(r.bytes)} | ${r.kept ? 'yes' : r.worst < MIN_DB ? 'no: under the dB' : 'no: over the cap'} |`),
    ].join('\n');
    return { files: [SURFACE], report, failed: !rows.length && items.length > 0 };
  },
};

if (process.argv[1] === fileURLToPath(import.meta.url)) await runCli(spec);

// Upgrade the Middle-earth cast, the nature kits and two Sketchfab landmarks to PBR.
//
//   node scripts/middleearth/upgrade-pbr.mjs [--check] [--only <substring>] [--preview <dir>]
//
// For every GLB listed in TARGETS this script:
//   1. declares EXT_texture_webp on each WebP-backed texture (extensionsUsed, plus
//      textures[i].extensions.EXT_texture_webp = { source }). A texture that already
//      carries a plain `source` keeps it as the fallback, and the extension is not made
//      required unless the file already required it (the cast files do);
//   2. for `upgrade` targets, bakes from each base colour image a tangent-space normal
//      map (multi-scale Scharr, +Y up) and one packed ORM image (R cavity, G roughness,
//      B metallic, linear), appends both as WebP, and wires normalTexture,
//      occlusionTexture and metallicRoughnessTexture on every textured material.
//
// The GLB is edited at the chunk level, append-only: meshopt buffers, accessors,
// nodes, skins, names and animations are never re-encoded. Every run verifies that
// everything outside images/textures/materials is byte-identical and that the file
// still decodes through glTF-Transform. A file that already has the maps is left
// alone, so the script is re-runnable; --check prints what would change and writes
// nothing. To redo a file from scratch, `git checkout -- <file>` first.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const WEBP = 'EXT_texture_webp';
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const PUBLIC = join(ROOT, 'public');
const MAX_SIZE = 1024;
const NORMAL_QUALITY = 90;

const CAST = ['aragorn', 'arwen', 'bilbo', 'boromir', 'breeman', 'butterbur', 'easterling', 'elf', 'elrond',
  'eowyn', 'faramir', 'frodo', 'galadriel', 'gandalf', 'gandalfwhite', 'gimli', 'goblin', 'gondorguard', 'hobbit',
  'legolas', 'merry', 'orc', 'pippin', 'rohirrim', 'rosie', 'sam', 'saruman', 'theoden', 'uruk'];
const NATURE = ['birchtree', 'deadtree', 'mapletree', 'palmtree'];
const MEGA = ['birch', 'bush', 'cherryblossom', 'cherryblossom-2', 'petal', 'rockpath', 'tallthick', 'clover', 'commontree', 'deadtree', 'fern', 'flower', 'giantpine', 'grass',
  'mushroom', 'pebble', 'pine', 'plant', 'rock', 'twistedtree'];
const TARGETS = [
  ...CAST.map((n) => ({ file: `models/middleearth/cast/${n}.glb`, upgrade: true })),
  ...NATURE.map((n) => ({ file: `kit/nature/${n}.glb`, upgrade: true })),
  ...MEGA.map((n) => ({ file: `kit/naturemega/${n}.glb`, upgrade: true })),
  ...['cow', 'horse', 'pig', 'sheep'].map((n) => ({ file: `kit/farm/${n}.glb` })),
  ...['minas-tirith', 'orthanc'].map((n) => ({ file: `models/sketchfab/${n}.glb` })),
  { file: 'models/middleearth/sting.glb' },
];

// Cast members whose atlas holds armour, blades or gold. Only their bright,
// unsaturated steel and saturated gold pixels become metal; everything else stays dielectric.
const ARMOURED = new Set(['aragorn', 'boromir', 'faramir', 'gimli', 'theoden', 'gondorguard', 'uruk',
  'easterling', 'rohirrim', 'orc', 'goblin']);
// Atlases whose bright grey is mostly hair, beard or cloth: gold trim only, never steel.
const GOLD_ONLY = new Set(['theoden']);

// Roughness ranges per material class; metallic is 0 outside a character's metal mask.
const RANGES = {
  cloth: [0.74, 0.92], skin: [0.52, 0.70], wood: [0.68, 0.88], foliage: [0.50, 0.74],
  stone: [0.64, 0.90], leather: [0.50, 0.82], metal: [0.22, 0.44],
};
// Normal strength per class (slope per unit luminance step), kept modest.
const STRENGTH = { cloth: 1.25, skin: 0.45, wood: 1.5, foliage: 0.9, stone: 1.7, leather: 1.3, metal: 0.8 };
const CAVITY = { cloth: 0.30, skin: 0.18, wood: 0.34, foliage: 0.30, stone: 0.34, leather: 0.30, metal: 0.22 };

const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const align = (n) => Math.ceil(n / 4) * 4;
const stem = (file) => file.split('/').pop().replace(/\.glb$/, '');

export function unpack(glb) {
  assert.equal(glb.toString('ascii', 0, 4), 'glTF');
  assert.equal(glb.readUInt32LE(4), 2);
  const end = 20 + glb.readUInt32LE(12);
  assert.equal(glb.toString('ascii', 16, 20), 'JSON');
  assert.equal(glb.toString('hex', end + 4, end + 8), '42494e00');
  const bin = glb.subarray(end + 8, end + 8 + glb.readUInt32LE(end));
  return { json: JSON.parse(glb.toString('utf8', 20, end)), bin };
}

export function pack(json, bin) {
  const data = Buffer.from(JSON.stringify(json));
  const end = 20 + align(data.length);
  const file = Buffer.alloc(end + 8 + bin.length);
  file.write('glTF', 0);
  file.writeUInt32LE(2, 4);
  file.writeUInt32LE(file.length, 8);
  file.writeUInt32LE(end - 20, 12);
  file.write('JSON', 16);
  file.fill(0x20, 20, end);
  data.copy(file, 20);
  file.writeUInt32LE(bin.length, end);
  file.write('BIN', end + 4);
  bin.copy(file, end + 8);
  return file;
}

function imageBytes({ json, bin }, imageIndex) {
  const view = json.bufferViews[json.images[imageIndex].bufferView];
  assert.equal(view.buffer, 0, 'image must live in the GLB chunk');
  const offset = view.byteOffset ?? 0;
  return bin.subarray(offset, offset + view.byteLength);
}

const textureImage = (json, index) => {
  const t = json.textures[index];
  return t.extensions?.[WEBP]?.source ?? t.source;
};

// ---------------------------------------------------------------- material classes

function classOf(file, materialName) {
  const m = (materialName ?? '').toLowerCase();
  const f = stem(file).toLowerCase();
  if (file.includes('/cast/')) return 'character';
  if (/leaf|leaves|needle|fern|grass|clover|flower|petal|plant|bush|mushroom|foliage/.test(m)) return 'foliage';
  if (/bark|trunk|wood|branch|log|stump/.test(m)) return 'wood';
  if (/rock|stone|pebble|boulder|cliff/.test(m)) return 'stone';
  if (/fern|grass|clover|flower|plant|bush|mushroom/.test(f)) return 'foliage';
  if (/rock|pebble|boulder/.test(f)) return 'stone';
  return 'wood';
}
// r, g, b in 0..1 sRGB. Metal is limited to bright unsaturated steel and saturated gold.
function hsvOf(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), chroma = max - min;
  let hue = 0;
  if (chroma > 0) {
    if (max === r) hue = 60 * (((g - b) / chroma + 6) % 6);
    else if (max === g) hue = 60 * ((b - r) / chroma + 2);
    else hue = 60 * ((r - g) / chroma + 4);
  }
  return { max, min, hue, sat: max > 0 ? chroma / max : 0 };
}

// Steel is the brightest, least saturated part of the atlas; `floor` is raised per file
// until at most MAX_METAL_SHARE of it qualifies, so a grey atlas never becomes a metal statue.
const MAX_METAL_SHARE = 0.10;
const steelOf = (lum, sat, floor) => !Number.isFinite(floor) ? 0 : smooth(floor, floor + 0.16, lum) * (1 - smooth(0.80, 0.90, lum)) * (1 - smooth(0.10, 0.20, sat));
const goldOf = ({ max, sat, hue }) => smooth(0.55, 0.70, max) * smooth(0.42, 0.58, sat) * (hue > 34 && hue < 58 ? 1 : 0);

function steelFloor(raw, n) {
  for (const floor of [0.56, 0.64, 0.72, 0.80, 0.88]) {
    let count = 0;
    for (let i = 0; i < n; i++) {
      const r = raw[4 * i] / 255, g = raw[4 * i + 1] / 255, b = raw[4 * i + 2] / 255;
      if (steelOf(0.2126 * r + 0.7152 * g + 0.0722 * b, hsvOf(r, g, b).sat, floor) > 0.3) count++;
    }
    if (count / n <= MAX_METAL_SHARE) return floor;
  }
  return Infinity;
}

// Per-pixel surface for a rigged character atlas: [roughness, metallic, strength, cavity].
// r, g, b in 0..1 sRGB. Metal is limited to bright unsaturated steel and saturated gold.
function characterPixel(r, g, b, lum, detail, floor) {
  const hsv = hsvOf(r, g, b);
  const { max, hue, sat } = hsv;
  if (floor !== undefined) {
    const metal = Math.max(steelOf(lum, sat, floor) * 0.80, goldOf(hsv) * 0.92);
    if (metal > 0.08) {
      const shine = lerp(0.44, 0.22, smooth(0.45, 0.95, lum)) - detail * 0.2;
      const base = lerp(RANGES.cloth[1], RANGES.cloth[0], smooth(0.1, 0.9, lum));
      return [lerp(base, clamp(shine, 0.22, 0.44), smooth(0.08, 0.5, metal)), metal, STRENGTH.metal, CAVITY.metal];
    }
  }
  const skin = hue > 5 && hue < 38 && sat > 0.16 && sat < 0.62 && max > 0.38 && r > g && g >= b * 0.9;
  if (skin) {
    const t = clamp(0.5 - detail * 1.5 + (1 - lum) * 0.35);
    return [lerp(RANGES.skin[0], RANGES.skin[1], t), 0, STRENGTH.skin, CAVITY.skin];
  }
  const leather = hue > 12 && hue < 48 && sat > 0.2 && max < 0.5;
  const cls = leather ? 'leather' : 'cloth';
  const [lo, hi] = RANGES[cls];
  const rough = lerp(hi, lo, smooth(0.05, 0.9, lum)) - detail * 0.35;
  return [clamp(rough, lo, hi), 0, STRENGTH[cls], CAVITY[cls]];
}

function plainPixel(cls, lum, detail) {
  const [lo, hi] = RANGES[cls];
  const rough = lerp(hi, lo, smooth(0.05, 0.9, lum) * 0.8) - detail * 0.3;
  return [clamp(rough, lo, hi), 0, STRENGTH[cls], CAVITY[cls]];
}

// ---------------------------------------------------------------- image baking

const blurU8 = (buf, w, h, sigma) => sharp(buf, { raw: { width: w, height: h, channels: 1 } })
  .blur(sigma).toColourspace('b-w').raw().toBuffer();

async function decode(albedo) {
  const meta = await sharp(albedo).metadata();
  const fit = Math.min(1, MAX_SIZE / Math.max(meta.width, meta.height));
  const w = Math.max(1, Math.round(meta.width * fit)), h = Math.max(1, Math.round(meta.height * fit));
  const raw = await sharp(albedo).resize(w, h).ensureAlpha().toColourspace('srgb').raw().toBuffer();
  return { raw, w, h };
}

// Dielectric ORM is smooth, so lossy WebP is fine. Where the metal mask is live,
// lossy chroma subsampling would smear B into neighbours, so quantize and stay lossless.
function encodeOrm(rgb, orm, hasMetal) {
  if (!hasMetal) return rgb(orm).webp({ quality: 88, effort: 6, smartSubsample: false }).toBuffer();
  const q = Buffer.from(orm);
  for (let i = 0; i < q.length; i++) q[i] = Math.min(255, Math.round(q[i] / 16) * 16);
  for (let i = 2; i < q.length; i += 3) if (orm[i] < 24) q[i] = 0;
  return rgb(q).webp({ lossless: true, effort: 6 }).toBuffer();
}

export async function bake({ albedo, cls, armoured, steelOnly = true, wantNormal }) {
  const { raw, w, h } = await decode(albedo);
  const n = w * h;
  const floor = !armoured ? undefined : steelOnly ? steelFloor(raw, n) : Infinity;
  const lum = Buffer.alloc(n);
  for (let i = 0; i < n; i++) {
    const a = raw[4 * i + 3] / 255;
    lum[i] = Math.round((0.2126 * raw[4 * i] + 0.7152 * raw[4 * i + 1] + 0.0722 * raw[4 * i + 2]) * (0.35 + 0.65 * a));
  }
  const [s1, s2, s3] = await Promise.all([blurU8(lum, w, h, 0.7), blurU8(lum, w, h, 1.8), blurU8(lum, w, h, 4)]);
  const height = new Float32Array(n);
  for (let i = 0; i < n; i++) height[i] = (0.50 * s1[i] + 0.60 * s2[i] + 0.70 * s3[i]) / 255;
  const at = (x, y) => height[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)];

  const orm = Buffer.alloc(n * 3), normal = Buffer.alloc(n * 3);
  const strength = new Uint8Array(n), metalField = Buffer.alloc(n), roughField = Buffer.alloc(n);
  const cavity = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = raw[4 * i] / 255, g = raw[4 * i + 1] / 255, b = raw[4 * i + 2] / 255, l = lum[i] / 255;
    const detail = (s1[i] - s2[i]) / 255;
    const [rough, metal, str, cav] = cls === 'character'
      ? characterPixel(r, g, b, l, detail, floor)
      : plainPixel(cls, l, detail);
    roughField[i] = Math.round(255 * rough);
    metalField[i] = Math.round(255 * metal);
    strength[i] = Math.round(255 * str / 2);
    cavity[i] = clamp((s3[i] - lum[i]) / 255, 0, cav);
  }
  // Soften class borders so mip levels and filtering do not stripe the metal mask.
  const [rough, metal, str] = await Promise.all([
    blurU8(roughField, w, h, 0.8), blurU8(metalField, w, h, 0.8), blurU8(Buffer.from(strength), w, h, 1.2)]);
  for (let i = 0; i < n; i++) {
    orm[3 * i] = Math.round(255 * (1 - cavity[i]));
    orm[3 * i + 1] = rough[i];
    orm[3 * i + 2] = metal[i] < 10 ? 0 : metal[i];
  }
  let maxMetal = 0, metalCount = 0;
  for (let i = 0; i < n; i++) { maxMetal = Math.max(maxMetal, orm[3 * i + 2]); if (orm[3 * i + 2] > 64) metalCount++; }

  if (wantNormal) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (3 * (at(x + 1, y - 1) - at(x - 1, y - 1)) + 10 * (at(x + 1, y) - at(x - 1, y))
          + 3 * (at(x + 1, y + 1) - at(x - 1, y + 1))) / 32;
        const dy = (3 * (at(x - 1, y + 1) - at(x - 1, y - 1)) + 10 * (at(x, y + 1) - at(x, y - 1))
          + 3 * (at(x + 1, y + 1) - at(x + 1, y - 1))) / 32;
        const i = y * w + x;
        const k = str[i] / 255 * 2;
        let nx = -dx * k * 2, ny = dy * k * 2; // image rows grow downward; green is +Y up
        const slope = Math.hypot(nx, ny);
        if (slope > 1e-6) { const f = 0.7 * Math.tanh(slope / 0.7) / slope; nx *= f; ny *= f; }
        const z = 1 / Math.hypot(nx, ny, 1);
        normal[3 * i] = Math.round(255 * clamp(0.5 + 0.5 * nx * z));
        normal[3 * i + 1] = Math.round(255 * clamp(0.5 + 0.5 * ny * z));
        normal[3 * i + 2] = Math.round(255 * clamp(0.5 + 0.5 * z));
      }
    }
  }
  const rgb = (buf) => sharp(buf, { raw: { width: w, height: h, channels: 3 } });
  return {
    w, h, maxMetal, metalShare: metalCount / n,
    normal: wantNormal ? await rgb(normal).webp({ quality: NORMAL_QUALITY, effort: 6, smartSubsample: false }).toBuffer() : null,
    orm: await encodeOrm(rgb, orm, maxMetal > 0),
    previews: { normal, orm, w, h },
  };
}

// ---------------------------------------------------------------- GLB editing

function structure(json) {
  return {
    nodes: (json.nodes ?? []).map((nd) => [nd.name, nd.mesh, nd.skin, nd.children, nd.translation, nd.rotation, nd.scale]),
    meshes: (json.meshes ?? []).map((m) => [m.name, m.primitives.map((p) => [p.mode, p.indices, p.material, Object.entries(p.attributes)])]),
    accessors: json.accessors?.length, skins: (json.skins ?? []).map((s) => [s.name, s.joints.length, s.skeleton]),
    animations: (json.animations ?? []).length,
    materials: (json.materials ?? []).map((m) => [m.name, m.alphaMode ?? 'OPAQUE', m.alphaCutoff, !!m.doubleSided]),
  };
}

// A flat-colour material with no metal-roughness map must say how metallic it is: the
// glTF default is fully metal. Named metals get 0.9; everything else is dielectric.
function fixFlatMetal(json) {
  let changed = 0;
  for (const m of json.materials ?? []) {
    const pbr = m.pbrMetallicRoughness;
    if (!pbr || pbr.metallicRoughnessTexture || pbr.baseColorTexture) continue;
    if (pbr.metallicFactor !== undefined && pbr.metallicFactor < 0.99) continue;
    pbr.metallicFactor = /silver|steel|gold|metal|iron|bronze/i.test(m.name ?? '') ? 0.9 : 0;
    changed++;
  }
  return changed;
}

function declareWebp(json) {
  let changed = 0;
  json.textures ??= [];
  for (const t of json.textures) {
    if (t.extensions?.[WEBP] || t.source === undefined) continue;
    if (json.images[t.source]?.mimeType !== 'image/webp') continue;
    t.extensions = { ...t.extensions, [WEBP]: { source: t.source } };
    changed++;
  }
  const used = json.images?.some((im) => im.mimeType === 'image/webp') ?? false;
  if (used && !json.extensionsUsed?.includes(WEBP)) {
    json.extensionsUsed = [...(json.extensionsUsed ?? []), WEBP].sort();
    changed++;
  }
  return changed;
}

async function upgradeFile(file, input, opts, log) {
  const glb = unpack(input);
  const { json } = glb;
  const before = structure(json);
  const jsonBefore = JSON.stringify(json);
  const required = json.extensionsRequired?.includes(WEBP) ?? false;
  const chunks = [glb.bin];
  let offset = align(glb.bin.length);
  chunks.push(Buffer.alloc(offset - glb.bin.length));
  const notes = [];
  let added = 0;
  const cache = new Map();

  const addImage = (buf, name) => {
    const view = json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: buf.length }) - 1;
    const source = json.images.push({ name, mimeType: 'image/webp', bufferView: view }) - 1;
    chunks.push(buf, Buffer.alloc(align(buf.length) - buf.length));
    offset += align(buf.length);
    return source;
  };
  const addTexture = (sampler, source) => {
    const t = required ? { extensions: { [WEBP]: { source } } } : { source, extensions: { [WEBP]: { source } } };
    if (sampler !== undefined) t.sampler = sampler;
    return json.textures.push(t) - 1;
  };

  for (const [mi, m] of (json.materials ?? []).entries()) {
    const pbr = m.pbrMetallicRoughness ??= {};
    const base = pbr.baseColorTexture;
    if (!base) {
      pbr.metallicFactor = 0;
      pbr.roughnessFactor = clamp(pbr.roughnessFactor ?? 0.8, 0.5, 0.92);
      notes.push(`${m.name}: no base texture, dielectric factors`);
      continue;
    }
    if (m.normalTexture && pbr.metallicRoughnessTexture && m.occlusionTexture) continue;
    const imageIndex = textureImage(json, base.index);
    const cls = classOf(file, m.name);
    const wantNormal = !m.normalTexture;
    const key = `${imageIndex}|${cls}|${wantNormal}`;
    if (!cache.has(key)) {
      const albedo = imageBytes(glb, imageIndex);
      const baked = await bake({ albedo, cls, armoured: cls === 'character' && ARMOURED.has(stem(file)), steelOnly: !GOLD_ONLY.has(stem(file)), wantNormal });
      const sampler = json.textures[base.index].sampler;
      const ids = {
        normal: baked.normal ? addTexture(sampler, addImage(baked.normal, `${stem(file)}-${cls}-normal`)) : null,
        orm: addTexture(sampler, addImage(baked.orm, `${stem(file)}-${cls}-orm`)),
      };
      cache.set(key, ids);
      added += (baked.normal?.length ?? 0) + baked.orm.length;
      notes.push(`${m.name}: ${cls} ${baked.w}x${baked.h} normal=${baked.normal?.length ?? 0}B orm=${baked.orm.length}B`
        + ` metal max ${baked.maxMetal}/255 share ${(100 * baked.metalShare).toFixed(2)}%`);
      if (opts.preview) {
        const base = join(opts.preview, `${stem(file)}-${mi}`);
        await mkdir(opts.preview, { recursive: true });
        const png = (b) => sharp(b, { raw: { width: baked.w, height: baked.h, channels: 3 } }).png().toBuffer();
        await writeFile(`${base}-orm.png`, await png(baked.previews.orm));
        if (wantNormal) await writeFile(`${base}-normal.png`, await png(baked.previews.normal));
        await writeFile(`${base}-albedo.png`, await sharp(albedo).png().toBuffer());
      }
    }
    const ids = cache.get(key);
    const info = (index) => ({ ...(base.texCoord ? { texCoord: base.texCoord } : {}),
      ...(base.extensions ? { extensions: base.extensions } : {}), index });
    const dielectric = !(ARMOURED.has(stem(file)) && cls === 'character');
    Object.assign(pbr, {
      metallicFactor: dielectric ? 0 : 1, roughnessFactor: 1, metallicRoughnessTexture: info(ids.orm),
    });
    m.occlusionTexture = info(ids.orm);
    if (ids.normal !== null) m.normalTexture = info(ids.normal);
  }
  declareWebp(json);
  fixFlatMetal(json);
  if (added === 0 && JSON.stringify(json) === jsonBefore) return input;
  json.buffers[0].byteLength = offset;
  const output = pack(json, Buffer.concat(chunks, offset));
  verify(input, output, before);
  log(`  ${notes.join('\n  ')}`);
  return output;
}

// Everything but images, textures, materials, bufferViews, buffers and extensionsUsed
// must be untouched; the old bytes are an exact prefix of the new ones.
function verify(inputGlb, outputGlb, beforeStructure) {
  const a = unpack(inputGlb), b = unpack(outputGlb);
  for (const key of Object.keys(a.json)) {
    if (!['buffers', 'bufferViews', 'images', 'textures', 'materials', 'extensionsUsed'].includes(key)) {
      assert.deepEqual(b.json[key], a.json[key], key);
    }
  }
  assert.deepEqual(b.json.bufferViews.slice(0, a.json.bufferViews.length), a.json.bufferViews);
  assert.deepEqual(b.json.images.slice(0, a.json.images.length), a.json.images);
  a.json.textures.forEach((t, i) => {
    const { extensions, ...rest } = t, { extensions: ext2, ...rest2 } = b.json.textures[i];
    assert.deepEqual(rest2, rest);
    assert.equal(ext2?.[WEBP]?.source ?? rest2.source, extensions?.[WEBP]?.source ?? rest.source);
  });
  assert.deepEqual(b.json.buffers.slice(1), a.json.buffers.slice(1));
  assert(b.bin.subarray(0, a.bin.length).equals(a.bin), 'original binary chunk changed');
  assert.deepEqual(structure(b.json), beforeStructure);
  a.json.materials?.forEach((m, i) => {
    const n = b.json.materials[i];
    for (const k of ['name', 'alphaMode', 'alphaCutoff', 'doubleSided', 'emissiveFactor', 'extensions']) {
      assert.deepEqual(n[k], m[k], `${m.name}.${k}`);
    }
    assert.deepEqual(n.pbrMetallicRoughness?.baseColorTexture, m.pbrMetallicRoughness?.baseColorTexture);
    assert.deepEqual(n.pbrMetallicRoughness?.baseColorFactor, m.pbrMetallicRoughness?.baseColorFactor);
  });
  for (const t of b.json.textures) {
    const image = b.json.images[t.extensions?.[WEBP]?.source ?? t.source];
    if (image.mimeType === 'image/webp') assert(t.extensions?.[WEBP], 'undeclared WebP texture');
  }
  if (b.json.images.some((im) => im.mimeType === 'image/webp')) assert(b.json.extensionsUsed.includes(WEBP));
}

async function main() {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  const flag = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const only = flag('--only');
  const preview = flag('--preview') && resolve(flag('--preview'));
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  let totalBefore = 0, totalAfter = 0;
  for (const target of TARGETS.filter((t) => !only || t.file.includes(only))) {
    const path = join(PUBLIC, target.file);
    const input = await readFile(path);
    console.log(target.file);
    let output;
    if (target.upgrade) {
      output = await upgradeFile(target.file, input, { preview }, console.log);
    } else {
      const glb = unpack(input), beforeStructure = structure(glb.json);
      declareWebp(glb.json);
      fixFlatMetal(glb.json);
      output = pack(glb.json, glb.bin);
      verify(input, output, beforeStructure);
    }
    const doc = await io.readBinary(output);
    assert(doc.getRoot().listMaterials().length > 0);
    const same = output.equals(input);
    console.log(`  ${input.length} -> ${output.length} bytes${same ? ' (unchanged)' : ''}`);
    totalBefore += input.length;
    totalAfter += output.length;
    if (!check && !same) await writeFile(path, output);
  }
  console.log(`total ${totalBefore} -> ${totalAfter} bytes${check ? ' (check only, nothing written)' : ''}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();

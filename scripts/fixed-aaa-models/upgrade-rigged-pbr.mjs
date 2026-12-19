// Full PBR for the rigged (skinned) GLBs without touching their rigs.
//
//   node scripts/fixed-aaa-models/upgrade-rigged-pbr.mjs [--out <folder>] [--dry] [key...]
//
// The GLB is patched, not re-exported: only materials, textures, images and
// samplers change. Every other bufferView is carried over byte for byte (meshopt
// streams stay compressed as they came), so skeletons, inverse bind matrices,
// skin weights, morphs, clips and vertices cannot move. exactBoneMatch asserts
// that before anything is written. Originals are kept under <out>/batch2_before
// and are the source of every later run, so a run never compounds another.
import { access, copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { classifyMaterial, PBR_PRESETS } from '../../src/astra/materials/physicalPbrUpgrade.js';
import { analyzeGlb, parseGlbJson } from './pbr-audit.mjs';

const CREW = 'ahsoka dindjarin gamorrean greedo han jango leia luke officer palpatine rex senateguard tiepilot vader';
export const TARGETS = Object.freeze([
  'seven-forms/vader', 'seven-forms/duelist', 'deathstar/c3po', 'deathstar/obiwan',
  ...CREW.split(' ').map((n) => `galaxy/crew/${n}`),
  'galaxy/troops/battledroid', 'galaxy/troops/stormtrooper',
  ...'bantha battledroid dewback grievous iden jawa yoda'.split(' ').map((n) => `galaxy/bf2017/crew/${n}`),
  'galaxy/surface/bantha', 'galaxy/surface/c3po', 'galaxy/surface/rebelpilot',
]);

const MIB = 1024 ** 2;
export function sizeCap(key) {
  if (key.startsWith('galaxy/surface/')) return 2.2 * MIB;
  if (key === 'seven-forms/duelist') return 4.6 * MIB;
  return 3 * MIB;
}

// ---- classes --------------------------------------------------------------

// What a whole figure is when its material name says nothing
const FILE_CLASS = {
  c3po: 'mirror-metal',
  vader: 'clearcoat-armor', stormtrooper: 'clearcoat-armor', rex: 'clearcoat-armor',
  senateguard: 'clearcoat-armor', tiepilot: 'clearcoat-armor', iden: 'clearcoat-armor',
  jango: 'silver-armor', dindjarin: 'cloth-sheen',
  ahsoka: 'cloth-sheen', luke: 'cloth-sheen', leia: 'cloth-sheen', obiwan: 'cloth-sheen',
  yoda: 'cloth-sheen', palpatine: 'cloth-sheen', jawa: 'cloth-sheen', han: 'cloth-sheen',
  duelist: 'cloth-sheen', rebelpilot: 'cloth-sheen', bantha: 'cloth-sheen', officer: 'cloth-sheen',
  gamorrean: 'skin-sss', greedo: 'skin-sss', dewback: 'skin-sss',
  battledroid: 'hull-painted', grievous: 'hull-painted',
};

/** The class of one material in one figure's file. */
export function materialClass(name, file) {
  const text = String(name ?? '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  const has = (pattern) => pattern.test(text);
  if (file === 'c3po') return 'mirror-metal';
  if (has(/\b(eyes?|cornea|visor|lens|glass)\b/)) return 'cornea-glass';
  if (file === 'dindjarin' && has(/armor|helmet|jetpack/)) return 'mirror-metal';
  if (has(/glove|shoe|boot|pouch|\bteeth\b|weapon|equipment|equipement|saddle|hair|fourrure/)) return 'default-pbr';
  if (has(/flightsuit|kama|cape|cloth|sheets|robe|torso/) && FILE_CLASS[file] !== 'hull-painted') return 'cloth-sheen';
  if (has(/armou?r|helmet|pauldron|rangefind/)) return 'clearcoat-armor';
  if (has(/\b(head|face|face ?acc|skin)\b/) && !['battledroid', 'grievous'].includes(file)) return 'skin-sss';
  if (file === 'yoda' && has(/\bbody\b/)) return 'skin-sss';
  const named = classifyMaterial(name);
  // a droid's "metal" or a figure's generic mesh name is better told by its file
  if (named !== 'default-pbr' && named !== 'emissive-glow') return named;
  return FILE_CLASS[file] ?? 'default-pbr';
}

// metallic and roughness a texel: `lit` for the bright surface, `dark` for crevices
const SURFACES = {
  'mirror-metal': { lit: [0.98, 0.09], dark: [0.45, 0.38] },
  'silver-armor': { lit: [0.96, 0.14], dark: [0.0, 0.7] },
  'clearcoat-armor': { m: 0.14, r: [0.16, 0.3] },
  'cloth-sheen': { m: 0, r: [0.78, 0.94] },
  'dark-wool': { m: 0, r: [0.84, 0.92] },
  'skin-sss': { m: 0, r: [0.48, 0.64] },
  'cornea-glass': { m: 0, r: [0.04, 0.1] },
  'hull-painted': { m: 0.42, r: [0.32, 0.52] },
  'default-pbr': { m: 0.05, r: [0.52, 0.72] },
};
const RELIEF = {
  'mirror-metal': 0.6, 'silver-armor': 0.7, 'clearcoat-armor': 0.7, 'cloth-sheen': 1.1, 'skin-sss': 0.8,
  'cornea-glass': 0.6, 'hull-painted': 0.8, 'default-pbr': 0.9,
};

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const ramp = (v, lo, hi) => clamp((v - lo) / (hi - lo || 1));

// ---- maps -----------------------------------------------------------------

function boxBlur(values, w, h, radius) {
  const pass = (source, stride, length, lines, step) => {
    const out = new Float32Array(source.length);
    for (let line = 0; line < lines; line += 1) {
      for (let i = 0; i < length; i += 1) {
        let sum = 0;
        let n = 0;
        for (let k = Math.max(0, i - radius); k <= Math.min(length - 1, i + radius); k += 1) {
          sum += source[line * step + k * stride];
          n += 1;
        }
        out[line * step + i * stride] = sum / n;
      }
    }
    return out;
  };
  return pass(pass(values, 1, w, h, w), w, h, w, 1);
}

// Without a base colour the surface is a fine woven grain
function grainTile(size = 128) {
  const data = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const v = 160 + Math.round(10 * Math.sin((x * Math.PI) / 4) + 10 * Math.sin((y * Math.PI) / 4));
      data.fill(v, (y * size + x) * 3, (y * size + x) * 3 + 3);
    }
  }
  return { data, width: size, height: size };
}

async function pixels(image, cap) {
  if (!image) return grainTile();
  const { data, info } = await sharp(image)
    .resize(cap, cap, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#808080' })
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

function luminance({ data, width, height }) {
  const out = new Float32Array(width * height);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = (0.2126 * data[i * 3] + 0.7152 * data[i * 3 + 1] + 0.0722 * data[i * 3 + 2]) / 255;
  }
  return out;
}

const webp = (data, width, height, quality) => sharp(data, { raw: { width, height, channels: 3 } })
  .webp({ quality, smartSubsample: true }).toBuffer();

/** Packed ORM: R = cavity AO, G = roughness, B = metallic. */
export async function ormMap(image, cls, { cap = 512, quality = 92 } = {}) {
  const source = await pixels(image, cap);
  const { data, width, height } = source;
  const lum = luminance(source);
  const around = boxBlur(lum, width, height, 4);
  const surface = SURFACES[cls] ?? SURFACES['default-pbr'];
  const out = Buffer.alloc(width * height * 3);
  for (let i = 0; i < lum.length; i += 1) {
    const ao = clamp(1 - Math.max(0, around[i] - lum[i]) * 1.2, 0.72, 1);
    let metal;
    let rough;
    if (cls === 'mirror-metal' || cls === 'silver-armor') {
      const [r, g, b] = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
      const hi = Math.max(r, g, b);
      let t;
      // gold plate is bright in its strongest channel; silver is also colourless
      if (cls === 'mirror-metal') t = ramp(hi / 255, 0.22, 0.55);
      else t = ramp(lum[i], 0.3, 0.5) * (1 - ramp((hi - Math.min(r, g, b)) / (hi || 1), 0.12, 0.28));
      metal = surface.dark[0] + (surface.lit[0] - surface.dark[0]) * t;
      rough = surface.dark[1] + (surface.lit[1] - surface.dark[1]) * t;
    } else {
      metal = surface.m;
      // darker texels in a patch read as worn or recessed, so rougher
      const t = clamp(0.5 + (around[i] - lum[i]) * 3);
      rough = surface.r[0] + (surface.r[1] - surface.r[0]) * t;
    }
    out[i * 3] = Math.round(ao * 255);
    out[i * 3 + 1] = Math.round(rough * 255);
    out[i * 3 + 2] = Math.round(metal * 255);
  }
  return webp(out, width, height, quality);
}

/** Tangent-space micro relief from luminance, glTF's +Y (green is up the image). */
export async function normalMap(image, strength, { cap = 512, quality = 92 } = {}) {
  const source = await pixels(image, cap);
  const { width, height } = source;
  const h = boxBlur(luminance(source), width, height, 1);
  const at = (x, y) => h[clamp(y, 0, height - 1) * width + clamp(x, 0, width - 1)];
  const out = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)
        - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1)) / 4;
      const down = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)
        - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1)) / 4;
      // a hard painted edge is not a cliff
      const n = [clamp(-dx * strength, -0.5, 0.5), clamp(down * strength, -0.5, 0.5), 1];
      const length = Math.hypot(...n);
      const o = (y * width + x) * 3;
      for (let c = 0; c < 3; c += 1) out[o + c] = Math.round((n[c] / length) * 127.5 + 127.5);
    }
  }
  return webp(out, width, height, quality);
}

// ---- GLB ------------------------------------------------------------------

export function readGlb(buffer) {
  const data = Buffer.from(buffer);
  const { json } = parseGlbJson(data);
  const binAt = 20 + data.readUInt32LE(12);
  const bin = data.length > binAt ? data.subarray(binAt + 8, binAt + 8 + data.readUInt32LE(binAt)) : Buffer.alloc(0);
  return { json, bin };
}

const padded = (buffer, fill) => Buffer.concat([buffer, Buffer.alloc((4 - (buffer.length % 4)) % 4, fill)]);

export function writeGlb({ json, bin }) {
  const text = padded(Buffer.from(JSON.stringify(json)), 0x20);
  const body = padded(bin, 0);
  const head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(28 + text.length + body.length, 8);
  head.writeUInt32LE(text.length, 12);
  head.writeUInt32LE(0x4e4f534a, 16);
  const chunk = Buffer.alloc(8);
  chunk.writeUInt32LE(body.length, 0);
  chunk.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, text, chunk, body]);
}

// where a bufferView's stored bytes are: meshopt's compressed stream, else itself
const stored = (view) => view.extensions?.EXT_meshopt_compression ?? view;

function viewBytes({ json, bin }, index) {
  const at = stored(json.bufferViews[index]);
  if (at.buffer !== 0) throw new Error(`bufferView ${index} is not in the GLB's own buffer`);
  const offset = at.byteOffset ?? 0;
  return bin.subarray(offset, offset + at.byteLength);
}

const imageViews = (json) => new Set((json.images ?? []).map((image) => image.bufferView));

const RIG_KEYS = ['scene', 'scenes', 'nodes', 'skins', 'meshes', 'animations', 'accessors'];

/**
 * Throws unless the two GLBs ({ json, bin }) hold the same rig and geometry:
 * hierarchy, joints, clips and accessors equal in the JSON, and every
 * non-image bufferView (IBMs, weights, positions, keys) equal byte for byte.
 */
export function exactBoneMatch(before, after) {
  for (const key of RIG_KEYS) {
    if (!isDeepStrictEqual(before.json[key], after.json[key])) throw new Error(`rig changed: ${key}`);
  }
  const data = (glb) => {
    const images = imageViews(glb.json);
    return (glb.json.bufferViews ?? []).map((_, i) => i).filter((i) => !images.has(i));
  };
  const was = data(before);
  const is = data(after);
  if (was.length !== is.length || was.some((v, i) => v !== is[i])) throw new Error('rig changed: bufferViews');
  for (const i of was) {
    const shape = (glb) => {
      const view = structuredClone(glb.json.bufferViews[i]);
      if (stored(view).buffer === 0) delete stored(view).byteOffset;
      return view;
    };
    if (!isDeepStrictEqual(shape(before), shape(after))) throw new Error(`rig changed: bufferView ${i}`);
    // a meshopt fallback view has no bytes of its own
    if (stored(before.json.bufferViews[i]).buffer === 0 && !viewBytes(before, i).equals(viewBytes(after, i))) {
      throw new Error(`rig changed: bytes of bufferView ${i}`);
    }
  }
  return true;
}

// lays the BIN out again with the new images after the old views
function repack({ json, bin }, added) {
  const parts = [];
  let length = 0;
  const push = (bytes) => {
    const offset = length;
    parts.push(padded(bytes, 0));
    length += parts.at(-1).length;
    return offset;
  };
  for (let i = 0; i < json.bufferViews.length; i += 1) {
    if (added.has(i)) continue;
    const at = stored(json.bufferViews[i]);
    if (at.buffer === 0) at.byteOffset = push(viewBytes({ json, bin }, i));
  }
  for (const [i, bytes] of added) {
    Object.assign(json.bufferViews[i], { byteOffset: push(bytes), byteLength: bytes.length });
  }
  const out = Buffer.concat(parts);
  json.buffers[0].byteLength = out.length;
  return { json, bin: out };
}

// ---- upgrade --------------------------------------------------------------

const use = (json, name) => {
  json.extensionsUsed = [...new Set([...(json.extensionsUsed ?? []), name])];
};

function physical(json, material, cls, file) {
  const extensions = material.extensions ?? {};
  delete extensions.KHR_materials_unlit;
  const set = (name, value) => {
    if (extensions[name]) return;
    extensions[name] = value;
    use(json, name);
  };
  const lacquer = file === 'vader' || file === 'senateguard';
  if (cls === 'clearcoat-armor') {
    set('KHR_materials_clearcoat', {
      clearcoatFactor: lacquer ? 0.55 : 0.35, clearcoatRoughnessFactor: lacquer ? 0.14 : 0.24,
    });
    set('KHR_materials_ior', { ior: 1.5 });
  } else if (cls === 'mirror-metal') {
    if (file === 'c3po') set('KHR_materials_clearcoat', { clearcoatFactor: 0.45, clearcoatRoughnessFactor: 0.12 });
    set('KHR_materials_ior', { ior: 1.5 });
  } else if (cls === 'silver-armor') {
    set('KHR_materials_ior', { ior: 1.5 });
  } else if (cls === 'cloth-sheen') {
    const darkWool = file === 'vader' || file === 'palpatine' || (file === 'duelist' && /cape|robe|cloak/i.test(material.name ?? ''));
    if (darkWool) {
      // Linear equivalents of #0b0b0e heavy black wool (multiplicative tint over dark texture) and #141418 sheen
      if (file === 'vader') {
        const pbr = (material.pbrMetallicRoughness ??= {});
        pbr.baseColorFactor = pbr.baseColorTexture ? [0.22, 0.22, 0.27, 1] : [0.0033, 0.0033, 0.0044, 1];
      }
      set('KHR_materials_sheen', { sheenColorFactor: [0.007, 0.007, 0.009], sheenRoughnessFactor: 0.85 });
    } else {
      // glTF KHR_materials_sheen is linear-space: 0.032 linear ≈ 20% sRGB subtle cloth rim
      set('KHR_materials_sheen', { sheenColorFactor: [0.032, 0.032, 0.032], sheenRoughnessFactor: PBR_PRESETS[cls].sheenRoughness });
    }
  } else if (cls === 'cornea-glass') {
    set('KHR_materials_ior', { ior: PBR_PRESETS[cls].ior });
    set('KHR_materials_clearcoat', { clearcoatFactor: 1, clearcoatRoughnessFactor: 0.04 });
  }
  if (Object.keys(extensions).length) material.extensions = extensions;
  else delete material.extensions;
  if (json.extensionsUsed) {
    json.extensionsUsed = json.extensionsUsed.filter((e) => e !== 'KHR_materials_unlit');
    if (json.extensionsRequired) {
      json.extensionsRequired = json.extensionsRequired.filter((e) => e !== 'KHR_materials_unlit');
    }
  }
}

// a material's textures need the UV set on every primitive that draws it
function hasUv(json, index, texCoord) {
  const users = (json.meshes ?? []).flatMap((m) => m.primitives).filter((p) => p.material === index);
  return users.every((p) => p.attributes[`TEXCOORD_${texCoord}`] !== undefined);
}

/**
 * The upgraded GLB of one figure. `file` is its name without `.glb`; `cap` and
 * `quality` size the generated maps. Returns { glb, classes, skipped }.
 */
export async function upgradeGlb(buffer, file, { cap = 512, quality = 92 } = {}) {
  const glb = readGlb(buffer);
  const { json } = glb;
  json.textures ??= [];
  json.images ??= [];
  const added = new Map();
  const made = new Map();
  const classes = [];
  const skipped = [];

  const texture = async (cacheKey, name, sampler, make) => {
    if (made.has(cacheKey)) return made.get(cacheKey);
    const bytes = await make();
    const bufferView = json.bufferViews.push({ buffer: 0, byteLength: bytes.length }) - 1;
    added.set(bufferView, bytes);
    const source = json.images.push({ name, mimeType: 'image/webp', bufferView }) - 1;
    const entry = { extensions: { EXT_texture_webp: { source } } };
    if (sampler !== undefined) entry.sampler = sampler;
    const index = json.textures.push(entry) - 1;
    for (const list of ['extensionsUsed', 'extensionsRequired']) {
      json[list] = [...new Set([...(json[list] ?? []), 'EXT_texture_webp'])];
    }
    made.set(cacheKey, index);
    return index;
  };

  for (const [index, material] of (json.materials ?? []).entries()) {
    const cls = materialClass(material.name, file);
    classes.push({ name: material.name ?? '', cls });
    physical(json, material, cls, file);

    const pbr = (material.pbrMetallicRoughness ??= {});
    const base = pbr.baseColorTexture;
    const baseTexture = base && json.textures[base.index];
    const source = baseTexture?.extensions?.EXT_texture_webp?.source ?? baseTexture?.source;
    const needs = !pbr.metallicRoughnessTexture || !material.occlusionTexture || !material.normalTexture;
    if (!needs) continue;
    // KTX2 cannot be decoded here: the factors and extensions above are all it gets
    if (baseTexture?.extensions?.KHR_texture_basisu || json.images[source]?.mimeType === 'image/ktx2') {
      skipped.push(`${material.name}: ktx2`);
      continue;
    }
    // the maps sit on the base colour's UVs, its texture_transform included
    const info = base ? structuredClone(base) : { index: 0 };
    const texCoord = info.extensions?.KHR_texture_transform?.texCoord ?? info.texCoord ?? 0;
    if (!hasUv(json, index, texCoord)) {
      // no map can be laid on it, so the class goes into the factors
      if (!pbr.metallicRoughnessTexture) {
        const surface = SURFACES[cls] ?? SURFACES['default-pbr'];
        pbr.metallicFactor = surface.m ?? surface.lit[0];
        pbr.roughnessFactor = surface.r ? (surface.r[0] + surface.r[1]) / 2 : surface.lit[1];
      }
      skipped.push(`${material.name}: no UVs`);
      continue;
    }
    const image = base ? Buffer.from(viewBytes(glb, json.images[source].bufferView)) : null;
    const bind = (i) => ({ ...structuredClone(info), index: i });
    const sampler = baseTexture?.sampler;
    const ormClass = cls === 'cloth-sheen' && (file === 'vader' || file === 'palpatine') ? 'dark-wool' : cls;
    const orm = () => texture(`orm:${source}:${ormClass}`, `${material.name ?? file}_orm`, sampler,
      () => ormMap(image, ormClass, { cap, quality }));

    if (!pbr.metallicRoughnessTexture) {
      const packed = await orm();
      pbr.metallicRoughnessTexture = bind(packed);
      pbr.metallicFactor = 1;
      pbr.roughnessFactor = 1;
      material.occlusionTexture ??= bind(packed);
    } else if (!material.occlusionTexture) {
      // authored metal and roughness stay as they are: AO goes in a map of its own
      material.occlusionTexture = bind(await orm());
    }
    if (!material.normalTexture) {
      const relief = RELIEF[cls] ?? 0.8;
      material.normalTexture = bind(await texture(`normal:${source}:${relief}`, `${material.name ?? file}_normal`,
        sampler, () => normalMap(image, relief, { cap, quality })));
    }
  }

  const out = writeGlb(repack(glb, added));
  exactBoneMatch(readGlb(buffer), readGlb(out));
  return { glb: out, classes, skipped };
}

/** upgradeGlb, with smaller maps when the file would pass its cap. */
export async function upgradeWithinCap(buffer, file, cap) {
  for (const options of [{ cap: 512, quality: 92 }, { cap: 256, quality: 84 }, { cap: 128, quality: 80 }]) {
    const result = await upgradeGlb(buffer, file, options);
    if (result.glb.length <= cap) return { ...result, mapSize: options.cap };
  }
  throw new Error(`${file} stays over its cap of ${(cap / MIB).toFixed(1)} MiB`);
}

export function summarize(buffer, fileName) {
  const audit = analyzeGlb(parseGlbJson(buffer), fileName);
  const { json } = readGlb(buffer);
  const materials = json.materials ?? [];
  const having = (name) => materials.filter((m) => m.extensions?.[name]).length;
  return {
    bytes: buffer.length,
    bones: (json.skins ?? []).reduce((sum, skin) => sum + skin.joints.length, 0),
    skins: json.skins?.length ?? 0,
    clips: (json.animations ?? []).map((a) => a.name),
    materials: materials.length,
    noN: audit.missingNormal,
    noORM: audit.missingOrm,
    noAO: audit.missingAo,
    clearcoat: having('KHR_materials_clearcoat'),
    sheen: having('KHR_materials_sheen'),
    ior: having('KHR_materials_ior'),
    meshopt: audit.extensions.meshopt,
    chromeBugs: audit.chromeBugs,
  };
}

const exists = (path) => access(path).then(() => true, () => false);

async function main(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { out: { type: 'string', default: 'tmp/rigged-pbr' }, dry: { type: 'boolean' } },
  });
  const out = resolve(values.out);
  const before = join(out, 'batch2_before');
  const after = join(out, 'batch2_after');
  await Promise.all([mkdir(before, { recursive: true }), mkdir(after, { recursive: true })]);
  // reading each result back through gltf-transform proves its meshopt streams still decode
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

  const report = [];
  for (const key of positionals.length ? positionals : TARGETS) {
    const path = resolve('public/models', `${key}.glb`);
    const safe = `rigged_${key.replace(/[^a-z0-9]+/gi, '_')}.glb`;
    try {
      const backup = join(before, safe);
      if (!(await exists(backup))) await copyFile(path, backup);
      const source = await readFile(backup);
      if (!readGlb(source).json.skins?.length) throw new Error('not rigged');
      const result = await upgradeWithinCap(source, basename(key), sizeCap(key));
      await io.readBinary(result.glb);
      await writeFile(join(after, safe), result.glb);
      if (!values.dry) await writeFile(path, result.glb);
      report.push({
        key,
        status: 'ok',
        mapSize: result.mapSize,
        classes: result.classes,
        skipped: result.skipped,
        before: summarize(source, path),
        after: summarize(result.glb, path),
      });
    } catch (error) {
      report.push({ key, status: `FAILED: ${error.message}` });
      process.exitCode = 1;
    }
  }
  await writeFile(join(out, 'batch2_rigged_report.json'), JSON.stringify(report, null, 2));

  console.log('key | KB before -> after | bones | noN | noORM | cc/sh/ior/opt | chromeBugs | status');
  for (const { key, status, before: b, after: a, skipped, mapSize } of report) {
    if (!a) console.log(`${key} | ${status}`);
    else {
      console.log([
        key,
        `${Math.round(b.bytes / 1024)} -> ${Math.round(a.bytes / 1024)}`,
        `${a.bones}`,
        `${b.noN} -> ${a.noN}`,
        `${b.noORM} -> ${a.noORM}`,
        `${a.clearcoat}/${a.sheen}/${a.ior}/${a.meshopt ? 'y' : 'n'}`,
        `${a.chromeBugs}`,
        [status, mapSize < 512 ? `maps ${mapSize}` : '', ...skipped].filter(Boolean).join(', '),
      ].join(' | '));
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

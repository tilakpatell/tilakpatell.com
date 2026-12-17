// A dressed body's maps brought to the bar (7802094675): the game's 2,048 maps
// raised to 4,096 (8,192 for the face) by baking in what its shader layered on
// at run time, as materials.jsonl records it: the detail normal and smoothness,
// one of three slices chosen per texel by the AOSlice map's green channel,
// tiled Detail_Tiling times and scaled by NormalDetail_Intensity and
// SmoothnessDetail_Intensity. Then each garment is recoloured for the desert
// (the game's light and shade in its colour kept, the hue replaced), dust is laid
// where the game's wear mask and the creases put it, and skin gets pores.
// Every material keeps its name: the weathering tool (claude/tatooine-weathering)
// finds them by it and lays the final wear.
//
//   node scripts/houdini/world/people/bake.mjs <dressed.glb> <out.glb> <recipe.json>
//   recipe: { "<material name>": { "tint": [r,g,b] (0..1, sRGB) | null, "amount": 0..1, "dust": 0..1, "size": 4096|8192, "pores": bool,
//             "detail": "<a single map in detailmaps/, e.g. t_cloth_03_ns>", "tiling": n, "normal": 0..1,
//             "roughness": [min, max] (the result squeezed into this range), "poreTiling": n,
//             "alpha": "OPAQUE"|"MASK"|"BLEND", "bake": false (alpha only) } }
//
//   recolour(rgb, tint, amount, mean)  one texel: the tint carrying the texel's lightness against the map's mean (pure)
//   whiteout(n, d, k)                  a detail normal laid over a base normal, both unit tangent-space (pure)
//   tile(u, v, tiling, size)           the detail texel a surface texel reads (pure)
//   poreHeight(size, seed)             a tileable field of small pits, 0..1 (pure)

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { existsSync, readFileSync } from 'node:fs';
import { constants, setPriority } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ASSETS, EXPORT } from './game.mjs';

const MATERIALS = 'C:/Users/tilak/Downloads/BF2_Extract/upload_surfaces/materials.jsonl';
const SAND = [0.62, 0.52, 0.38];

const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

export function recolour([r, g, b], tint, amount, mean) {
  if (!tint || amount <= 0) return [r, g, b];
  const L = lum(toLin(r), toLin(g), toLin(b));
  const k = mean > 1e-4 ? L / mean : 1;
  return [0, 1, 2].map((i) => {
    const want = clamp01(toSrgb(clamp01(toLin(tint[i]) * k)));
    return [r, g, b][i] * (1 - amount) + want * amount;
  });
}

export function whiteout([nx, ny, nz], [dx, dy, dz], k) {
  const x = nx + dx * k;
  const y = ny + dy * k;
  const z = nz * (dz * k + (1 - k)); // k = 0 keeps the base
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

export const tile = (u, v, tiling, size) => {
  const fx = (((u * tiling) % 1) + 1) % 1;
  const fy = (((v * tiling) % 1) + 1) % 1;
  return [fx * size - 0.5, fy * size - 0.5];
};

export function poreHeight(size = 512, seed = 7) {
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const h = new Float32Array(size * size).fill(1);
  const pits = Math.round(size * size * 0.012);
  for (let p = 0; p < pits; p++) {
    const cx = rnd() * size;
    const cy = rnd() * size;
    const r = 0.8 + rnd() * 1.6;
    const depth = 0.4 + rnd() * 0.6;
    const R = Math.ceil(r * 2.5);
    for (let oy = -R; oy <= R; oy++)
      for (let ox = -R; ox <= R; ox++) {
        const x = (Math.floor(cx) + ox + size) % size;
        const y = (Math.floor(cy) + oy + size) % size;
        const d2 = ((Math.floor(cx) + ox - cx) ** 2 + (Math.floor(cy) + oy - cy) ** 2) / (r * r);
        h[y * size + x] -= depth * Math.exp(-d2);
      }
  }
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of h) (lo = Math.min(lo, v)), (hi = Math.max(hi, v));
  for (let i = 0; i < h.length; i++) h[i] = (h[i] - lo) / (hi - lo || 1);
  return h;
}

// --- reading the game's records and maps (read only) ---

const key = (p) =>
  p
    .toLowerCase()
    .replace(/\\/g, '/')
    .replace(/^textures\//, '')
    .replace(/^a3\//, '')
    .replace(/\.png$/, '');

let index;
function recordFor(extras) {
  if (!index) {
    index = new Map();
    for (const line of readFileSync(MATERIALS, 'utf8').split('\n')) {
      if (!line) continue;
      for (const m of JSON.parse(line).materials ?? []) {
        for (const t of Object.values(m.textures ?? {})) if (!index.has(key(t))) index.set(key(t), m);
      }
    }
  }
  for (const t of Object.values(extras?.textures ?? {})) {
    const m = index.get(key(t));
    if (m) return m;
  }
  return null;
}

const master = (rel) => {
  const r = rel.replace(/^textures\//, '');
  return [join(ASSETS, 'masters', r), join(EXPORT, 'textures', r)].find((p) => existsSync(p)) ?? null;
};

async function raw(input, size, channels) {
  const { data } = await sharp(input, { limitInputPixels: false })
    .resize(size, size, { kernel: 'lanczos3', fit: 'fill' })
    .removeAlpha()
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (channels === 4) return data;
  const out = Buffer.alloc(size * size * channels);
  for (let i = 0, j = 0; i < data.length; i += 4, j += channels) for (let c = 0; c < channels; c++) out[j + c] = data[i + c];
  return out;
}

async function rgba(path) {
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

function bilinear(img, x, y, c) {
  const { data, w, h } = img;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const at = (xx, yy) => data[((((yy % h) + h) % h) * w + (((xx % w) + w) % w)) * 4 + c];
  return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
}

// one material's three maps at `size`, as raw RGB buffers
async function bakeMaterial(mat, want, size) {
  const extras = mat.getExtras() ?? {};
  const rec = recordFor(extras);
  const vec = rec?.vectors ?? {};
  // the recipe may lay one of the game's own single detail maps where the game laid none (tiling 0)
  const own = want.detail ? master(`textures/characters/detailmaps/${want.detail}.png`) : null;
  const tiling = own ? [want.tiling ?? 8, want.tiling ?? 8, want.tiling ?? 8] : (vec.Detail_Tiling ?? [6, 6, 6]);
  const nInt = own ? [2 * (want.normal ?? 0.5), 2 * (want.normal ?? 0.5), 2 * (want.normal ?? 0.5)] : (vec.NormalDetail_Intensity ?? [1, 1, 1]);
  const sInt = own ? [1, 1, 1] : (vec.SmoothnessDetail_Intensity ?? [1, 1, 1]);
  const tex = extras.textures ?? {};

  const baseTex = mat.getBaseColorTexture();
  const normTex = mat.getNormalTexture();
  const ormTex = mat.getMetallicRoughnessTexture() ?? mat.getOcclusionTexture();
  const n = size * size;
  const col = baseTex ? await raw(Buffer.from(baseTex.getImage()), size, 3) : Buffer.alloc(n * 3, 200);
  const nor = normTex ? await raw(Buffer.from(normTex.getImage()), size, 3) : Buffer.alloc(n * 3);
  if (!normTex) for (let i = 0; i < n; i++) (nor[i * 3] = 128), (nor[i * 3 + 1] = 128), (nor[i * 3 + 2] = 255);
  const orm = ormTex ? await raw(Buffer.from(ormTex.getImage()), size, 3) : null;
  const ormOut = Buffer.alloc(n * 3);
  if (orm) orm.copy(ormOut);
  else for (let i = 0; i < n; i++) (ormOut[i * 3] = 255), (ormOut[i * 3 + 1] = 178), (ormOut[i * 3 + 2] = 0);

  // the detail slices and the map that picks among them
  const arr = tex.NormalDetailTextureArray && master(tex.NormalDetailTextureArray.replace(/\.png$/, '_000.png')) ? tex.NormalDetailTextureArray : null;
  const slices = own ? await rgba(own).then((img) => [img, img, img]) : arr ? await Promise.all([0, 1, 2].map((s) => master(arr.replace(/\.png$/, `_00${s}.png`))).map((p) => (p ? rgba(p) : null))) : [];
  const aosl = tex.AOSlice && master(tex.AOSlice) ? await raw(master(tex.AOSlice), size, 3) : null;
  const wear = tex.WeatheringMask && master(tex.WeatheringMask) ? await raw(master(tex.WeatheringMask), size, 3) : null;
  // pores: the pit field and its slope, worked out once
  let pores = null;
  if (want.pores) {
    const h = poreHeight(512);
    const gx = new Float32Array(h.length);
    const gy = new Float32Array(h.length);
    const at = (x, y) => h[((y + 512) % 512) * 512 + ((x + 512) % 512)];
    for (let y = 0; y < 512; y++)
      for (let x = 0; x < 512; x++) {
        gx[y * 512 + x] = (at(x + 1, y) - at(x - 1, y)) * 0.5;
        gy[y * 512 + x] = (at(x, y + 1) - at(x, y - 1)) * 0.5;
      }
    pores = { h, gx, gy, tiling: want.poreTiling ?? 24 };
  }

  // the map's mean lightness, so a recolour keeps the garment's own light and shade
  // (texels outside every UV island are black, and are left out)
  let mean = 0;
  let count = 0;
  for (let i = 0; i < n; i += 61) {
    const L = lum(toLin(col[i * 3] / 255), toLin(col[i * 3 + 1] / 255), toLin(col[i * 3 + 2] / 255));
    if (L > 0.004) (mean += L), count++;
  }
  mean /= count || 1;

  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const u = (x + 0.5) / size;
      let nn = [(nor[i * 3] / 255) * 2 - 1, (nor[i * 3 + 1] / 255) * 2 - 1, (nor[i * 3 + 2] / 255) * 2 - 1];
      let rough = ormOut[i * 3 + 1] / 255;
      const ao = ormOut[i * 3] / 255;

      if (slices.length && (aosl || own)) {
        const s = own || !aosl ? 0 : Math.min(2, Math.round((aosl[i * 3 + 1] / 255) * 2));
        const img = slices[s];
        if (img) {
          const [tx, ty] = tile(u, v, tiling[s] || 6, img.w);
          const dx = (bilinear(img, tx, ty, 0) / 255) * 2 - 1;
          const dy = (bilinear(img, tx, ty, 1) / 255) * 2 - 1;
          const dz = Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy));
          nn = whiteout(nn, [dx, dy, dz], clamp01((nInt[s] ?? 1) * 0.5));
          const sm = bilinear(img, tx, ty, 2) / 255; // the slice's smoothness, 0.5 neutral
          rough = clamp01(rough - (sm - 0.5) * (sInt[s] ?? 1) * 0.5);
        }
      }
      if (pores) {
        const [tx, ty] = tile(u, v, pores.tiling, 512);
        const j = (((Math.round(ty) % 512) + 512) % 512) * 512 + (((Math.round(tx) % 512) + 512) % 512);
        const gx = pores.gx[j];
        const gy = pores.gy[j];
        nn = whiteout(nn, [-gx, -gy, 1 / Math.hypot(gx, gy, 1)], 0.35);
        rough = clamp01(rough + (1 - pores.h[j]) * 0.08);
      }

      let c = [col[i * 3] / 255, col[i * 3 + 1] / 255, col[i * 3 + 2] / 255];
      c = recolour(c, want.tint, want.amount ?? 1, mean);
      if (want.dust) {
        const w = wear ? Math.max(wear[i * 3] / 255, wear[i * 3 + 1] / 255) : 0;
        const d = clamp01(want.dust * (0.55 * w + 0.6 * (1 - ao)));
        c = c.map((ch, k) => ch * (1 - d) + SAND[k] * d);
        rough = rough * (1 - d) + 0.92 * d;
      }
      for (let k = 0; k < 3; k++) col[i * 3 + k] = Math.round(clamp01(c[k]) * 255);
      for (let k = 0; k < 3; k++) nor[i * 3 + k] = Math.round((nn[k] * 0.5 + 0.5) * 255);
      if (want.roughness) rough = want.roughness[0] + rough * (want.roughness[1] - want.roughness[0]); // e.g. skin: never wet, never chalk
      ormOut[i * 3 + 1] = Math.round(rough * 255);
    }
  }
  const enc = (buf) => sharp(buf, { raw: { width: size, height: size, channels: 3 } });
  return {
    color: await enc(col).jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toBuffer(),
    normal: await enc(nor).png({ compressionLevel: 6 }).toBuffer(),
    orm: await enc(ormOut).png({ compressionLevel: 6 }).toBuffer(),
    detail: !!slices.length,
  };
}

export async function bake(input, out, recipe) {
  try {
    setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
  } catch {
    // not allowed here: carry on at normal priority
  }
  sharp.concurrency(4);
  await MeshoptDecoder.ready;
  await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const doc = await io.read(input);
  const done = [];
  for (const mat of doc.getRoot().listMaterials()) {
    const want = recipe[mat.getName()];
    if (!want) continue;
    if (want.alpha) mat.setAlphaMode(want.alpha);
    if (want.bake === false) continue;
    const size = want.size ?? 4096;
    const t0 = Date.now();
    const maps = await bakeMaterial(mat, want, size);
    const put = (name, buf, mime) => doc.createTexture(`${mat.getName()}_${name}`).setImage(new Uint8Array(buf)).setMimeType(mime);
    const orm = put('orm', maps.orm, 'image/png');
    mat.setBaseColorTexture(put('color', maps.color, 'image/jpeg'));
    mat.setNormalTexture(put('normal', maps.normal, 'image/png'));
    mat.setMetallicRoughnessTexture(orm);
    mat.setOcclusionTexture(orm);
    mat.setRoughnessFactor(1).setMetallicFactor(1);
    done.push({ material: mat.getName(), size, detail: maps.detail, seconds: Math.round((Date.now() - t0) / 1000) });
    console.log(JSON.stringify(done.at(-1)));
  }
  const { prune } = await import('@gltf-transform/functions');
  await doc.transform(prune());
  await io.write(out, doc);
  return done;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [input, out, recipe] = process.argv.slice(2);
  bake(input, out, JSON.parse(readFileSync(recipe, 'utf8'))).catch((e) => {
    console.error(e.stack);
    process.exit(1);
  });
}

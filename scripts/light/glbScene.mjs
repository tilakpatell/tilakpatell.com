// A ship from its own file, for the reference renderer (./trace.mjs): every
// triangle in world space with its normals, UVs and tangents, and every
// material as glTF's metallic-roughness says it is, its maps decoded. Nothing
// is tuned: the file is the truth the reference draws; whether the file's
// own numbers are physical is ./audit.mjs's question.
//
// loadGlb(file, { maxTex }) → { tris, pos, nor, uv, tan, mat, materials, box }
//   pos, nor: Float32Array, 9 a triangle (three corners); uv: 6 a triangle; tan: 12 (xyz, w a corner); col: 9, the
//   corners' COLOR_0 (glTF multiplies it into the base colour; 1 where the file has none);
//   mat: Uint16Array, a triangle's material; box [[min], [max]]
//   materials: [{ name, base, baseMap, metal, rough, mrMap, normalMap, normalScale, emissive, emissiveMap,
//     alpha, blend }]: a map is { w, h, data: Float32Array RGBA, linear }, its colour already linear
//   maxTex: the longest side a map is decoded at (2,048 by default; the file's own on the desktop's set)
// mapOf(texture, { srgb, maxTex }) → a decoded map
// sampleMap(map, u, v, out) → out[0 … 3], bilinear, repeating

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const LUT = new Float32Array(256).map((_, i) => toLinear(i / 255));

export async function mapOf(texture, { srgb = false, maxTex = 2048 } = {}) {
  if (!texture) return null;
  const bytes = texture.getImage();
  if (!bytes) return null;
  let img = sharp(Buffer.from(bytes)).ensureAlpha();
  const meta = await img.metadata();
  const side = Math.max(meta.width, meta.height);
  if (side > maxTex) img = img.resize({ width: Math.round((meta.width * maxTex) / side), height: Math.round((meta.height * maxTex) / side), kernel: 'lanczos3' });
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  const out = new Float32Array(info.width * info.height * 4);
  for (let i = 0; i < info.width * info.height; i++) {
    for (let c = 0; c < 3; c++) out[i * 4 + c] = srgb ? LUT[data[i * 4 + c]] : data[i * 4 + c] / 255;
    out[i * 4 + 3] = data[i * 4 + 3] / 255;
  }
  return { w: info.width, h: info.height, data: out };
}

export function sampleMap(map, u, v, out) {
  const x = (u - Math.floor(u)) * map.w - 0.5;
  const y = (v - Math.floor(v)) * map.h - 0.5;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const W = map.w;
  const H = map.h;
  const xa = ((x0 % W) + W) % W;
  const xb = (xa + 1) % W;
  const ya = ((y0 % H) + H) % H;
  const yb = (ya + 1) % H;
  const d = map.data;
  for (let c = 0; c < 4; c++) {
    const a = d[(ya * W + xa) * 4 + c] * (1 - fx) + d[(ya * W + xb) * 4 + c] * fx;
    const b = d[(yb * W + xa) * 4 + c] * (1 - fx) + d[(yb * W + xb) * 4 + c] * fx;
    out[c] = a * (1 - fy) + b * fy;
  }
  return out;
}

async function materialOf(m, maxTex, cache) {
  const tex = async (t, srgb) => {
    if (!t) return null;
    const key = `${srgb}:${t.getURI() || t.getName()}:${cache.size}`;
    if (!cache.has(t)) cache.set(t, await mapOf(t, { srgb, maxTex }));
    return key && cache.get(t);
  };
  const strength = m.getExtension('KHR_materials_emissive_strength')?.getEmissiveStrength?.() ?? 1;
  const base = m.getBaseColorFactor();
  return {
    name: m.getName(),
    base: base.slice(0, 3),
    alpha: base[3],
    blend: m.getAlphaMode() === 'BLEND',
    baseMap: await tex(m.getBaseColorTexture(), true),
    metal: m.getMetallicFactor(),
    rough: m.getRoughnessFactor(),
    mrMap: await tex(m.getMetallicRoughnessTexture(), false),
    normalMap: await tex(m.getNormalTexture(), false),
    normalScale: m.getNormalScale(),
    emissive: m.getEmissiveFactor().map((v) => v * strength),
    emissiveMap: await tex(m.getEmissiveTexture(), true),
  };
}

// a 4 × 4 column-major matrix on a point, and on a direction (the normal's by the inverse transpose)
const xf = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
const xd = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2], m[1] * p[0] + m[5] * p[1] + m[9] * p[2], m[2] * p[0] + m[6] * p[1] + m[10] * p[2]];
function normalMatrix(m) {
  const [a, b, c, d, e, f, g, h, i] = [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]];
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C || 1;
  // (inverse transpose, as a 4 × 4 with no translation)
  return [A / det, B / det, C / det, 0, -(b * i - c * h) / det, (a * i - c * g) / det, -(a * h - b * g) / det, 0, (b * f - c * e) / det, -(a * f - c * d) / det, (a * e - b * d) / det, 0, 0, 0, 0, 1];
}
function mul(a, b) {
  const o = new Array(16).fill(0);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
function compose(t = [0, 0, 0], q = [0, 0, 0, 1], s = [1, 1, 1]) {
  const [x, y, z, w] = q;
  return [
    (1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
    2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
    2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ];
}

export async function loadGlb(file, { maxTex = 2048 } = {}) {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(file);
  const root = doc.getRoot();
  const cache = new Map();
  const mats = root.listMaterials();
  const materials = [];
  for (const m of mats) materials.push(await materialOf(m, maxTex, cache));
  const fallback = materials.length;
  materials.push({ name: '(none)', base: [1, 1, 1], alpha: 1, blend: false, metal: 1, rough: 1, normalScale: 1, emissive: [0, 0, 0] });
  const P = [];
  const N = [];
  const U = [];
  const T = [];
  const C = [];
  const M = [];
  const el = [];
  const visit = (node, parent) => {
    const world = mul(parent, node.getMatrix());
    const mesh = node.getMesh();
    if (mesh) {
      const inst = node.getExtension('EXT_mesh_gpu_instancing');
      const worlds = [];
      if (inst) {
        const at = inst.getAttribute('TRANSLATION');
        const ro = inst.getAttribute('ROTATION');
        const sc = inst.getAttribute('SCALE');
        const n = (at ?? ro ?? sc).getCount();
        for (let i = 0; i < n; i++) worlds.push(mul(world, compose(at?.getElement(i, []), ro?.getElement(i, []), sc?.getElement(i, []))));
      } else worlds.push(world);
      for (const prim of mesh.listPrimitives()) {
        if (prim.getMode() !== 4) continue; // (triangles only: a hull's lines and points draw no light)
        const pos = prim.getAttribute('POSITION');
        const nor = prim.getAttribute('NORMAL');
        const uv = prim.getAttribute('TEXCOORD_0');
        const tan = prim.getAttribute('TANGENT');
        const col = prim.getAttribute('COLOR_0');
        const idx = prim.getIndices();
        const count = idx ? idx.getCount() : pos.getCount();
        const mi = prim.getMaterial() ? mats.indexOf(prim.getMaterial()) : fallback;
        for (const w of worlds) {
          const nm = normalMatrix(w);
          for (let k = 0; k + 2 < count; k += 3) {
            for (let c = 0; c < 3; c++) {
              const i = idx ? idx.getScalar(k + c) : k + c;
              P.push(...xf(w, pos.getElement(i, el)));
              if (nor) {
                const n = xd(nm, nor.getElement(i, el));
                const l = Math.hypot(...n) || 1;
                N.push(n[0] / l, n[1] / l, n[2] / l);
              } else N.push(0, 0, 0);
              if (uv) U.push(...uv.getElement(i, el).slice(0, 2));
              else U.push(0, 0);
              if (tan) {
                const t = tan.getElement(i, el);
                const d = xd(w, t);
                T.push(d[0], d[1], d[2], t[3]);
              } else T.push(0, 0, 0, 0);
              if (col) C.push(...col.getElement(i, el).slice(0, 3));
              else C.push(1, 1, 1);
            }
            M.push(mi);
          }
        }
      }
    }
    for (const c of node.listChildren()) visit(c, world);
  };
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const n of scene.listChildren()) visit(n, I);
  const pos = Float32Array.from(P);
  const box = [
    [Infinity, Infinity, Infinity],
    [-Infinity, -Infinity, -Infinity],
  ];
  for (let i = 0; i < pos.length; i += 3) for (let c = 0; c < 3; c++) {
    box[0][c] = Math.min(box[0][c], pos[i + c]);
    box[1][c] = Math.max(box[1][c], pos[i + c]);
  }
  return { tris: M.length, pos, nor: Float32Array.from(N), uv: Float32Array.from(U), tan: Float32Array.from(T), col: Float32Array.from(C), mat: Uint16Array.from(M), materials, box };
}

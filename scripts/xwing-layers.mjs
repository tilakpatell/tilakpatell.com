// The X-wing's layers: what charles.woods's High Poly X-Wing Fighter (CC BY
// 4.0, 466,719 faces in its OBJ) has that the site's cut of it
// (public/models/galaxy/hero/xwing.glb, 620,145, scripts/hero-ships.mjs) lost,
// baked onto the cut's own UVs:
//
//   a normal map   the original's surface (its panel lines, rivets and
//                  greebles) in the tangent frame three makes for a map with
//                  no tangents (lib/bake-surface.mjs): the first face of the
//                  original facing out, met by a ray from a cage CAGE outside
//                  the cut's surface along its normal (one facing in, the
//                  underside of something overhanging, is passed through)
//   occlusion      AO_RAYS cosine-weighted rays from that surface against
//                  the original, to AO_REACH
//   metal-rough    from the cut's own colour maps (lib/xwing-surface.mjs):
//                  paint dielectric, machinery metal, recesses rough; the
//                  edges the normal map finds convex and the grime rougher
//
// occlusion, roughness and metalness in one map (R, G, B: glTF's layout).
// The nose (`xwing_nose`), which came with no UVs and no map, is given UVs
// (projected along the way it faces) and the hull paint's median colour,
// and baked as the rest. Its triangles are given corners of their own,
// never moved: every primitive's triangles are checked against the
// cut's on each write. Colour maps are untouched.
//
//   ultra: xwing.hq.glb, every baked map at 4,096 (the nose's 2,048)
//   high:  xwing.glb itself, at 2,048 (the nose's 1,024); mid and low draw
//          xwing.lo.glb (lib/three/lighter.js), which this leaves alone
//
// The bake is the same bytes each time: fixed ray sets, a seed by texel.
// xwing.glb is the input as well as the High output: a run first takes away
// what an earlier run added (`_baked` maps, the nose's UVs), so it can be
// made again; after scripts/hero-ships.mjs cuts xwing.glb afresh, run this.
//
//   NODE_USE_ENV_PROXY=1 node scripts/xwing-layers.mjs [--source <XWing_Woody.obj>] [--size 4096] [--rays 16]
//
// The original is fetched once through Sketchfab's download API (its source
// archive, 55 MB, whose OBJ is the original as uploaded) into
// $XWING_LAYERS_CACHE (the system's temp folder by default); it is not
// committed. --source takes that OBJ from elsewhere. Four workers trace; 4,096 takes some minutes.

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { availableParallelism, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { buildBvh, nearest, occluded } from './lib/bvh.mjs';
import { basisAbout, dilate, encodeNormal, hemisphere, rasterize, tangentFrame } from './lib/bake-surface.mjs';
import { paintColour, surfaceOf } from './lib/xwing-surface.mjs';
import { parseObj } from './lib/obj.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const LOW = join(ROOT, 'public/models/galaxy/hero/xwing.glb');
export const ULTRA = join(ROOT, 'public/models/galaxy/hero/xwing.hq.glb');
export const SKETCHFAB = 'f2170d4a3ee04e8588c0ad29d4f91767';
export const TARGETS = ['xwing_fuselage', 'xwing_wings', 'xwing_nose'];
// (the original's see-through parts: no shade from them)
const CLEAR = /Glass|GlowTrans/i;
export const CAGE = 0.06; // (the cut sits within 0.2% of the ship's 12.3 of the original: hero-ships.mjs)
export const AO_REACH = 0.15; // (the crevices and the greebles' feet: the scene's shadows draw the rest)
export const SIZES = { ultra: 4096, high: 2048 };
export const NOSE_SIZES = { ultra: 2048, high: 1024 };

let io;
export async function reader() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  io ??= new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  return io;
}

// ---- reading meshes in world space

const apply = (M, v, w = 1) => [0, 1, 2].map((a) => M[a] * v[0] + M[4 + a] * v[1] + M[8 + a] * v[2] + (w ? M[12 + a] : 0));
const unit = (v) => {
  const l = Math.hypot(...v) || 1;
  return v.map((x) => x / l);
};
// the inverse transpose's effect on a normal, for the uniform scales and turns these files have
const turn = (M, n) => unit(apply(M, n, 0));

// every triangle of the primitives `keep` allows: corners, normals (and UVs), in the world
export function triangles(doc, keep, { uv = false } = {}) {
  const pos = [], nrm = [], uvs = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const M = node.getWorldMatrix();
    for (const p of mesh.listPrimitives()) {
      if (!keep(p)) continue;
      const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), T = p.getAttribute('TEXCOORD_0');
      if (uv && !T) continue;
      const idx = p.getIndices()?.getArray() ?? Array.from({ length: P.getCount() }, (_, i) => i);
      const v = [], n = [], t = [];
      for (let k = 0; k < idx.length; k++) {
        const i = idx[k];
        pos.push(...apply(M, P.getElement(i, v)));
        nrm.push(...(N ? turn(M, N.getElement(i, n)) : [0, 0, 0]));
        if (uv) uvs.push(...T.getElement(i, t));
      }
    }
  }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv: new Float32Array(uvs) };
}

// ---- the nose's UVs: projected along the way most of its area faces (it is
// a plate behind the cockpit, 94% of it facing +z), over its own box, square

export function noseUvs(prim, M) {
  const P = prim.getAttribute('POSITION');
  const idx = prim.getIndices().getArray();
  const v = [];
  const world = [];
  for (let k = 0; k < idx.length; k++) world.push(apply(M, P.getElement(idx[k], v)));
  const facing = [0, 0, 0];
  for (let t = 0; t < world.length; t += 3) {
    const e1 = [0, 1, 2].map((a) => world[t + 1][a] - world[t][a]), e2 = [0, 1, 2].map((a) => world[t + 2][a] - world[t][a]);
    const f = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    for (let a = 0; a < 3; a++) facing[a] += Math.abs(f[a]);
  }
  const axis = facing.indexOf(Math.max(...facing));
  const [ua, va] = [0, 1, 2].filter((a) => a !== axis);
  const lo = [0, 1, 2].map((a) => Math.min(...world.map((w) => w[a])));
  const hi = [0, 1, 2].map((a) => Math.max(...world.map((w) => w[a])));
  const span = Math.max(hi[ua] - lo[ua], hi[va] - lo[va]);
  const uv = new Float32Array(2 * idx.length);
  // (v down the image, glTF's way: the top of the part at the top of the map)
  for (let k = 0; k < world.length; k++) {
    uv[2 * k] = (world[k][ua] - lo[ua]) / span;
    uv[2 * k + 1] = (hi[va] - world[k][va]) / span;
  }
  return uv;
}

// the nose given its triangles' own corners, with UVs
function splitNose(doc, prim, M) {
  const uv = noseUvs(prim, M);
  const idx = prim.getIndices().getArray();
  for (const s of prim.listSemantics()) {
    const a = prim.getAttribute(s);
    const size = a.getElementSize();
    const out = new Float32Array(size * idx.length);
    const e = [];
    for (let k = 0; k < idx.length; k++) out.set(a.getElement(idx[k], e), size * k);
    // (quantized attributes come back as floats, normalised: kept as floats)
    prim.setAttribute(s, doc.createAccessor().setType(a.getType()).setArray(out).setBuffer(a.getBuffer()));
  }
  prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(uv).setBuffer(prim.getAttribute('POSITION').getBuffer()));
  prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(idx.length).map((_, i) => i)).setBuffer(prim.getAttribute('POSITION').getBuffer()));
}

// what an earlier run added, taken away (the bake starts from the cut)
export function unbake(doc) {
  for (const m of doc.getRoot().listMaterials()) {
    if (!TARGETS.includes(m.getName())) continue;
    m.setNormalTexture(null).setOcclusionTexture(null).setMetallicRoughnessTexture(null);
  }
  for (const t of doc.getRoot().listTextures()) if (/_baked$/.test(t.getName())) t.dispose();
}

// the triangles that reach furthest across the map first, so the rest write over them: a few
// thousand of the cut's span a tenth of its map or more (the colour map's islands do not), and
// would cover the islands they cross
export function byReach({ pos, nrm, uv }) {
  const n = uv.length / 6;
  const reach = new Float32Array(n);
  for (let t = 0; t < n; t++) {
    const U = uv.subarray(6 * t, 6 * t + 6);
    reach[t] = Math.max(Math.max(U[0], U[2], U[4]) - Math.min(U[0], U[2], U[4]), Math.max(U[1], U[3], U[5]) - Math.min(U[1], U[3], U[5]));
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => reach[b] - reach[a] || a - b);
  const out = { pos: new Float32Array(pos.length), nrm: new Float32Array(nrm.length), uv: new Float32Array(uv.length) };
  order.forEach((t, i) => {
    out.pos.set(pos.subarray(9 * t, 9 * t + 9), 9 * i);
    out.nrm.set(nrm.subarray(9 * t, 9 * t + 9), 9 * i);
    out.uv.set(uv.subarray(6 * t, 6 * t + 6), 6 * i);
  });
  return out;
}

// ---- the trace (in workers): per texel, the original's normal and its occlusion

function traceRows({ size, rows, of, high, bvh, low, rays }) {
  const H = { ...bvh, tris: high.pos };
  const dirs = hemisphere(rays);
  const out = { normal: new Uint8ClampedArray(4 * size * size), ao: new Uint8ClampedArray(size * size), mask: new Uint8Array(size * size), hits: 0, texels: 0 };
  const corner = (arr, t, k, n = 3) => Array.from(arr.subarray(n * (3 * t + k), n * (3 * t + k) + n));
  rasterize(low.uv, size, size, (x, y, t, b0, b1, b2) => {
    if (y % of !== rows) return;
    const P = [0, 1, 2].map((k) => corner(low.pos, t, k));
    const Nv = [0, 1, 2].map((k) => corner(low.nrm, t, k));
    const UV = [0, 1, 2].map((k) => corner(low.uv, t, k, 2));
    const w = [b0, b1, b2];
    const p = [0, 1, 2].map((a) => w[0] * P[0][a] + w[1] * P[1][a] + w[2] * P[2][a]);
    const n = unit([0, 1, 2].map((a) => w[0] * Nv[0][a] + w[1] * Nv[1][a] + w[2] * Nv[2][a]));
    const [T, B] = tangentFrame(P, UV, n);
    let world = n;
    let at = p;
    // from the cage inward, the first face of the original that faces out: one facing in is the back
    // of something overhanging the hull (a greeble's underside, the other wing's), passed through
    let o = p.map((v, a) => v + n[a] * CAGE);
    let gone = 0;
    for (let k = 0; k < 8; k++) {
      const h = nearest(H, o, n.map((v) => -v), 2 * CAGE - gone);
      if (!h) break;
      const c = [1 - h.u - h.v, h.u, h.v];
      const hn = unit([0, 1, 2].map((a) => c[0] * high.nrm[9 * h.tri + a] + c[1] * high.nrm[9 * h.tri + 3 + a] + c[2] * high.nrm[9 * h.tri + 6 + a]));
      gone += h.t;
      if (hn[0] * n[0] + hn[1] * n[1] + hn[2] * n[2] > 0.2) {
        world = hn;
        at = p.map((v, a) => v + n[a] * (CAGE - gone));
        out.hits++;
        break;
      }
      o = o.map((v, a) => v - n[a] * (h.t + 1e-5));
      gone += 1e-5;
    }
    const m = encodeNormal(world, T, B, n);
    const i = y * size + x;
    out.normal.set([Math.round((m[0] * 0.5 + 0.5) * 255), Math.round((m[1] * 0.5 + 0.5) * 255), Math.round((m[2] * 0.5 + 0.5) * 255), 255], 4 * i);
    // occlusion: the ray set turned by a seed of the texel's own
    const [bt, bb, bz] = basisAbout(world);
    const spin = ((Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663)) >>> 0) / 2 ** 32 * 2 * Math.PI;
    const cs = Math.cos(spin), sn = Math.sin(spin);
    const from = at.map((v, a) => v + world[a] * 2e-3);
    let open = 0;
    for (const [dx, dy, dz] of dirs) {
      const rx = dx * cs - dy * sn, ry = dx * sn + dy * cs;
      const d = [0, 1, 2].map((a) => bt[a] * rx + bb[a] * ry + bz[a] * dz);
      if (!occluded(H, from, d, AO_REACH)) open++;
    }
    out.ao[i] = Math.round((open / dirs.length) * 255);
    out.mask[i] = 1;
    out.texels++;
  });
  return out;
}

if (!isMainThread && workerData?.task === 'trace') {
  parentPort.postMessage(traceRows(workerData), []);
}

async function trace(size, high, bvh, low, rays) {
  const of = Math.max(1, Math.min(4, availableParallelism()));
  const parts = await Promise.all(
    Array.from({ length: of }, (_, rows) =>
      new Promise((resolve, reject) => {
        const w = new Worker(fileURLToPath(import.meta.url), { workerData: { task: 'trace', size, rows, of, high, bvh, low, rays } });
        w.once('message', resolve);
        w.once('error', reject);
      }),
    ),
  );
  const normal = new Uint8ClampedArray(4 * size * size), ao = new Uint8ClampedArray(size * size), mask = new Uint8Array(size * size);
  let hits = 0, texels = 0;
  for (const p of parts) {
    for (let i = 0; i < size * size; i++) {
      if (!p.mask[i]) continue;
      mask[i] = 1;
      ao[i] = p.ao[i];
      normal.set(p.normal.subarray(4 * i, 4 * i + 4), 4 * i);
    }
    hits += p.hits;
    texels += p.texels;
  }
  return { normal, ao, mask, hits, texels };
}

// ---- the maps

const shared = (arr) => {
  const s = new arr.constructor(new SharedArrayBuffer(arr.byteLength));
  s.set(arr);
  return s;
};

// how convex the baked normal map is at each texel (its divergence; green up)
function convexity(normal, size) {
  const out = new Float32Array(size * size);
  const at = (x, y, c) => normal[4 * (((y + size) % size) * size + ((x + size) % size)) + c] / 127.5 - 1;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) out[y * size + x] = (at(x + 1, y, 0) - at(x - 1, y, 0) + at(x, y - 1, 1) - at(x, y + 1, 1)) * 2;
  return out;
}

async function rgbaOf(texture, size) {
  const { data } = await sharp(Buffer.from(texture.getImage())).resize(size, size, { kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return new Uint8ClampedArray(data.buffer, data.byteOffset, data.length);
}

// occlusion, roughness, metalness: from the trace and the colour (or the paint, for a part with no map)
function orm(ao, normal, mask, size, colour, paint) {
  const wear = convexity(normal, size);
  // grime: darker than the neighbourhood (an eighth of the map's width around)
  const lum = new Float32Array(size * size);
  if (colour) for (let i = 0; i < size * size; i++) lum[i] = (0.2126 * colour[4 * i] + 0.7152 * colour[4 * i + 1] + 0.0722 * colour[4 * i + 2]) / 255;
  const mean = colour ? boxMean(lum, size, Math.max(2, size >> 7)) : lum;
  const out = new Uint8ClampedArray(4 * size * size);
  for (let i = 0; i < size * size; i++) {
    const [r, g, b] = colour ? [colour[4 * i], colour[4 * i + 1], colour[4 * i + 2]] : paint;
    const grime = colour ? Math.min(1, Math.max(0, (mean[i] - lum[i]) * 5)) : 0;
    const s = surfaceOf(r, g, b, grime, Math.min(1, Math.max(0, wear[i] - 0.1) * 3));
    out[4 * i] = mask[i] ? ao[i] : 255;
    out[4 * i + 1] = Math.round(s.roughness * 255);
    out[4 * i + 2] = Math.round(s.metalness * 255);
    out[4 * i + 3] = 255;
  }
  return out;
}

function boxMean(src, size, r) {
  const a = Float32Array.from(src), b = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    let s = 0;
    for (let k = -r; k <= r; k++) s += a[y * size + Math.min(size - 1, Math.max(0, k))];
    for (let x = 0; x < size; x++) {
      b[y * size + x] = s / (2 * r + 1);
      s += a[y * size + Math.min(size - 1, x + r + 1)] - a[y * size + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < size; x++) {
    let s = 0;
    for (let k = -r; k <= r; k++) s += b[Math.min(size - 1, Math.max(0, k)) * size + x];
    for (let y = 0; y < size; y++) {
      a[y * size + x] = s / (2 * r + 1);
      s += b[Math.min(size - 1, y + r + 1) * size + x] - b[Math.max(0, y - r) * size + x];
    }
  }
  return a;
}

// a map at half its size: normals averaged and made unit again, the rest averaged
export function halve(rgba, size, isNormal) {
  const h = size >> 1;
  const out = new Uint8ClampedArray(4 * h * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < h; x++) {
      const s = [0, 0, 0, 0];
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) for (let c = 0; c < 4; c++) s[c] += rgba[4 * ((2 * y + dy) * size + 2 * x + dx) + c];
      const o = 4 * (y * h + x);
      if (isNormal) {
        const v = unit([0, 1, 2].map((c) => s[c] / 4 / 127.5 - 1));
        for (let c = 0; c < 3; c++) out[o + c] = Math.round((v[c] * 0.5 + 0.5) * 255);
        out[o + 3] = 255;
      } else for (let c = 0; c < 4; c++) out[o + c] = Math.round(s[c] / 4);
    }
  }
  return out;
}

const webp = (rgba, size, opts) => sharp(Buffer.from(rgba.buffer, rgba.byteOffset, rgba.length), { raw: { width: size, height: size, channels: 4 } }).webp(opts).toBuffer();

// ---- the whole bake

// the original as its author uploaded it: the OBJ inside Sketchfab's source archive (the cut was made from
// it; Sketchfab's own glb of the model is a different triangulation, which the cut's corners are not on)
export const OBJ = 'XWingSketchfab/XWing_Woody.obj';
async function source(path) {
  if (path) return path;
  const dir = process.env.XWING_LAYERS_CACHE ?? join(tmpdir(), 'xwing-layers');
  const file = join(dir, 'XWing_Woody.obj');
  if (existsSync(file)) return file;
  mkdirSync(dir, { recursive: true });
  // (the token is the proxy's or the environment's; Sketchfab wants one even for a CC BY download)
  const token = process.env.SKETCHFAB_API_TOKEN ?? 'placeholder';
  const res = await fetch(`https://api.sketchfab.com/v3/models/${SKETCHFAB}/download`, { headers: { Authorization: `Token ${token}` } });
  if (!res.ok) throw new Error(`Sketchfab download: ${res.status}`);
  const { source: archive } = await res.json();
  const outer = unzipSync(new Uint8Array(await (await fetch(archive.url)).arrayBuffer()), { filter: (f) => f.name === 'source/XWingSketchfab.zip' });
  const inner = unzipSync(outer['source/XWingSketchfab.zip'], { filter: (f) => f.name === OBJ });
  writeFileSync(file, inner[OBJ]);
  return file;
}

export async function bake({ sourcePath, size = SIZES.ultra, rays = 16, log = console.log } = {}) {
  const r = await reader();
  const high = parseObj(readFileSync(await source(sourcePath), 'utf8'), { skip: (m) => CLEAR.test(m) });
  log(`the original: ${high.count} triangles`);
  let t = Date.now();
  const tree = buildBvh(high.pos);
  log(`its tree: ${((Date.now() - t) / 1000).toFixed(1)} s`);
  const bvh = { nodes: shared(tree.nodes), bounds: shared(tree.bounds), order: shared(tree.order) };
  const highShared = { pos: shared(high.pos), nrm: shared(high.nrm) };

  const docs = {};
  for (const level of ['ultra', 'high']) {
    const doc = await r.read(LOW);
    unbake(doc);
    docs[level] = doc;
  }
  const report = [];
  for (const name of TARGETS) {
    const isNose = name === 'xwing_nose';
    const S = isNose ? NOSE_SIZES.ultra * (size / SIZES.ultra) : size;
    // the cut's triangles of this material, in the world (the nose's split and given UVs first)
    for (const doc of Object.values(docs)) {
      for (const node of doc.getRoot().listNodes()) {
        for (const p of node.getMesh()?.listPrimitives() ?? []) if (isNose && p.getMaterial()?.getName() === name) splitNose(doc, p, node.getWorldMatrix());
      }
    }
    const low = byReach(triangles(docs.ultra, (p) => p.getMaterial()?.getName() === name, { uv: true }));
    t = Date.now();
    const traced = await trace(S, highShared, bvh, { pos: shared(low.pos), nrm: shared(low.nrm), uv: shared(low.uv) }, rays);
    log(`${name}: ${traced.texels} texels at ${S}, ${((100 * traced.hits) / traced.texels).toFixed(1)}% on the original, ${((Date.now() - t) / 1000).toFixed(0)} s`);
    const mat = docs.ultra.getRoot().listMaterials().find((m) => m.getName() === name);
    const colourTex = mat.getBaseColorTexture();
    const colour = colourTex ? await rgbaOf(colourTex, S) : null;
    let paint = null;
    if (isNose) {
      const fuselage = docs.ultra.getRoot().listMaterials().find((m) => m.getName() === 'xwing_fuselage').getBaseColorTexture();
      const lin = paintColour(await rgbaOf(fuselage, 512));
      paint = lin.map((c) => Math.round((c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055) * 255));
      for (const doc of Object.values(docs)) doc.getRoot().listMaterials().find((m) => m.getName() === name).setBaseColorFactor([...lin, 1]);
    }
    // flat and open where nothing was traced, then spread over the islands' edges
    for (let i = 0; i < S * S; i++) if (!traced.mask[i]) traced.normal.set([128, 128, 255, 255], 4 * i);
    const ormMap = orm(traced.ao, traced.normal, traced.mask, S, colour, paint);
    dilate(traced.normal, traced.mask, S, S, 8);
    dilate(ormMap, traced.mask, S, S, 8);
    const maps = { ultra: { normal: traced.normal, orm: ormMap, size: S }, high: { normal: halve(traced.normal, S, true), orm: halve(ormMap, S, false), size: S >> 1 } };
    for (const [level, doc] of Object.entries(docs)) {
      const m = doc.getRoot().listMaterials().find((x) => x.getName() === name);
      const { normal, orm: o, size: s } = maps[level];
      const nTex = doc.createTexture(`${name}_normal_baked`).setMimeType('image/webp').setImage(new Uint8Array(await webp(normal, s, { lossless: true })));
      const oTex = doc.createTexture(`${name}_orm_baked`).setMimeType('image/webp').setImage(new Uint8Array(await webp(o, s, { quality: 90 })));
      m.setNormalTexture(nTex).setNormalScale(1).setOcclusionTexture(oTex).setOcclusionStrength(1).setMetallicRoughnessTexture(oTex).setMetallicFactor(1).setRoughnessFactor(1);
      for (const info of [m.getNormalTextureInfo(), m.getOcclusionTextureInfo(), m.getMetallicRoughnessTextureInfo()]) info.setTexCoord(0);
    }
    report.push({ name, size: S, texels: traced.texels, onOriginal: +(traced.hits / traced.texels).toFixed(3) });
  }
  const before = triangles(await r.read(LOW), () => true);
  await r.write(ULTRA, docs.ultra);
  await r.write(LOW, docs.high);
  for (const file of [ULTRA, LOW]) if (!sameTriangles(before, triangles(await r.read(file), () => true))) throw new Error(`${file}: not the cut's triangles`);
  return report;
}

// the written file's triangles are the cut's, corner for corner (the nose's split, not moved)
export function sameTriangles(x, y) {
  if (x.pos.length !== y.pos.length) return false;
  for (let i = 0; i < x.pos.length; i++) if (Math.abs(x.pos[i] - y.pos[i]) > 1e-4) return false;
  return true;
}

if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (k) => {
    const i = process.argv.indexOf(`--${k}`);
    return i > 0 ? process.argv[i + 1] : undefined;
  };
  const report = await bake({ sourcePath: arg('source'), size: Number(arg('size') ?? SIZES.ultra), rays: Number(arg('rays') ?? 16) });
  console.log(JSON.stringify(report));
}

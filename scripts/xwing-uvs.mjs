// The hero X-wing's surfaces that have maps but no texture coordinates, given them (docs/assets/hero-ships.md).
//
// Three of its surfaces came from the OBJ with none:
//   - the fuselage's pieces on the foils' mesh (S_045FoilStarboardTop's xwing_fuselage): each engine's intake, its
//     duct, the spinner and stator vanes in its mouth and the 36 blades behind them, 20,608 faces on the full cut and
//     12,422 on the light. They are drawn with the fuselage's colour, normal and occlusion-metal-rough maps, every
//     corner at (0, 0): the atlas's black border, its occlusion none, so each intake was a black hole
//     (scripts/skin-audit.mjs's `unbound`).
//   - the nose (the power coupling behind the cockpit and the cap on the nose's tip) and the canopy's frame: flat
//     paint, no maps at all.
// Each is unwrapped by Blender (scripts/blender/xwing_uv_mend.py: Smart UV Project, then its islands packed, none
// over another) onto a patch of the fuselage's own atlas (PATCH), flat in the normal map, with no marking on it. An
// intake's is plain dark interior paint, so the duct is dim by its colour: its occlusion is open in both cuts, whose
// occlusion maps are each baked from their own geometry (a patch that leaned on one bake's shade read otherwise in
// the other's), and open plating would have lit the duct like the hull outside. Each engine is unwrapped on its own
// and the four share their patch, as the mirrored wings share their texels. The nose and the frame take the
// fuselage's maps on worn, open plating: their paint is kept by their colour factors (the paint over the patch's mean
// colour, its hue kept where a factor would pass 1), their roughness by theirs, metal at most METAL.
//
// Nothing else changes: every other primitive, map and node is as it was, and a vertex is split only where an
// island's edge runs through it. The light cut's glass takes the full cut's clearcoat and index of refraction
// (#3503), and keeps scripts/lighter-cuts.mjs's stamp (glTF-Transform drops a file's generator on reading it). A
// second run finds nothing to do. Run it before scripts/xwing-bells.mjs and scripts/xwing-parts.mjs.
//
//   node scripts/xwing-uvs.mjs [hi,lo] [--dry]        BLENDER=<blender> names Blender (5.2)

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRMaterialsClearcoat, KHRMaterialsIOR } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { piecesOf } from '../src/lib/flight/foilSplit.js';
import { GENERATOR } from './lib/lighter-cuts.mjs';

// The patches, [u0, v0, u1, v1] on the fuselage's atlas (glTF's frame, v down), each a square of texels, chosen by
// measuring the atlas (both cuts' maps, 1st to 99th percentile): clear of every marking, seam and baked slope.
//   engine: plain dark grey paint, linear 0.139 … 0.146; occlusion 0.93 … 1 in the full cut's bake, 0.98 … 1 in the
//     light cut's; roughness 0.61, metal 0; the normal map within 0.03 of flat.
//   paint: light, worn blue-white plating (mean linear 0.44, 0.51, 0.50, just over the frame's paint); occlusion 0.92
//     … 1 in the full cut's bake, 0.90 … 1 in the light cut's; the normal map within 0.008 of flat.
export const PATCH = { engine: [0.137, 0.32, 0.187, 0.37], paint: [0.516, 0.789, 0.58, 0.853] };
// The painted surfaces given the fuselage's maps, and the paint each keeps (linear colour, roughness): the file's own.
export const PAINT = {
  xwing_nose: { colour: [0.6121, 0.6121, 0.6121], roughness: 0.5 },
  xwing_canopy_frame: { colour: [0.3993, 0.4368, 0.4647], roughness: 0.45 },
};
export const METAL = 0.12;
// The surface the engines' rings are drawn with, and where its uncoordinated faces are.
export const RING = { node: 'S_045FoilStarboardTop', material: 'xwing_fuselage' };
// Smart UV Project's angle between islands (Blender's own default), and the margin round each island.
export const UNWRAP = { angle: 66, margin: 0.002 };
export const GLASS = 'xwing_glass';

const ROOT = join(import.meta.dirname, '..');
const HERO = join(ROOT, 'public/models/galaxy/hero');
const FILES = { hi: 'xwing.glb', lo: 'xwing.lo.glb' };
const BLENDER = process.env.BLENDER ?? (process.platform === 'win32' ? 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe' : 'blender');

// ---- the pure parts ----

// A primitive's corners welded by place (its positions as stored): { weld: vertex → welded, count }.
export function weld(positions, size = 3) {
  const seen = new Map();
  const weldOf = new Int32Array(positions.length / size);
  for (let v = 0; v < weldOf.length; v++) {
    const key = Array.from(positions.subarray(v * size, v * size + size)).join(',');
    let w = seen.get(key);
    if (w === undefined) seen.set(key, (w = seen.size));
    weldOf[v] = w;
  }
  return { weld: weldOf, count: seen.size };
}

// Which engine a piece of the rings is (by its middle's side on x and y), named as the wings are
// (scripts/xwing-parts.mjs's WINGS: +x is port, +y upper).
export const engineOf = (x, y) => `${y > 0 ? 'upper' : 'lower'}-${x > 0 ? 'port' : 'starboard'}`;

// The paint kept over a patch: colour factors (target ÷ the patch's mean, scaled down together where one would
// pass 1, so the hue stays) and the roughness factor.
export function factorsFor({ colour, roughness }, mean, meanRough) {
  const s = Math.min(1, ...colour.map((c, k) => mean[k] / c));
  const round = (x) => Math.round(x * 1e4) / 1e4;
  return { colour: colour.map((c, k) => round(Math.min(1, (s * c) / mean[k]))), roughness: round(Math.min(1, roughness / meanRough)) };
}

// A primitive's corners given texture coordinates (uv: 2 a corner, 0 … 1): its vertices, in the order they are
// first used, one for each place-and-coordinate pair (split only where an island's edge runs through a vertex),
// each of its own values copied as they were. Returns { order (source vertex of each), index, uvs (uint16 pairs) }.
export function splitByUv(index, uv) {
  const at = new Map();
  const order = [];
  const uvs = [];
  const out = new Uint32Array(index.length);
  for (let c = 0; c < index.length; c++) {
    const qu = Math.round(Math.min(1, Math.max(0, uv[c * 2])) * 65535);
    const qv = Math.round(Math.min(1, Math.max(0, uv[c * 2 + 1])) * 65535);
    const key = index[c] * 4294967296 + qu * 65536 + qv;
    let j = at.get(key);
    if (j === undefined) (at.set(key, (j = order.length)), order.push(index[c]), uvs.push(qu, qv));
    out[c] = j;
  }
  return { order, index: out, uvs: new Uint16Array(uvs) };
}

// The mean of a patch of an RGB(A) picture (8 bits a channel): each channel's mean in [0, 1], sRGB decoded to
// linear where asked.
export function patchMean({ data, width, height, channels }, [u0, v0, u1, v1], { linear = false } = {}) {
  const dec = (c) => (linear ? (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) : c);
  const sum = [0, 0, 0];
  let n = 0;
  for (let y = Math.floor(v0 * height); y < Math.ceil(v1 * height); y++)
    for (let x = Math.floor(u0 * width); x < Math.ceil(u1 * width); x++, n++) for (let k = 0; k < 3; k++) sum[k] += dec(data[(y * width + x) * channels + k] / 255);
  return sum.map((s) => s / n);
}

// ---- the files ----

async function io() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
}

const textured = (m) => !!(m && (m.getBaseColorTexture() || m.getNormalTexture() || m.getMetallicRoughnessTexture() || m.getOcclusionTexture() || m.getEmissiveTexture()));

// The primitives with no texture coordinates that need them: a textured material's, or a painted surface's (PAINT).
export function targets(doc) {
  const out = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    for (const prim of mesh.listPrimitives()) {
      const material = prim.getMaterial()?.getName() ?? '';
      if (prim.getAttribute('TEXCOORD_0') || !(textured(prim.getMaterial()) || PAINT[material])) continue;
      out.push({ node, prim, material });
    }
  }
  return out;
}

// A target's faces in groups for Blender, each with its patch: the rings by engine, a painted surface whole.
function groupsOf({ node, prim, material }) {
  const W = node.getWorldMatrix();
  if (Math.abs(W[1]) + Math.abs(W[2]) + Math.abs(W[4]) + Math.abs(W[6]) + Math.abs(W[8]) + Math.abs(W[9]) > 1e-9) throw new Error(`${node.getName()} is turned; expected only scale and offset`);
  const P = prim.getAttribute('POSITION');
  const index = prim.getIndices().getArray();
  const world = new Float32Array(P.getCount() * 3);
  const v = [0, 0, 0];
  for (let i = 0; i < P.getCount(); i++) {
    P.getElement(i, v);
    world.set([W[0] * v[0] + W[12], W[5] * v[1] + W[13], W[10] * v[2] + W[14]], i * 3);
  }
  const name = `${node.getName()}|${material}`;
  const faces = index.length / 3;
  let byGroup;
  if (PAINT[material]) byGroup = new Map([[name, { rect: PATCH.paint, faces: Array.from({ length: faces }, (_, f) => f) }]]);
  else if (node.getName().split('--').pop() === RING.node && material === RING.material) {
    const { piece, count } = piecesOf(world, index);
    const box = Array.from({ length: count }, () => [Infinity, Infinity, -Infinity, -Infinity]);
    for (let f = 0; f < faces; f++)
      for (let c = 0; c < 3; c++) {
        const b = box[piece[f]];
        const i = index[f * 3 + c] * 3;
        b[0] = Math.min(b[0], world[i]);
        b[1] = Math.min(b[1], world[i + 1]);
        b[2] = Math.max(b[2], world[i]);
        b[3] = Math.max(b[3], world[i + 1]);
      }
    byGroup = new Map();
    for (let f = 0; f < faces; f++) {
      const b = box[piece[f]];
      const g = `${name}|${engineOf((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)}`;
      if (!byGroup.has(g)) byGroup.set(g, { rect: PATCH.engine, faces: [] });
      byGroup.get(g).faces.push(f);
    }
  } else throw new Error(`${name}: a surface with maps and no texture coordinates this script was not written for`);
  const { weld: w } = weld(P.getArray());
  return [...byGroup].map(([g, { rect, faces: fs }]) => {
    // welded by place, its faces whose corners are three places (the rest have no area, and take a corner's coordinate)
    const local = new Map();
    const pos = [];
    const tris = [];
    const kept = [];
    for (const f of fs) {
      const c = [0, 1, 2].map((k) => w[index[f * 3 + k]]);
      if (c[0] === c[1] || c[1] === c[2] || c[0] === c[2]) continue;
      for (let k = 0; k < 3; k++) {
        if (!local.has(c[k])) {
          local.set(c[k], local.size);
          const i = index[f * 3 + k] * 3;
          pos.push(world[i], world[i + 1], world[i + 2]);
        }
        tris.push(local.get(c[k]));
      }
      kept.push(f);
    }
    return { name: g, rect, faces: fs, kept, pos: new Float32Array(pos), tris: new Uint32Array(tris) };
  });
}

// Blender's unwrap of every group: a Float32Array of u, v a corner of its kept faces, per group.
function unwrap(groups) {
  if (!existsSync(BLENDER) && BLENDER.includes('/')) throw new Error(`no Blender at ${BLENDER}: name it with BLENDER=`);
  const dir = mkdtempSync(join(tmpdir(), 'xwing-uvs-'));
  try {
    const chunks = [];
    let at = 0;
    const job = { blob: join(dir, 'job.bin'), angle: UNWRAP.angle, margin: UNWRAP.margin, groups: [] };
    for (const g of groups) {
      const pos = Buffer.from(g.pos.buffer, g.pos.byteOffset, g.pos.byteLength);
      const idx = Buffer.from(g.tris.buffer, g.tris.byteOffset, g.tris.byteLength);
      job.groups.push({ name: g.name, rect: g.rect, verts: g.pos.length / 3, tris: g.tris.length / 3, pos: at, idx: at + pos.length });
      chunks.push(pos, idx);
      at += pos.length + idx.length;
    }
    writeFileSync(job.blob, Buffer.concat(chunks));
    writeFileSync(join(dir, 'job.json'), JSON.stringify(job));
    const out = join(dir, 'out.bin');
    const r = spawnSync(BLENDER, ['-b', '--factory-startup', '-P', join(ROOT, 'scripts/blender/xwing_uv_mend.py'), '--', join(dir, 'job.json'), out], { encoding: 'utf8', maxBuffer: 64 << 20 });
    if (r.status !== 0 || !existsSync(out)) throw new Error(`Blender failed (${r.status}):\n${r.stdout}\n${r.stderr}`);
    const all = new Float32Array(new Uint8Array(readFileSync(out)).buffer);
    const report = JSON.parse(readFileSync(`${out}.json`, 'utf8'));
    let k = 0;
    const uvs = groups.map((g) => all.slice(k, (k += g.tris.length * 2)));
    if (k !== all.length) throw new Error(`Blender gave ${all.length / 2} corners for ${k / 2}`);
    return { uvs, report };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// A primitive's vertex streams and faces made again with its corners' coordinates (uv: 2 a corner, in face order).
function giveUvs(doc, prim, uv) {
  const { order, index, uvs } = splitByUv(prim.getIndices().getArray(), uv);
  for (const s of prim.listSemantics()) {
    const a = prim.getAttribute(s);
    const size = a.getElementSize();
    const src = a.getArray();
    const arr = new (src.constructor)(order.length * size);
    order.forEach((v, j) => arr.set(src.subarray(v * size, v * size + size), j * size));
    // (a stream another primitive shares is left to it)
    if (a.listParents().filter((p) => p.propertyType === 'Primitive').length > 1) prim.setAttribute(s, doc.createAccessor().setType(a.getType()).setNormalized(a.getNormalized()).setArray(arr).setBuffer(a.getBuffer()));
    else a.setArray(arr);
  }
  const I = prim.getIndices();
  const ix = order.length > 65535 || I.getArray() instanceof Uint32Array ? index : new Uint16Array(index);
  if (I.listParents().filter((p) => p.propertyType === 'Primitive').length > 1) prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(ix).setBuffer(I.getBuffer()));
  else I.setArray(ix);
  prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setNormalized(true).setArray(uvs).setBuffer(prim.getAttribute('POSITION').getBuffer()));
  return order.length;
}

async function pixels(texture) {
  const { data, info } = await sharp(Buffer.from(texture.getImage())).raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, channels: info.channels };
}

// A painted surface given the fuselage's maps, its paint kept.
async function paint(doc, material) {
  const fus = doc.getRoot().listMaterials().find((m) => m.getName() === RING.material);
  const m = doc.getRoot().listMaterials().find((x) => x.getName() === material);
  const mean = patchMean(await pixels(fus.getBaseColorTexture()), PATCH.paint, { linear: true });
  const meanRough = patchMean(await pixels(fus.getMetallicRoughnessTexture()), PATCH.paint)[1];
  const f = factorsFor(PAINT[material], mean, meanRough);
  m.setBaseColorTexture(fus.getBaseColorTexture()).setMetallicRoughnessTexture(fus.getMetallicRoughnessTexture()).setOcclusionTexture(fus.getOcclusionTexture());
  m.getBaseColorTextureInfo().copy(fus.getBaseColorTextureInfo());
  m.getMetallicRoughnessTextureInfo().copy(fus.getMetallicRoughnessTextureInfo());
  m.getOcclusionTextureInfo().copy(fus.getOcclusionTextureInfo());
  m.setOcclusionStrength(fus.getOcclusionStrength());
  if (fus.getNormalTexture()) {
    m.setNormalTexture(fus.getNormalTexture()).setNormalScale(fus.getNormalScale());
    m.getNormalTextureInfo().copy(fus.getNormalTextureInfo());
  }
  m.setBaseColorFactor([...f.colour, 1]).setRoughnessFactor(f.roughness).setMetallicFactor(METAL);
  return { mean: mean.map((x) => +x.toFixed(4)), meanRough: +meanRough.toFixed(4), ...f, metal: METAL };
}

// The light cut's glass as the full cut's: its clearcoat and index of refraction.
function glassAsFull(lo, hi) {
  const from = hi.getRoot().listMaterials().find((m) => m.getName() === GLASS);
  const to = lo.getRoot().listMaterials().find((m) => m.getName() === GLASS);
  if (!from || !to) return null;
  const said = {};
  const cc = from.getExtension('KHR_materials_clearcoat');
  if (cc && !to.getExtension('KHR_materials_clearcoat')) {
    const ext = lo.createExtension(KHRMaterialsClearcoat);
    to.setExtension('KHR_materials_clearcoat', ext.createClearcoat().setClearcoatFactor(cc.getClearcoatFactor()).setClearcoatRoughnessFactor(cc.getClearcoatRoughnessFactor()));
    said.clearcoat = [cc.getClearcoatFactor(), cc.getClearcoatRoughnessFactor()];
  }
  const ior = from.getExtension('KHR_materials_ior');
  if (ior && !to.getExtension('KHR_materials_ior')) {
    to.setExtension('KHR_materials_ior', lo.createExtension(KHRMaterialsIOR).createIOR().setIOR(ior.getIOR()));
    said.ior = ior.getIOR();
  }
  return Object.keys(said).length ? said : null;
}

export async function mend(which = ['hi', 'lo'], { write = true } = {}) {
  const nio = await io();
  const out = {};
  const hi = await nio.read(join(HERO, FILES.hi));
  for (const w of which) {
    const file = join(HERO, FILES[w]);
    const doc = w === 'hi' ? hi : await nio.read(file);
    const found = targets(doc);
    const groups = found.flatMap((t) => groupsOf(t).map((g) => ({ ...g, t })));
    const r = { faces: 0, vertices: {}, groups: [], paint: {}, glass: null };
    if (groups.length) {
      const { uvs, report } = unwrap(groups);
      r.groups = report;
      // each target's corners from its groups' (a face Blender was not given takes a corner of a face it was)
      for (const t of found) {
        const index = t.prim.getIndices().getArray();
        const uv = new Float32Array(index.length * 2).fill(NaN);
        const byVertex = new Map();
        groups.forEach((g, gi) => {
          if (g.t !== t) return;
          g.kept.forEach((f, k) => {
            for (let c = 0; c < 3; c++) {
              uv[(f * 3 + c) * 2] = uvs[gi][(k * 3 + c) * 2];
              uv[(f * 3 + c) * 2 + 1] = uvs[gi][(k * 3 + c) * 2 + 1];
              byVertex.set(index[f * 3 + c], [uvs[gi][(k * 3 + c) * 2], uvs[gi][(k * 3 + c) * 2 + 1]]);
            }
          });
        });
        for (let c = 0; c < index.length; c++)
          if (Number.isNaN(uv[c * 2])) {
            const rect = groups.find((g) => g.t === t).rect;
            const [u, v] = byVertex.get(index[c]) ?? [(rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2];
            uv[c * 2] = u;
            uv[c * 2 + 1] = v;
          }
        const before = t.prim.getAttribute('POSITION').getCount();
        const after = giveUvs(doc, t.prim, uv);
        r.faces += index.length / 3;
        r.vertices[`${t.node.getName()}|${t.material}`] = [before, after];
        if (PAINT[t.material]) r.paint[t.material] = await paint(doc, t.material);
      }
    }
    if (w === 'lo') {
      r.glass = glassAsFull(doc, hi);
      doc.getRoot().getAsset().generator = GENERATOR;
    }
    const was = statSync(file).size;
    if (write && (groups.length || r.glass)) await nio.write(file, doc);
    out[w] = { ...r, bytes: [was, statSync(file).size] };
  }
  return out;
}

if (process.argv[1] === import.meta.filename) {
  const which = (process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'hi,lo').split(',');
  console.log(JSON.stringify(await mend(which, { write: !process.argv.includes('--dry') }), null, 1));
}

// The lower levels of an Imperial hull, made from its master so Low and Mid
// draw the same ship (public/models/imperial/README.md):
//
//   <name>.lo.glb   the master's own parts and materials, each mesh simplified
//                   to a share of its triangles, every map at 1,024 px or less.
//                   The shared loader fetches it in place of the master on Low
//                   and Mid (src/lib/three/lighterCuts.js). It carries
//                   scripts/lighter-cuts.mjs's generator stamp, so that script
//                   lists it and leaves it alone (do not run it with --force
//                   over this folder: it would write the master's mesh back).
//   <name>.far.glb  one mesh, no maps: every part put where its node puts it,
//                   its base colour and emissive sampled into vertex colours,
//                   welded and simplified. Drawn far off at every level.
//
//   node scripts/imperial-cuts.mjs tie-fighter [--lo 0.22] [--far 12000]
//
// The far mesh's simplifier prunes small loose pieces to get near its target:
// at 12,000 the fighter keeps its pylons and frames and loses the window's
// glass and the rear hatch, which do not show past forty-five ship lengths;
// at 6,000 it loses the pylons' ends too.
//
// The top node keeps its name ("Imperial fighter"): lightImperial looks for it.

import { statSync } from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { compactPrimitive, dedup, prune, quantize, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { parseArgs } from './lib/args.mjs';
import { GENERATOR, LO_MAX } from './lib/lighter-cuts.mjs';

const DIR = 'public/models/imperial';
const SAMPLE = 256; // a far ship's colour is a patch's average, not one texel
const args = parseArgs(process.argv.slice(2));
const [name] = args._;
if (!name) throw new Error('node scripts/imperial-cuts.mjs <name>, a master under public/models/imperial/');

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const triangles = (doc) => doc.getRoot().listNodes().reduce((n, node) => n + (node.getMesh()?.listPrimitives().reduce((m, p) => m + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0) ?? 0), 0);

// A primitive's triangles cut to a share of them, its vertices left where
// they are: the careful simplifier first, then with its small loose pieces
// pruned (a hull of many separate plates is all border, which the careful one
// will not cross), and only then the sloppy one. Tiny primitives are left.
function reduce(prim, share) {
  const indices = prim.getIndices();
  const count = indices?.getCount() ?? 0;
  const want = Math.floor((count * share) / 3) * 3;
  if (!indices || count < 300 || want >= count) return;
  const idx = Uint32Array.from(indices.getArray());
  const pos = Float32Array.from(prim.getAttribute('POSITION').getArray());
  const colour = prim.getAttribute('COLOR_0');
  const col = colour ? Float32Array.from(colour.getArray()) : null;
  const careful = (error, flags) => (col ? MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, col, 3, [0.5, 0.5, 0.5], null, want, error, flags) : MeshoptSimplifier.simplify(idx, pos, 3, want, error, flags))[0];
  // the first rung that comes within half again of the target, without
  // pruning away more than the target asks for
  let out = careful(0.01);
  for (const error of [0.03, 0.06, 0.1, 0.12, 0.15]) {
    if (out.length <= want * 1.5) break;
    const next = careful(error, ['Prune']);
    if (process.env.LADDER) console.log('  rung', error, next.length / 3, 'of', count / 3, 'want', want / 3);
    if (next.length < want * 0.6) break;
    out = next;
  }
  if (out.length > want * 2.5) out = MeshoptSimplifier.simplifySloppy(idx, pos, 3, null, want, 0.05)[0];
  indices.setArray(out);
  compactPrimitive(prim); // (only the vertices still used)
}

// ── the paint ──
// A found or generated hull's paint lifted to the fleet's pale blue-grey, in
// its own colour maps: under a flight scene's one key light a mid-grey hull
// reads as dark iron. Linear values under 0.05 stay as they are (the solar
// sheets, the window frames' shadow); from 0.2 up they are multiplied by
// 1 + gain, with a smooth step between, and clipped at 1. Run once on a new
// master (--lift <gain>): it rewrites the master, so a second run lifts again.
async function lift(gain) {
  const file = `${DIR}/${name}.glb`;
  const doc = await io.read(file);
  const done = new Set();
  for (const mat of doc.getRoot().listMaterials()) {
    const tex = mat.getBaseColorTexture();
    if (!tex?.getImage() || done.has(tex)) continue;
    done.add(tex);
    const { data, info } = await sharp(tex.getImage()).raw().toBuffer({ resolveWithObject: true });
    const lut = new Uint8Array(256);
    for (let v = 0; v < 256; v++) {
      const l = linear(v / 255);
      const t = Math.min(1, Math.max(0, (l - 0.05) / 0.15));
      const out = Math.min(1, l * (1 + gain * t * t * (3 - 2 * t)));
      lut[v] = Math.round(255 * (out <= 0.0031308 ? out * 12.92 : 1.055 * out ** (1 / 2.4) - 0.055));
    }
    for (let i = 0; i < data.length; i += info.channels) for (let k = 0; k < Math.min(3, info.channels); k++) data[i + k] = lut[data[i + k]];
    tex.setImage(new Uint8Array(await sharp(data, { raw: info }).webp({ quality: 92, alphaQuality: 100, effort: 5 }).toBuffer())).setMimeType('image/webp');
  }
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(file, doc);
  console.log(`${file}: paint lifted by ${gain} in ${done.size} colour maps, ${statSync(file).size} bytes`);
}

// ── the lighter cut ──
async function lighter() {
  const doc = await io.read(`${DIR}/${name}.glb`);
  const from = triangles(doc);
  await doc.transform(weld());
  // (the Advanced's wing sheets smear below about four tenths of its 82,792 triangles)
  const share = Number(args.lo ?? { 'tie-advanced': 0.45 }[name] ?? 0.22);
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) reduce(prim, share);
  await doc.transform(dedup(), prune());
  for (const t of doc.getRoot().listTextures()) {
    const img = t.getImage();
    if (!img) continue;
    const meta = await sharp(img).metadata();
    if (Math.max(meta.width, meta.height) <= LO_MAX) continue;
    t.setImage(new Uint8Array(await sharp(img).resize({ width: LO_MAX, height: LO_MAX, fit: 'inside', kernel: 'lanczos3' }).webp({ quality: 90, alphaQuality: 100, effort: 6 }).toBuffer())).setMimeType('image/webp');
  }
  doc.getRoot().getAsset().generator = GENERATOR;
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const file = `${DIR}/${name}.lo.glb`;
  await io.write(file, doc);
  console.log(`${file}: ${from} → ${triangles(doc)} triangles, ${statSync(file).size} bytes`);
}

// ── the far mesh ──
async function pixels(tex) {
  if (!tex?.getImage()) return null;
  const { data, info } = await sharp(tex.getImage()).resize(SAMPLE, SAMPLE, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, n: info.width };
}
const texel = (img, u, v, k) => {
  const x = Math.min(img.n - 1, Math.max(0, Math.floor((u - Math.floor(u)) * img.n)));
  const y = Math.min(img.n - 1, Math.max(0, Math.floor((v - Math.floor(v)) * img.n)));
  return linear(img.data[(y * img.n + x) * 3 + k] / 255);
};

function coreBall(radius, rings = 10, around = 16) {
  const pos = [];
  const nor = [];
  const col = [];
  const idx = [];
  for (let i = 0; i <= rings; i++) {
    for (let j = 0; j <= around; j++) {
      const a = (i / rings) * Math.PI;
      const b = (j / around) * Math.PI * 2;
      const n = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)];
      nor.push(...n);
      pos.push(n[0] * radius, n[1] * radius, n[2] * radius);
      col.push(0.012, 0.014, 0.018);
      if (i < rings && j < around) {
        const k = i * (around + 1) + j;
        idx.push(k, k + 1, k + around + 1, k + 1, k + around + 2, k + around + 1);
      }
    }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col), idx: new Uint32Array(idx) };
}

async function far() {
  const src = await io.read(`${DIR}/${name}.glb`);
  const scene = src.getRoot().getDefaultScene() ?? src.getRoot().listScenes()[0];
  const top = scene.listChildren()[0].getName();
  const pos = [];
  const nor = [];
  const col = [];
  const idx = [];
  const weight = [];
  const seen = new Map();
  const nodes = [];
  scene.traverse((n) => nodes.push(n));
  for (const node of nodes) {
    const m = node.getWorldMatrix();
    for (const prim of node.getMesh()?.listPrimitives() ?? []) {
      const mat = prim.getMaterial();
      // (glass is see-through close up and a dark cap far off)
      const base = mat?.getBaseColorFactor() ?? [1, 1, 1, 1];
      const emit = mat?.getEmissiveFactor() ?? [0, 0, 0];
      if (!seen.has(mat)) seen.set(mat, [await pixels(mat?.getBaseColorTexture()), await pixels(mat?.getEmissiveTexture())]);
      const [map, glow] = seen.get(mat);
      const P = prim.getAttribute('POSITION');
      const N = prim.getAttribute('NORMAL');
      const U = prim.getAttribute('TEXCOORD_0');
      const start = pos.length / 3;
      const p = [0, 0, 0];
      const n = [0, 0, 1];

      for (let i = 0; i < P.getCount(); i++) {
        P.getElement(i, p);
        pos.push(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]);
        if (N) N.getElement(i, n);
        const w = [m[0] * n[0] + m[4] * n[1] + m[8] * n[2], m[1] * n[0] + m[5] * n[1] + m[9] * n[2], m[2] * n[0] + m[6] * n[1] + m[10] * n[2]];
        const l = Math.hypot(...w) || 1;
        nor.push(w[0] / l, w[1] / l, w[2] / l);
        col.push(0, 0, 0);
      }
      // A vertex takes the colour of the faces round it, each sampled inside
      // itself and weighed by its area: a wing's dark sheet has its vertices
      // on its pale frame, so a vertex's own texel would paint the sheet pale.
      const I = prim.getIndices();
      const count = I ? I.getCount() : P.getCount();
      const at = (i) => (I ? I.getScalar(i) : i);
      const q = [[0, 0], [0, 0], [0, 0]];
      for (let f = 0; f < count; f += 3) {
        const v = [at(f), at(f + 1), at(f + 2)];
        idx.push(start + v[0], start + v[1], start + v[2]);
        const [a, b, c] = v.map((j) => (start + j) * 3);
        const e1 = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]];
        const e2 = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]];
        const area = Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]) + 1e-12;
        if (U) v.forEach((j, n) => U.getElement(j, q[n]));
        // (the centre, and a point toward each corner)
        const spots = U ? [[1 / 3, 1 / 3, 1 / 3], [0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6]].map(([x, y, z]) => [q[0][0] * x + q[1][0] * y + q[2][0] * z, q[0][1] * x + q[1][1] * y + q[2][1] * z]) : [[0, 0]];
        for (let k = 0; k < 3; k++) {
          let sum = 0;
          for (const [su, sv] of spots) sum += base[k] * (map && U ? texel(map, su, sv, k) : 1) + emit[k] * (glow && U ? texel(glow, su, sv, k) : glow ? 0 : 1);
          for (const j of [a, b, c]) col[j + k] += (sum / spots.length) * area;
        }
        for (const j of [a, b, c]) weight[j / 3] = (weight[j / 3] ?? 0) + area;
      }
    }
  }
  for (let i = 0; i < col.length; i++) col[i] = Math.min(1, col[i] / (weight[Math.floor(i / 3)] || 1));
  // The simplifier prunes the window's glass and the rear hatch off the ball.
  // A dark ball inside it (--core <radius in metres>) shows through the two
  // openings as the dark window and hatch they were.
  const core = args.core ? coreBall(Number(args.core)) : null;
  const doc = new Document();
  const buffer = doc.createBuffer();
  const acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const material = doc.createMaterial('hull').setRoughnessFactor(0.55).setMetallicFactor(0.2);
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', acc('VEC3', new Float32Array(pos)))
    .setAttribute('NORMAL', acc('VEC3', new Float32Array(nor)))
    .setAttribute('COLOR_0', acc('VEC3', new Float32Array(col)))
    .setIndices(acc('SCALAR', new Uint32Array(idx)))
    .setMaterial(material);
  doc.createScene('Orbit').addChild(doc.createNode(top).setMesh(doc.createMesh(top).addPrimitive(prim)));
  const from = idx.length / 3;
  const want = Number(args.far ?? 12000);
  await doc.transform(weld());
  reduce(prim, want / from);
  // (in the one primitive: a far ship is one draw)
  if (core) {
    const n = prim.getAttribute('POSITION').getCount();
    const join = (semantic, more) => prim.setAttribute(semantic, acc('VEC3', Float32Array.from([...prim.getAttribute(semantic).getArray(), ...more])));
    join('POSITION', core.pos);
    join('NORMAL', core.nor);
    join('COLOR_0', core.col);
    prim.setIndices(acc('SCALAR', Uint32Array.from([...prim.getIndices().getArray(), ...Array.from(core.idx, (k) => k + n)])));
  }
  await doc.transform(prune(), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8 }));
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const file = `${DIR}/${name}.far.glb`;
  await io.write(file, doc);
  console.log(`${file}: ${from} → ${triangles(doc)} triangles, ${statSync(file).size} bytes, node “${top}”`);
}

if (args.lift) await lift(Number(args.lift));
await lighter();
await far();

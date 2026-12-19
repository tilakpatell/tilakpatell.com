// The X-wing cut into its parts, so its wings can move and its pieces can break
// (the ships lane's order on #3001, 7800807672). Both cuts, hero/xwing.glb and
// hero/xwing.lo.glb, regrouped: one named node a part, each named by its id in
// src/lib/combat/shipParts.js (four foil-…, four engine-…, four gun-…, the
// cockpit, the droid, the body), and each wing's engine and gun its children.
//
// Nothing is moved or remade. Every part keeps the file's own origin and frame
// (a part's node has no transform of its own; the hinge is set at run time,
// HINGE in src/lib/flight/foils.js). Under a part, each of the file's own
// meshes it takes faces from is a child node with that mesh's own transform,
// whose primitives keep the file's own vertex streams (positions, normals,
// texture coordinates, shared, not copied) and take only their share of its
// faces. So the triangles, texture coordinates and maps are as they were.
//
// Faces go a whole piece at a time (src/lib/flight/foilSplit.js: faces that share
// a corner's place are one piece), so no solid part is cut in two. A wing's
// pieces are its by foilSplit's rule; among them, its gun is the pieces out past
// the wing's tip, its engine the pieces round its engine's axis; the rest are
// the wing. Each wing's inner half, inside the hull, is a node of its own under
// the wing (`foil-…-inner`): it turns with the wing only where the hinge is
// inboard of the root, which the game decides.
//
//   node scripts/xwing-parts.mjs [hi,lo] [--dry]

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { INNER, piecesOf, splitByFoil } from '../src/lib/flight/foilSplit.js';
import { GENERATOR } from './lib/lighter-cuts.mjs';

// In foilSplit's order (its FOILS'): upper port, lower port, upper starboard, lower starboard.
export const WINGS = ['upper-port', 'lower-port', 'upper-starboard', 'lower-starboard'];
// Each engine's axis, along z (the nozzles, 7801449606), in the same order.
export const AXES = [
  [1.495, 0.7665],
  [1.495, -0.7665],
  [-1.495, 0.7665],
  [-1.495, -0.7665],
];
// A wing's piece is its engine's when its box lies within ENGINE_R of the axis on
// both x and y (the can is 0.28 round; the pylon under it reaches 0.75 from it),
// and its gun's when its middle is out past GUN_X (the wing's plate ends at 4.75;
// the barrel and its housing are 4.95 … 5.43) and it is no wider than GUN_W.
export const ENGINE_R = 0.5;
export const GUN_X = 4.85;
export const GUN_W = 0.7;
// The droid: the hull's pieces wholly within this box, behind the canopy and on
// top of the hull (the file has the socket and what sits in it; no dome stands
// above the hull). [x0, y0, z0, x1, y1, z1]
export const DROID = [-0.45, 0.84, 0.75, 0.45, 1.1, 1.45];
// The cockpit: the canopy's and the seat's nodes, and the hull's pieces of the
// cockpit's own materials (its tub, panels, stick and glass).
export const COCKPIT_NODES = ['ForwardCanopy', 'Cockpit'];
export const isCockpitMaterial = (m) => m === 'xwing_glass' || m.startsWith('xwing_cockpit_');

// A piece's part, from its box in the file's frame and what foilSplit said of it.
// box: [x0, y0, z0, x1, y1, z1]; foil: foilSplit's −1, 0 … 3 or INNER + k.
export function partOf(box, foil, { node, material }) {
  if (foil >= INNER) return `foil-${WINGS[foil - INNER]}-inner`;
  if (foil >= 0) {
    const w = WINGS[foil];
    const [ax, ay] = AXES[foil];
    const cx = (box[0] + box[3]) / 2;
    if (Math.abs(cx) > GUN_X && box[3] - box[0] < GUN_W) return `gun-${w}`;
    if (box[0] > ax - ENGINE_R && box[3] < ax + ENGINE_R && box[1] > ay - ENGINE_R && box[4] < ay + ENGINE_R) return `engine-${w}`;
    return `foil-${w}`;
  }
  if (COCKPIT_NODES.includes(node) || isCockpitMaterial(material)) return 'cockpit';
  if (box[0] >= DROID[0] && box[1] >= DROID[1] && box[2] >= DROID[2] && box[3] <= DROID[3] && box[4] <= DROID[4] && box[5] <= DROID[5]) return 'droid';
  return 'body';
}

// Where each part hangs: a wing's engine, gun and inner half under the wing.
export function parentOf(part) {
  const m = /^(engine|gun)-(.+)$/.exec(part) ?? /^foil-(.+)-inner$/.exec(part);
  if (!m) return null;
  return `foil-${m[2] ?? m[1]}`;
}

export const PARTS = ['body', 'cockpit', 'droid', ...WINGS.flatMap((w) => [`foil-${w}`, `foil-${w}-inner`, `engine-${w}`, `gun-${w}`])];

// A primitive's faces by part: { part: [face indices] }, each piece whole.
export function facesByPart(positions, index, matrix, { node, material }) {
  const { piece, count } = piecesOf(positions, index);
  const foil = splitByFoil(positions, index, { matrix, inner: material === 'xwing_wings' });
  const box = new Float64Array(count * 6);
  for (let p = 0; p < count; p++) box.set([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], p * 6);
  const pieceFoil = new Int8Array(count);
  const m = matrix;
  for (let f = 0; f < piece.length; f++) {
    const p = piece[f] * 6;
    pieceFoil[piece[f]] = foil[f];
    for (let c = 0; c < 3; c++) {
      const v = index[f * 3 + c] * 3;
      const [px, py, pz] = [positions[v], positions[v + 1], positions[v + 2]];
      const w = [m[0] * px + m[4] * py + m[8] * pz + m[12], m[1] * px + m[5] * py + m[9] * pz + m[13], m[2] * px + m[6] * py + m[10] * pz + m[14]];
      for (let k = 0; k < 3; k++) {
        if (w[k] < box[p + k]) box[p + k] = w[k];
        if (w[k] > box[p + 3 + k]) box[p + 3 + k] = w[k];
      }
    }
  }
  const partOfPiece = Array.from({ length: count }, (_, p) => partOf(Array.from(box.subarray(p * 6, p * 6 + 6)), pieceFoil[p], { node, material }));
  const out = {};
  for (let f = 0; f < piece.length; f++) (out[partOfPiece[piece[f]]] ??= []).push(f);
  return out;
}

const ROOT = join(import.meta.dirname, '..');
const HERO = join(ROOT, 'public/models/galaxy/hero');
const FILES = { hi: 'xwing.glb', lo: 'xwing.lo.glb' };

async function io() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
}

// A primitive's share: its faces, and the vertices they use, in the order they are first used (so the
// stream stays in the order the file's own was tuned to), each vertex's values copied as they are.
export function slice(doc, prim, index, faces) {
  const at = new Map();
  const order = [];
  const idx = new Uint32Array(faces.length * 3);
  faces.forEach((f, k) => {
    for (let c = 0; c < 3; c++) {
      const v = index[f * 3 + c];
      if (!at.has(v)) (at.set(v, order.length), order.push(v));
      idx[k * 3 + c] = at.get(v);
    }
  });
  const out = doc.createPrimitive().setMaterial(prim.getMaterial()).setMode(prim.getMode());
  const buffer = prim.getIndices().getBuffer();
  out.setIndices(doc.createAccessor().setType('SCALAR').setArray(order.length <= 65535 ? new Uint16Array(idx) : idx).setBuffer(buffer));
  for (const s of prim.listSemantics()) {
    const a = prim.getAttribute(s);
    const size = a.getElementSize();
    const src = a.getArray();
    const arr = new (src.constructor)(order.length * size);
    order.forEach((v, j) => arr.set(src.subarray(v * size, v * size + size), j * size));
    out.setAttribute(s, doc.createAccessor().setType(a.getType()).setArray(arr).setNormalized(a.getNormalized()).setBuffer(a.getBuffer()));
  }
  return out;
}

// The file regrouped in place: returns each part's faces.
export function regroup(doc) {
  const root = doc.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  // (a file already cut is cut again from its meshes: the part nodes are taken apart first)
  const meshNodes = [];
  scene.traverse((n) => n.getMesh() && meshNodes.push(n));
  const counts = {};
  // each of the file's own meshes split by part, then laid out in one order whatever order the file came in (a
  // part, the file's mesh it comes from, its material), so that cutting a cut file gives the same file again
  const shares = [];
  for (const src of meshNodes) {
    const W = src.getWorldMatrix();
    const name = src.getName();
    // (a mesh node of an earlier cut is named `<part>--<its mesh's node>`: the original name is after the dashes)
    const own = name.includes('--') ? name.slice(name.indexOf('--') + 2) : name;
    for (const prim of src.getMesh().listPrimitives()) {
      const material = prim.getMaterial()?.getName() ?? '';
      const P = prim.getAttribute('POSITION');
      const pos = new Float32Array(P.getCount() * 3);
      const v = [0, 0, 0];
      for (let i = 0; i < P.getCount(); i++) pos.set(P.getElement(i, v), i * 3);
      const index = prim.getIndices().getArray();
      for (const [part, faces] of Object.entries(facesByPart(pos, index, W, { node: own, material }))) {
        counts[part] = (counts[part] ?? 0) + faces.length;
        shares.push({ part, own, W, where: `${own}|${W.join(',')}`, material, prim, index, faces });
      }
    }
  }
  const rank = (x) => [String(PARTS.indexOf(x.part)).padStart(3, '0'), x.where, x.material].join('|');
  shares.sort((x, y) => (rank(x) < rank(y) ? -1 : rank(x) > rank(y) ? 1 : 0));
  const partNode = new Map();
  const children = new Map();
  for (const x of shares) {
    if (!partNode.has(x.part)) partNode.set(x.part, doc.createNode(x.part));
    const key = `${x.part}--${x.where}`;
    if (!children.has(key)) {
      const child = doc.createNode(`${x.part}--${x.own}`).setMesh(doc.createMesh(`${x.part}--${x.own}`)).setMatrix(x.W);
      children.set(key, child);
      partNode.get(x.part).addChild(child);
    }
    children.get(key).getMesh().addPrimitive(slice(doc, x.prim, x.index, x.faces));
  }
  const node = (part) => partNode.get(part);
  // the old tree out, the parts in: the body, cockpit and droid at the top, each wing's engine, gun and inner half under it
  for (const n of scene.listChildren()) scene.removeChild(n);
  for (const n of meshNodes) n.dispose();
  for (const part of PARTS) {
    if (!partNode.has(part)) continue;
    const up = parentOf(part);
    if (up) node(up).addChild(node(part));
  }
  for (const part of PARTS) if (partNode.has(part) && !parentOf(part)) scene.addChild(node(part));
  return counts;
}

export async function cut(which = ['hi', 'lo'], { write = true } = {}) {
  const nio = await io();
  const out = {};
  for (const w of which) {
    const file = join(HERO, FILES[w]);
    const doc = await nio.read(file);
    const before = doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + p.getIndices().getCount() / 3, 0), 0);
    const counts = regroup(doc);
    await doc.transform(prune({ keepLeaves: true }));
    const after = Object.values(counts).reduce((a, b) => a + b, 0);
    if (after !== before) throw new Error(`${w}: ${before} faces became ${after}`);
    const was = statSync(file).size;
    // (glTF-Transform drops a file's generator on reading it: the light cut keeps scripts/lighter-cuts.mjs's stamp)
    if (w === 'lo') doc.getRoot().getAsset().generator = GENERATOR;
    if (write) await nio.write(file, doc);
    out[w] = { faces: after, counts, bytes: write ? statSync(file).size - was : null };
  }
  return out;
}

if (process.argv[1] === import.meta.filename) {
  const which = (process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'hi,lo').split(',');
  console.log(JSON.stringify(await cut(which, { write: !process.argv.includes('--dry') }), null, 1));
}

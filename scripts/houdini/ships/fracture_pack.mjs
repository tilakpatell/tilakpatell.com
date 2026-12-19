// A ship's fractured pieces as the site loads them: one GLB a cut (ultra, hq,
// the plain one, lo: scripts/gen3d/budget.mjs), each piece a node of its own
// with its look, its torn inside and its body, named as docs/assets/colliders.md
// asks:
//
//   piece_<id>                        the piece, its origin at its collider's middle (the file's frame);
//                                     extras { part, parts, share, mass, root, seam, kind }
//     part_<id>                       its outside, in slots named for the ship's own materials, scorched by vertex colour
//     part_<id>_torn                  what the tear shows: torn rim, inner skin, frames, ducts, cables,
//                                     in the shared trim sheet (fracture_trim.py)
//     part_<id>_physical_dynamic      its body (extras: mass in kg); `part_body_physical_fixed` for the ball
//       cuboid                        lib/combat/shipParts.js's collider: a 1 m cube scaled to the part's box
//
// The root carries the frame (extras.fracture: the unit frame's middle and
// length, the metres, the cut, the pieces and which parts each carries), so a
// loader can put a piece where breakup.js's pieceOf says it is.
//
//   npx vite-node scripts/houdini/ships/fracture_pack.mjs -- tie [ultra hq mid lo]
//
// Reads scripts/houdini/ships/.work/<kind>/ (fracture_extract.mjs, the ship's
// fracture_<kind>.py, fracture_trim.py's maps) and writes
// public/models/broken/<kind><cut's suffix>.glb and the shared trim,
// public/models/broken/trim/. No map is in a piece's file: its materials are
// slots by name, filled at load from the ship's own and the trim's.

import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { partsOf } from '../../../src/lib/combat/shipParts.js';
import { TIERS, ULTRA } from '../../gen3d/budget.mjs';
import { CUTS, bodyEntry, bodyName, breakTable, fuseEntry, piecesFor, tornName } from './fracture_lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..', '..');
const args = process.argv.slice(2).filter((a) => a !== '--');
const kind = args[0] ?? 'tie';
const only = args.slice(1);
const work = join(HERE, '.work', kind);
const ship = JSON.parse(readFileSync(join(work, 'ship.json'), 'utf8'));
const OUT = join(ROOT, 'public', 'models', 'broken');
mkdirSync(OUT, { recursive: true });

// each cut's budget (budget.mjs); the shared trim's size on each
const BUDGET = { ultra: ULTRA, hq: TIERS.hq, mid: TIERS.mid, lo: TIERS.lo };
const TRIM = join(OUT, 'trim');
const TRIM_SIZE = { '': 2048, '.lo': 1024 };

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const row = partsOf(kind);
const { frame, kg } = ship;
const table = breakTable(row, { metres: frame.metres, kg });
const body = bodyEntry(row, { metres: frame.metres, kg });
const toFile = (p) => p.map((v, k) => v * frame.length + frame.mid[k]);

// the halves a split death makes (lib/combat/flight/breakup.js's `halves`, nothing gone yet)
function halvesOf() {
  const b = row.parts.find((p) => p.kind === 'body').box;
  const seam = (b[2] + b[5]) / 2;
  const box = { 'body-fore': [b[0], b[1], seam, b[3], b[4], b[5]], 'body-aft': [b[0], b[1], b[2], b[3], b[4], seam] };
  return Object.fromEntries(Object.entries(box).map(([id, x]) => [id, { id, kind: 'section', share: body.share / 2, mass: body.mass / 2, collider: { at: [0, 1, 2].map((k) => (x[k] + x[k + 3]) / 2), size: [0, 1, 2].map((k) => x[k + 3] - x[k]) } }]));
}

// The trim sheet every broken ship shares, written once beside the models:
// public/models/broken/trim/interior.{color,normal,orm}[.lo].webp, colour lossy
// at high quality, the data maps VP8L near-lossless (zero block artefacts,
// matching scripts/hq-assets.mjs)
async function writeTrim() {
  mkdirSync(TRIM, { recursive: true });
  const dir = join(work, '..', 'trim');
  const sizes = {};
  for (const [suffix, size] of Object.entries(TRIM_SIZE)) {
    for (const [name, lossless] of [['color', false], ['normal', true], ['orm', true]]) {
      const file = join(TRIM, `interior.${name}${suffix}.webp`);
      await sharp(join(dir, `trim_${name}.png`)).resize(size, size).webp(lossless ? { nearLossless: true, quality: 60, effort: 6 } : { quality: 90, effort: 6 }).toFile(file);
      sizes[`interior.${name}${suffix}.webp`] = statSync(file).size;
    }
  }
  return sizes;
}

// A material slot: the name the ship's own material has (or `interior`, the
// trim's), plain factors and no maps. The loader puts the ship's loaded
// material in its place, and the trim's for `interior`, so a broken ship
// costs its geometry and nothing it has already loaded.
const slot = (doc, name) =>
  doc.createMaterial(name)
    .setBaseColorFactor(name === 'interior' ? [0.35, 0.35, 0.36, 1] : [0.5, 0.5, 0.52, 1])
    .setMetallicFactor(name === 'interior' ? 0.6 : 0.3)
    .setRoughnessFactor(0.6)
    .setExtras(name === 'interior' ? { trim: '/models/broken/trim/interior' } : { shipMaterial: name });

async function packCut(cut) {
  const meta = JSON.parse(readFileSync(join(work, 'cuts', `${cut}.json`), 'utf8'));
  const bin = readFileSync(join(work, 'cuts', `${cut}.bin`));
  const doc = new Document();
  const buffer = doc.createBuffer();
  const mats = {};
  const matOf = (name) => (mats[name] ??= slot(doc, name));
  const halves = halvesOf();
  const entry = (id) => (id === 'body' ? body : halves[id] ?? table.find((t) => t.id === id));
  const groups = Object.fromEntries(meta.pieces.map((p) => [p.id, p.groups]));
  const scene = doc.createScene(`${kind} pieces`);
  const top = doc.createNode(`${kind}_broken`);
  scene.addChild(top);
  const fused = piecesFor(table, cut);
  // Low's fused piece carries its parts' masses, and its box holds their boxes
  // (fracture_lib.mjs's fuseEntry; the ball keeps its own box, the small parts ride in it)
  const wanted = [...fused, ...(meta.pieces.some((p) => p.id === 'body-fore') ? [{ id: 'body-fore', parts: [] }, { id: 'body-aft', parts: [] }] : [])];
  const split = wanted.some((w) => w.id === 'body-fore');
  // with the halves in the file, the whole ball is drawn as the two halves together: their
  // meshes are shared, so the file holds the body's triangles once (its own cut is not packed)
  const order = split ? [...wanted.filter((w) => w.id !== 'body'), wanted.find((w) => w.id === 'body')] : wanted;
  const made = {};
  const pieces = [];
  let total = 0;
  const f32 = ([off, len]) => new Float32Array(bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + len));
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer);
  for (const { id, parts } of order) {
    const e = fuseEntry(entry(id), parts.filter((p) => p !== id).map(entry));
    const centre = toFile(e.collider.at);
    const node = doc.createNode(`piece_${id}`).setTranslation(centre);
    // what it carries: its own triangles, and on Low the parts fused into it (a pylon on its wing)
    const sources = [id, ...parts.filter((p) => p !== id)].filter((p) => groups[p]);
    if (split && id === 'body') {
      for (const [kindOf, name] of [['look', `part_${id}`], ['torn', tornName(id)]]) {
        const holder = doc.createNode(name);
        for (const half of ['body-fore', 'body-aft']) {
          const m = made[half]?.[kindOf];
          if (!m) continue;
          holder.addChild(doc.createNode(`${name}_${half.split('-')[1]}`).setMesh(m.mesh).setTranslation(m.centre.map((v, k) => v - centre[k])));
        }
        if (holder.listChildren().length) node.addChild(holder);
      }
    } else {
      const look = doc.createMesh(`part_${id}`);
      const torn = doc.createMesh(tornName(id));
      for (const sid of sources) {
        for (const g of groups[sid]) {
          const P = f32(g.P);
          for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) P[i + k] -= centre[k];
          const C = f32(g.C);
          const col = new Float32Array((C.length / 3) * 4);
          for (let i = 0, j = 0; i < C.length; i += 3, j += 4) col.set([C[i], C[i + 1], C[i + 2], 1], j);
          const prim = doc.createPrimitive()
            .setAttribute('POSITION', acc('VEC3', P))
            .setAttribute('NORMAL', acc('VEC3', f32(g.N)))
            .setAttribute('TEXCOORD_0', acc('VEC2', f32(g.UV)))
            .setAttribute('COLOR_0', acc('VEC4', col))
            .setMaterial(matOf(g.mat));
          (g.mat === 'interior' ? torn : look).addPrimitive(prim);
          total += g.count / 3;
        }
      }
      made[id] = {};
      if (look.listPrimitives().length) {
        node.addChild(doc.createNode(`part_${id}`).setMesh(look));
        made[id].look = { mesh: look, centre };
      }
      if (torn.listPrimitives().length) {
        node.addChild(doc.createNode(tornName(id)).setMesh(torn));
        made[id].torn = { mesh: torn, centre };
      }
    }
    const physical = doc.createNode(bodyName(id)).setExtras({ mass: Math.round(e.mass * 10) / 10 });
    physical.addChild(doc.createNode('cuboid').setScale(e.collider.size.map((v) => v * frame.length)));
    node.addChild(physical);
    const info = { part: id, parts: split && id === 'body' ? ['body-fore', 'body-aft'] : sources, kind: e.kind, share: e.share, mass: Math.round(e.mass * 10) / 10, root: e.root ?? null, seam: e.seam ?? null, collider: e.collider };
    node.setExtras(info);
    top.addChild(node);
    pieces.push(info);
  }
  top.setExtras({ fracture: { kind, cut, unit: { mid: frame.mid, length: frame.length }, metres: frame.metres, kg, kgFrom: ship.kgFrom, pieces } });

  await doc.transform(
    weld(),
    dedup(),
    prune({ keepLeaves: true, keepAttributes: true }),
    meshopt({ encoder: MeshoptEncoder, level: 'high' }),
  );
  const file = join(OUT, `${kind}${CUTS[cut].suffix}.glb`);
  await io.write(file, doc);
  const bytes = statSync(file).size;
  const budget = BUDGET[cut];
  const over = [total > budget.faces * 1.05 ? `${total} triangles over ${budget.faces}` : null, bytes > budget.bytes ? `${(bytes / 1048576).toFixed(1)} MB over ${(budget.bytes / 1048576).toFixed(1)}` : null].filter(Boolean);
  console.log(`${cut}: ${pieces.length} pieces, ${total} triangles, ${(bytes / 1048576).toFixed(2)} MB â†’ ${file}${over.length ? `  OVER: ${over.join('; ')}` : ''}`);
  return { cut, pieces: pieces.length, total, bytes, over };
}

console.log('trim', JSON.stringify(await writeTrim()));
const results = [];
for (const cut of Object.keys(CUTS)) if (!only.length || only.includes(cut)) results.push(await packCut(cut));
if (results.some((r) => r.over.length)) process.exitCode = 1;

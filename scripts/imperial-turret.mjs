// The Star Destroyer's gun house, from Meshy's raw model to the two files the
// site serves (scripts/meshy-imperial.mjs's `turret` made the task; its raw
// GLB is lab/meshy/imperial/raw/turbolaser-octuple.glb, not shipped: the eight-barrel house the owner asked
// for on 2026-12-15, an Imperial II's octuple barbette; the twin made first is turbolaser-gun.glb). An addition
// that sits on the owner's own turret drums; his hull's file is not touched.
//
//   node scripts/imperial-turret.mjs [raw.glb] [task id]
//
// The raw model has its barrels along −X and its middle at the origin. Here
// it is turned so the barrels point to the bow (−Z, as the hull's), stood on
// its underside (y = 0), and cut in two by where each triangle's middle lies:
// `House`, and `Barrels` (everything forward of the house's front face), so
// the house can turn and the barrels pitch and recoil about PIVOT. Then each
// cut is simplified and its maps written as WebP (scripts/gen3d/web.mjs):
//   public/models/imperial/turrets/turbolaser.glb      24,000 triangles, 4,096 px colour
//   public/models/imperial/turrets/turbolaser.lo.glb    6,000 triangles, 1,024 px colour
import { mkdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { io, webReady } from './gen3d/web.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = process.argv[2] ?? join(ROOT, 'lab/meshy/imperial/raw/turbolaser-octuple.glb');
const TASK = process.argv[3] ?? '01a27b85-9a68-71f6-845a-6230575d3cab';
const OUT = join(ROOT, 'public/models/imperial/turrets');
export const FRONT = -0.55; // the house's front face, in the raw model's units along the barrels
export const CUTS = [['turbolaser.glb', 24000, 4096], ['turbolaser.lo.glb', 6000, 1024]];

async function build(file, tris, tex) {
  const gio = await io();
  const doc = await gio.read(RAW);
  const root = doc.getRoot();
  const scene = root.listScenes()[0];
  const prims = root.listMeshes().flatMap((m) => m.listPrimitives());
  if (prims.length !== 1) throw new Error(`expected one primitive, found ${prims.length}`);
  const prim = prims[0];
  const pos = prim.getAttribute('POSITION');
  const floor = pos.getMin([])[1];
  // turn and stand: (x, y, z) → (−z, y − floor, x)
  const turn = (a, lift) => {
    if (!a) return;
    const arr = a.getArray().slice();
    const n = a.getElementSize();
    for (let i = 0; i < arr.length; i += n) {
      const [x, z] = [arr[i], arr[i + 2]];
      arr[i] = -z;
      arr[i + 2] = x;
      if (lift) arr[i + 1] -= floor;
    }
    a.setArray(arr);
  };
  turn(pos, true);
  turn(prim.getAttribute('NORMAL'), false);
  turn(prim.getAttribute('TANGENT'), false);
  const idx = prim.getIndices().getArray();
  const p = pos.getArray();
  const house = [], barrels = [];
  let top = 0, low = Infinity;
  for (let i = 0; i < idx.length; i += 3) {
    const z = (p[idx[i] * 3 + 2] + p[idx[i + 1] * 3 + 2] + p[idx[i + 2] * 3 + 2]) / 3;
    const into = z < FRONT ? barrels : house;
    into.push(idx[i], idx[i + 1], idx[i + 2]);
    if (z < FRONT) for (const k of [0, 1, 2]) {
      const y = p[idx[i + k] * 3 + 1];
      top = Math.max(top, y);
      low = Math.min(low, y);
    }
  }
  for (const n of root.listNodes()) n.dispose();
  const top0 = doc.createNode('Imperial turbolaser');
  scene.addChild(top0);
  for (const [name, list] of [['House', house], ['Barrels', barrels]]) {
    const part = prim.clone().setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(list)));
    top0.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(part)));
  }
  for (const m of root.listMaterials()) m.setName('Turbolaser armour');
  // (where the barrels pitch: the middle of their height, at the house's front. Not named `pivot`: the shared
  // loader takes an extra of that name for its own use and moves the parts by it)
  top0.setExtras({ pitchAt: [0, +((top + low) / 2).toFixed(4), FRONT], source: `Meshy text to 3D, meshy-7.5, task ${TASK}` });
  prim.dispose();
  const { before, after } = await webReady(doc, { tris, tex, acrossSeams: true });
  await mkdir(OUT, { recursive: true });
  await gio.write(join(OUT, file), doc);
  console.log(file, `${Math.round(before)} → ${Math.round(after)} triangles`, `${(await stat(join(OUT, file))).size} bytes`, JSON.stringify(top0.getExtras().pitchAt), `house ${house.length / 3} barrels ${barrels.length / 3} raw`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) for (const cut of CUTS) await build(...cut);

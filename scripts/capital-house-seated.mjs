// Whether each of the Star Destroyer's eight heavy gun houses is seated over the drum it stands on
// (./capital/seated.mjs, tested; the capital ships manager's test for a gun on a drum, #3001 7800491937). Read from the
// files alone: her hull (public/models/imperial/star-destroyer.glb: each turret stack is instanced cylinders, `cyl`,
// with instanced blocks on its top) and the gun house (public/models/imperial/turrets/turbolaser.glb, fitted to 26 m
// as lib/three/destroyerTurrets.js's mountTurrets fits it). Each house is turned through its arc (its beam, a half
// turn either side of it). Also `meets`: the share of those turns at which the house's shell runs into the hull beside
// its stack. Writes scripts/capital/seated.json and prints a line a house.
//
//   node scripts/capital-house-seated.mjs
import { writeFile } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { HEAVY_BATTERIES, TURRET } from '../src/lib/capital/destroyerHardpoints.js';
import { seatedOf, hull2d } from './capital/seated.mjs';
import { trianglesOf } from './capital/hullMesh.mjs';
import { near, rayHit } from './capital/places.mjs';

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const r3 = (v) => Math.round(v * 1000) / 1000;
const apply = (m, v) => [0, 1, 2].map((k) => m[k] * v[0] + m[4 + k] * v[1] + m[8 + k] * v[2] + m[12 + k]);

// the house as the hull mounts it: its shell's points in the file's frame, scaled so its longer side is TURRET.span
const gun = await io.read('public/models/imperial/turrets/turbolaser.glb');
const houseNode = gun.getRoot().listNodes().find((n) => n.getName() === 'House');
const pts = [];
for (const prim of houseNode.getMesh().listPrimitives()) {
  const pos = prim.getAttribute('POSITION');
  const m = houseNode.getWorldMatrix();
  for (let i = 0; i < pos.getCount(); i++) pts.push(apply(m, pos.getElement(i, [])));
}
const ext = (k) => Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k]));
const k = TURRET.span / Math.max(ext(0), ext(2));
const outline = pts.map((p) => [p[0] * k, p[2] * k]);
const foot = Math.min(...pts.map((p) => p[1])) * k;
const height = ext(1) * k;

// her hull's instanced parts: each placing's points, through its node and its own translation, rotation and scale
const hull = await io.read('public/models/imperial/star-destroyer.glb');
function compose([tx, ty, tz], [x, y, z, w], [sx, sy, sz]) {
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0, 2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
}
const placings = [];
for (const node of hull.getRoot().listNodes()) {
  const inst = node.getExtension('EXT_mesh_gpu_instancing');
  if (!inst || !node.getMesh()) continue;
  const t = inst.getAttribute('TRANSLATION'), r = inst.getAttribute('ROTATION'), s = inst.getAttribute('SCALE');
  const local = node.getMesh().listPrimitives().flatMap((prim) => {
    const pos = prim.getAttribute('POSITION');
    return Array.from({ length: pos.getCount() }, (_, i) => pos.getElement(i, []));
  });
  for (let i = 0; i < t.getCount(); i++) placings.push({ name: node.getName(), at: t.getElement(i, []), scale: s ? s.getElement(i, []) : [1, 1, 1], m: compose(t.getElement(i, []), r ? r.getElement(i, []) : [0, 0, 0, 1], s ? s.getElement(i, []) : [1, 1, 1]), local });
}

const shell = hull2d(outline);
const mesh = await trianglesOf('destroyer', -Math.PI, { file: 'public/models/imperial/star-destroyer.glb', fit: false, instances: true });
const out = {};
for (const b of HEAVY_BATTERIES) {
  const [x, y, z] = b.at;
  // the drum: the instanced cylinder on this stack whose top face is the house's foot
  const drum = placings.filter((p) => p.name === 'cyl' && Math.hypot(p.at[0] - x, p.at[2] - z) < 1).map((p) => ({ p, top: Math.max(...p.local.map((v) => apply(p.m, v)[1])) })).sort((a, c) => Math.abs(a.top - y) - Math.abs(c.top - y))[0];
  const radius = drum.p.scale[0];
  // what stands on its top face: every other placing wholly over the drum (each of its points within its radius) that
  // starts at the face (its lowest point within 0.25 m of it) and rises above it. (Whatever reaches down past the face,
  // a post or the superstructure's flank beside the stack, is not the drum's; whether the house meets it is `meets`.)
  const details = placings
    .filter((p) => p !== drum.p && Math.hypot(p.at[0] - x, p.at[2] - z) < radius + 20)
    .map((p) => p.local.map((v) => apply(p.m, v)))
    .filter((w) => w.every((v) => Math.hypot(v[0] - x, v[2] - z) <= radius + 1e-6) && Math.abs(Math.min(...w.map((v) => v[1])) - drum.top) <= 0.25)
    .flat();
  const rest = -b.facing; // (lib/three/destroyerTurrets.js's yaw: 0 to the bow, + to port; at rest over its own beam)
  const yaws = Array.from({ length: 13 }, (_, i) => rest + (i / 12 - 0.5) * Math.PI);
  const s = seatedOf({ outline, height, rim: y + foot, drum: { at: [x, z], radius, top: drum.top }, details: details.map(([dx, dy, dz]) => [dx, dy, dz]), yaws });
  // whether the shell meets the hull beside the stack as it turns: from its axis at half its height, a ray to each corner
  // of its outline; a turn at which any meets the hull short of the corner is one the house runs into it
  const o = [x, y + foot + height / 2, z];
  const local = near(mesh, o, 30);
  const meets = yaws.filter((a) => shell.some(([px, pz]) => {
    const wx = px * Math.cos(a) + pz * Math.sin(a), wz = -px * Math.sin(a) + pz * Math.cos(a);
    const d = Math.hypot(wx, wz);
    return d > 1e-6 && rayHit(local, o, [wx / d, 0, wz / d], d) !== null;
  })).length / yaws.length;
  out[b.id] = { drum: { radius: r3(radius), top: r3(drum.top) }, details: details.length, shows: s.shows, standOff: r3(s.standOff), overhang: r3(s.overhang), meets: r3(meets) };
  console.log(b.id, JSON.stringify(out[b.id]));
}
console.log(`the house: ${r3(TURRET.span)} m on its longer side, its shell ${r3(height)} m high, its rim ${r3(foot)} m from its foot`);
await writeFile(new URL('./capital/seated.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');

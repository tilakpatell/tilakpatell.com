// The Star Destroyer's eight heavy gun houses mended to clear her hull (the capital ships manager's ruling 2, #3001
// 7801614720): one house, the same on all eight, moved outboard on its yaw group until at rest it stands at least 0.5 m
// off her hull on every stack, shortened (the whole house, in proportion) only by what an overhang of 0.1 of its length
// past the drum's edge then needs; each house's arc stopped where shell or barrels would come within 0.5 m of her hull
// (./capital/clearance.mjs, tested). Read from the files alone: the house and its barrels from
// public/models/imperial/turrets/turbolaser.glb as lib/three/destroyerTurrets.js's mountTurrets lays them out, her hull
// from public/models/imperial/star-destroyer.glb with its instanced parts, each house's own stack (its drums, `cyl`, and
// the owner's block on its top, `cast`) left out. Prints the house's length and how far ahead of its axis it stands, and
// each house's arc; with --write, writes scripts/capital/houseArcs.json.
//
//   node scripts/capital-house-arcs.mjs [--write]
import { writeFile } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { HEAVY_BATTERIES, TURRET } from '../src/lib/capital/destroyerHardpoints.js';
import { arcOf, meetsAt, sampleTriangles } from './capital/clearance.mjs';
import { hull2d } from './capital/seated.mjs';
import { trianglesOf } from './capital/hullMesh.mjs';
import { near } from './capital/places.mjs';

const STEP = Number(process.env.STEP ?? 0.25); // metres between the points her hull is read as
const MARGIN = 0.5; // metres: how near her hull a house or its barrels may come
const OVERHANG = 0.1; // of the house's length: how far past the drum's edge it may reach
const DRUM = 15; // metres: the top drum's radius (scripts/capital/seated.json)
const BLOCK = 5; // metres: how high the owner's block on a drum's top stands, at most (4.5)
const r3 = (v) => Math.round(v * 1000) / 1000;
const deg = (v) => Math.round((v * 180) / Math.PI * 10) / 10;

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const apply = (m, v) => [0, 1, 2].map((k) => m[k] * v[0] + m[4 + k] * v[1] + m[8 + k] * v[2] + m[12 + k]);
const pointsOf = (node) => node.getMesh().listPrimitives().flatMap((prim) => {
  const pos = prim.getAttribute('POSITION');
  return Array.from({ length: pos.getCount() }, (_, i) => apply(node.getWorldMatrix(), pos.getElement(i, [])));
});

// the house and its barrels, in the file's frame
const gun = await io.read('public/models/imperial/turrets/turbolaser.glb');
const nodes = gun.getRoot().listNodes();
const housePts = pointsOf(nodes.find((n) => n.getName() === 'House'));
const barrelPts = pointsOf(nodes.find((n) => n.getName() === 'Barrels'));
const top = nodes.find((n) => /^Imperial[_ ]turbolaser$/.test(n.getName()));
const pivot = top?.getExtras()?.pitchAt ?? [0, 0.31, -0.55];
const ext = (pts, k) => Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k]));
const fileSpan = Math.max(ext(housePts, 0), ext(housePts, 2));

// the gun in its yaw group's frame, in metres about its axis: `span` its house's longer side, `ahead` how far the house
// and its barrels stand ahead (−z) of the axis
function gunOf(span, ahead) {
  const k = span / fileSpan;
  const outline = hull2d(housePts.map((p) => [p[0] * k, p[2] * k - ahead]));
  const lo = Math.min(...housePts.map((p) => p[1])) * k, hi = Math.max(...housePts.map((p) => p[1])) * k;
  const barrels = [TURRET.pitch[0], 0, TURRET.pitch[1]].map((a) => {
    const c = Math.cos(a), s = Math.sin(a);
    const pts = barrelPts.map(([x, y, z]) => {
      const dy = y - pivot[1], dz = z - pivot[2];
      return [x * k, (pivot[1] + dy * c - dz * s) * k, (pivot[2] + dy * s + dz * c) * k - ahead];
    });
    return { min: [0, 1, 2].map((q) => Math.min(...pts.map((p) => p[q]))), max: [0, 1, 2].map((q) => Math.max(...pts.map((p) => p[q]))) };
  });
  const reach = Math.max(...outline.map(([x, z]) => Math.hypot(x, z)));
  return { shell: { outline, lo, hi }, barrels, span, ahead, overhang: Math.max(0, reach - DRUM) / span, lo, hi };
}

// her hull's surface about each house's axis, its own stack left out
const axes = HEAVY_BATTERIES.map((b) => b.at);
// (what stands on a house's own drum, under its shell: the owner's drums, `cyl`, and his blocks, boxes and ring of tubes on
// its top, `cast`, `box`, `tube`, each wholly within the drum’s edge and from the top drum’s foot (4 m under its face) to
// BLOCK over it. The
// flank's ports and anything reaching past the drum's edge stay: those the house must clear.)
const STACK = new Set(['cast', 'box', 'tube']);
const onDrum = ({ min, max }) => axes.some(([x, y, z]) => [[min[0], min[2]], [min[0], max[2]], [max[0], min[2]], [max[0], max[2]]].every(([px, pz]) => Math.hypot(px - x, pz - z) <= DRUM + 0.01) && min[1] >= y - 4.1 && max[1] <= y + BLOCK);
const mesh = await trianglesOf('destroyer', -Math.PI, {
  file: 'public/models/imperial/star-destroyer.glb', fit: false, instances: true,
  keep: (name, M, box) => !((name === 'cyl' && axes.some(([x, , z]) => Math.hypot(M[12] - x, M[14] - z) < 1)) || (STACK.has(name) && onDrum(box))),
});
const tall = gunOf(TURRET.span, 0);
const around = HEAVY_BATTERIES.map((b) => {
  const [x, y, z] = b.at;
  const local = near(mesh, b.at, 40);
  // (only what a turning gun could come near: within its reach across, from under its foot to over its raised barrels)
  // (and nothing inside the house's own top drum, 4 m deep under its face: a pipe of hers that runs through it is hidden
  // in it, not a surface a house could meet)
  const hidden = (px, py, pz) => Math.hypot(px - x, pz - z) < DRUM && py - y < -1e-3 && py - y > -4;
  const pts = sampleTriangles(local, STEP, ([px, py, pz]) => Math.hypot(px - x, pz - z) <= 32 && py - y >= tall.lo - 1 && py - y <= tall.hi + 30 && !hidden(px, py, pz)).map(([px, py, pz]) => [px - x, py - y, pz - z]);
  console.log(b.id, pts.length, 'points of her hull within reach');
  return { b, rest: -b.facing, pts };
});

if (process.argv.includes('--why')) {
  // (what each rest meets, for a house of the given span and ahead: --why <span> <ahead>)
  const i = process.argv.indexOf('--why');
  const g = gunOf(Number(process.argv[i + 1]), Number(process.argv[i + 2]));
  for (const { b, rest, pts } of around) {
    const c = Math.cos(rest), s = Math.sin(rest);
    const hits = pts.filter((p) => meetsAt([p], g, rest, MARGIN)).map(([x, y, z]) => [x * c - z * s, y, x * s + z * c]);
    const box = hits.length ? [0, 1, 2].map((q) => [r3(Math.min(...hits.map((p) => p[q]))), r3(Math.max(...hits.map((p) => p[q])))]) : null;
    console.log(b.id, hits.length, 'points met, in the house’s frame x, y, z from–to:', JSON.stringify(box));
  }
  console.log('shell', JSON.stringify({ lo: r3(g.lo), hi: r3(g.hi), outline: g.shell.outline.map((p) => p.map(r3)) }), 'barrels', JSON.stringify(g.barrels));
  process.exit(0);
}

// the house: as long as it can be, standing as little ahead as it must. (At rest only what could meet a house of the
// search's size is read: the points, turned into the house's frame at rest, within its widest and longest reach.)
const restPts = around.map(({ pts, rest }) => {
  const c = Math.cos(rest), s = Math.sin(rest);
  return pts.filter(([x, y, z]) => {
    const lx = x * c - z * s, lz = x * s + z * c;
    return Math.abs(lx) <= 12 && y >= tall.lo - 1 && y <= tall.hi + 2 && lz >= -40 && lz <= 18;
  });
});
const clearAtRest = (g) => around.every(({ rest }, i) => !meetsAt(restPts[i], g, rest, MARGIN));
// (the least ahead that clears every rest, to 0.05 m, or null)
function leastAhead(span) {
  let lo = 0, hi = span / 2;
  if (!clearAtRest(gunOf(span, hi))) return null;
  if (clearAtRest(gunOf(span, 0))) return 0;
  while (hi - lo > 0.05) {
    const mid = (lo + hi) / 2;
    if (clearAtRest(gunOf(span, mid))) hi = mid;
    else lo = mid;
  }
  return r3(Math.ceil(hi * 20) / 20);
}
const fits = (span) => {
  const d = leastAhead(span);
  return d === null ? null : gunOf(span, d).overhang <= OVERHANG ? gunOf(span, d) : null;
};
// (the longest that fits, to 0.1 m: a longer house reaches further past the drum; --house <span> <ahead> measures one)
const given = process.argv.indexOf('--house');
let chosen = given > 0 ? gunOf(Number(process.argv[given + 1]), Number(process.argv[given + 2])) : fits(TURRET.span);
if (given > 0 && !clearAtRest(chosen)) throw new Error('that house meets her hull at rest');
if (!chosen) {
  let lo = 15, hi = TURRET.span;
  if (!fits(lo)) throw new Error('no house of 15 m or more clears every rest within the overhang');
  while (hi - lo > 0.1) {
    const mid = r3((lo + hi) / 2);
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  chosen = fits(Math.floor(lo * 10) / 10);
}

const out = { step: STEP, span: chosen.span, ahead: chosen.ahead, overhang: r3(chosen.overhang), margin: MARGIN, arcs: {} };
console.log(`the house: ${chosen.span} m on its longer side (was ${TURRET.span}), ${chosen.ahead} m ahead of its axis, overhang ${r3(chosen.overhang)} of its length`);
const reach = Math.max(...chosen.shell.outline.map(([x, z]) => Math.hypot(x, z)), ...chosen.barrels.flatMap((q) => [Math.hypot(q.min[0], q.min[2]), Math.hypot(q.max[0], q.min[2]), Math.hypot(q.min[0], q.max[2]), Math.hypot(q.max[0], q.max[2])])) + MARGIN;
const crown = Math.max(chosen.hi, ...chosen.barrels.map((q) => q.max[1])) + MARGIN;
for (const { b, rest, pts } of around) {
  const arc = arcOf(pts.filter(([x, y, z]) => Math.hypot(x, z) <= reach && y >= chosen.lo - MARGIN && y <= crown), chosen, rest, MARGIN, { half: Math.PI / 2, step: Math.PI / 360 });
  // (in the battery's own terms: lib/capital/batteries.js's facing, 0 the bow and + to starboard, the negative of a
  // house's yaw; and how far either side of its beam it turns)
  const fore = r3(Math.abs(arc[b.at[0] < 0 ? 1 : 0] - rest)), aft = r3(Math.abs(arc[b.at[0] < 0 ? 0 : 1] - rest));
  // (the row's arc: its middle as a facing, its half width)
  out.arcs[b.id] = { yaw: arc.map(r3), fore, aft, facing: r3(-(arc[0] + arc[1]) / 2), half: r3((arc[1] - arc[0]) / 2) };
  console.log(b.id, `turns ${deg(fore)}° toward the bow and ${deg(aft)}° toward the stern of its beam`);
}
if (process.argv.includes('--write')) await writeFile(new URL('./capital/houseArcs.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');

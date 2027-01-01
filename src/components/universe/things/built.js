// The lattice's built things, put together in code from the hull's kit (lib/three/hull, the stations'
// parts: places/stationParts.js): an outpost, a relay, a beacon, a rig's derrick, a shipyard's frame and a
// derelict, each in the frame and at the size shapes.js's part had (so a thing is as big on the map as it
// was), a mesh a material. In place of a few primitives on Low and a generated model above it: the same
// structure on every level, lighter lower down.
//
// BUILT: { [kind]: { part, plan(hull) } }: the part of the kind's shape it stands in for, and its plan
// builtParts(kind, { level, load }) → [{ name: '<part>:<slot>', of: '<part>', geometry, material, additive? }] | null
//   one a slot the plan used; `of` the part whose place each takes (drawers.js puts all of them where
//   it put the one); a `glow` part is `additive` for the drawer, which dims it as the thing fades in
// buildThing(kind, { detail }) → { slots, triangles } | null (pure: lib/three/hull/build.js's buffers)

import { createHull } from '../../../lib/three/hull/build';
import { GRIME, hullGeometry, hullMaterialsNow } from '../../../lib/three/hull/materials';
import { LIGHT, PAINT, dish, drum, habBlock, mast, navLight, pod, solarWing, tank, truss } from '../places/stationParts';
import { WRECK_SHIPS } from '../places/shipWrecks';
import { afterForeground } from '../startAhead';

const HALF = Math.PI / 2;
const DETAIL = { low: 0.45, mid: 0.75, high: 1, ultra: 1 };
const U = 1 / 40; // (a plan is drawn forty to the part's unit)
export const TILE = 22; // (a repeat of the plating, in a plan's units: half a thing's size, however small the plan is drawn)

// An outpost: a hab at the crossing of two trusses, a pod at each end, a mast and a dish on its roof.
function outpost(h) {
  habBlock(h, [22, 13, 22], { paint: PAINT.white, accent: PAINT.amber, plate: 3 });
  truss(h, 56, 1.4);
  h.at([0, 0, 0], [0, HALF, 0], (q) => truss(q, 56, 1.4));
  for (let i = 0; i < 4; i++) {
    const a = i * HALF;
    h.at([Math.sin(a) * 26, 0, Math.cos(a) * 26], null, (q) => pod(q, 2.8, 6, { paint: i % 2 ? PAINT.bone : PAINT.white }));
    h.at([Math.sin(a) * 26, 6.6, Math.cos(a) * 26], null, (q) => navLight(q, i % 2 ? LIGHT.green : LIGHT.red, 0.5));
  }
  h.at([6, 6.8, 6], null, (q) => mast(q, 30, { r: 1.2 }));
  h.at([-5, 7.4, -4], [0.4, 0.6, 0], (q) => dish(q, 4.2));
  h.at([0, -9.5, 0], null, (q) => q.cyl('dark', 5, 6, { seg: 20, color: PAINT.graphite }));
  for (const s of [-1, 1]) h.at([s * 11.4, -2, 0], [0, s * HALF, 0], (q) => q.box('glow', [8, 0.4, 0.1], { bevel: 0, color: LIGHT.strip }));
}

// A relay: a lattice mast through a drum of electronics, a big dish canted at its head, a wing of cells either side.
function relay(h) {
  h.at([0, -24, 0], null, (q) => mast(q, 44, { r: 2.2, light: LIGHT.white }));
  h.at([0, -6, 0], null, (q) => drum(q, 4.2, 11, { paint: PAINT.white, accent: PAINT.teal, cols: 8, window: false }));
  h.at([0, 26, 1], [-0.5, 0, 0], (q) => dish(q, 19));
  for (const s of [-1, 1]) h.at([s * 4.4, -6, 0], [0.5, s < 0 ? Math.PI : 0, 0], (q) => solarWing(q, 17, 7));
  h.at([0, -24.6, 0], null, (q) => q.box('dark', [7, 1.2, 7], { bevel: 0.3, color: PAINT.graphite }));
  for (const y of [-12.4, 0.4]) h.at([0, y, 4.5], null, (q) => q.box('glow', [1.6, 0.4, 0.1], { bevel: 0, color: LIGHT.cool }));
}

// A beacon: a banded buoy with its lamp housing at its waist, fins round it, a rod through it.
function beacon(h) {
  const r = 11;
  const body = [];
  for (let i = 0; i <= 12; i++) {
    const a = -HALF + (i / 12) * Math.PI;
    body.push([Math.cos(a) * r, Math.sin(a) * r * 1.35]);
  }
  h.lathe('plating', body, { seg: 32, soft: true, color: PAINT.white });
  for (const y of [-8, 0, 8]) h.at([0, y, 0], null, (q) => q.ring(y ? 'worn' : 'dark', Math.sqrt(Math.max(1, r * r - (y / 1.35) ** 2)) + 0.3, 0.9, y ? 0.7 : 2.6, { seg: 32, color: y ? PAINT.amber : PAINT.graphite }));
  // its lamps: a ring of them round the waist
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    h.at([Math.sin(a) * (r + 0.8), 0, Math.cos(a) * (r + 0.8)], [0, a, 0], (q) => q.box('glow', [1.6, 1.3, 0.12], { bevel: 0, color: LIGHT.amber }));
  }
  h.beam('worn', [0, -32, 0], [0, 32, 0], 0.5, { seg: 10, color: PAINT.steel });
  for (const s of [-1, 1]) h.at([0, s * 24, 0], null, (q) => q.ring('dark', 1.6, 1.2, 0.5, { seg: 14, color: PAINT.graphite }));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    h.at([Math.sin(a) * (r + 4), -9, Math.cos(a) * (r + 4)], [0, a, 0], (q) => q.box('pane', [0.2, 9, 7], { bevel: 0.05, color: [0.01, 0.02, 0.05] }));
    h.beam('dark', [Math.sin(a) * r * 0.8, -9, Math.cos(a) * r * 0.8], [Math.sin(a) * (r + 4), -9, Math.cos(a) * (r + 4)], 0.25, { seg: 6, color: PAINT.steel });
  }
  h.at([0, 32.6, 0], null, (q) => q.box('glow', [0.9, 0.9, 0.9], { bevel: 0.15, color: LIGHT.red }));
}

// A rig's derrick, standing on its rock (the rock is the shape's own part): a deck on legs, a lattice tower, a
// crane beam, tanks and a cabin on the deck, floods at its head.
function rig(h) {
  h.at([0, 13, 0], null, (q) => q.box('worn', [24, 1.4, 24], { bevel: 0.3, color: PAINT.steel }));
  for (const [x, z] of [
    [-9, -9],
    [9, -9],
    [9, 9],
    [-9, 9],
  ])
    h.beam('worn', [x, 13, z], [x * 1.3, 2, z * 1.3], 0.9, { square: true, color: PAINT.steel });
  h.at([0, 13.7, 0], null, (q) => mast(q, 44, { r: 4.5, light: LIGHT.amber }));
  h.at([0, 52, 0], null, (q) => truss(q, 36, 1.2));
  h.at([0, 44, 0], [0, HALF, 0], (q) => truss(q, 30, 1));
  h.beam('dark', [16, 51, 0], [16, 18, 0], 0.2, { seg: 6, color: PAINT.steel });
  h.at([16, 17, 0], null, (q) => q.box('worn', [3, 2, 3], { bevel: 0.3, color: PAINT.amber }));
  h.at([-7, 17.4, -6], null, (q) => habBlock(q, [8, 6, 7], { paint: PAINT.bone, accent: PAINT.amber, plate: 2, windowsOn: ['+z', '+x'] }));
  for (const z of [3, 8]) h.at([-7, 16.4, z], [0, 0, HALF], (q) => tank(q, 1.8, 7));
  for (const s of [-1, 1]) h.at([s * 3, 57, 0], [0.5, 0, 0], (q) => q.box('glow', [1.8, 1, 0.12], { bevel: 0, color: LIGHT.flood }));
}

// A shipyard's frame: four longerons and the hoops between them round the hull being built (the hull is the
// shape's own part), a gantry over it, work lamps down its length.
function shipyard(h) {
  for (const x of [-14, 14]) for (const y of [-10, 10]) h.at([x, y, 0], [0, HALF, 0], (q) => truss(q, 66, 1));
  for (const z of [-28, -8, 12, 30]) {
    for (const y of [-10, 10]) h.beam('worn', [-14, y, z], [14, y, z], 0.5, { square: true, color: PAINT.steel });
    for (const x of [-14, 14]) h.beam('worn', [x, -10, z], [x, 10, z], 0.5, { square: true, color: PAINT.steel });
    for (const x of [-13.3, 13.3]) h.at([x, 6, z], null, (q) => q.box('glow', [0.3, 1.4, 0.8], { bevel: 0, color: LIGHT.flood }));
  }
  h.at([0, 12.4, 4], null, (q) => q.box('worn', [30, 1.6, 5], { bevel: 0.3, color: PAINT.amber }));
  h.at([5, 10.6, 4], null, (q) => q.box('dark', [4, 2.4, 4], { bevel: 0.4, color: PAINT.graphite }));
  h.at([-14, 12, -30], null, (q) => habBlock(q, [7, 5, 8], { paint: PAINT.white, accent: PAINT.amber, plate: 2, windowsOn: ['+x', '+z'] }));
}

// A derelict: a ship one can name, broken (the wreck field's frigate, snapped in two, its stern adrift).
function derelict(h) {
  WRECK_SHIPS.frigate(h);
}

export const BUILT = Object.freeze({
  outpost: { part: 'hub', plan: outpost },
  relay: { part: 'mast', plan: relay },
  beacon: { part: 'body', plan: beacon },
  rig: { part: 'tower', plan: rig },
  shipyard: { part: 'frame', plan: shipyard },
  derelict: { part: 'hull', plan: derelict },
});

export function buildThing(kind, { detail = 1 } = {}) {
  const b = BUILT[kind];
  if (!b) return null;
  const hull = createHull({ detail, texel: 1 / (TILE * U), seed: `thing-${kind}` });
  hull.at([0, 0, 0], null, (q) => b.plan(q), U);
  const { slots, triangles } = hull.done();
  // (the running lights do not blink here: the kind's own lamp does; they are the steady light)
  if (slots.blink) {
    if (slots.glow) for (const k of ['position', 'normal', 'uv', 'color']) slots.glow[k] = Float32Array.of(...slots.glow[k], ...slots.blink[k]);
    else slots.glow = slots.blink;
    delete slots.blink;
  }
  return { slots, triangles };
}

export function builtParts(kind, { level = 'high', load } = {}) {
  const built = buildThing(kind, { detail: DETAIL[level] ?? 1 });
  if (!built) return null;
  const shared = hullMaterialsNow({ level, grime: GRIME.thing, ...(load ? { load } : { defer: afterForeground }) });
  const parts = [];
  const mine = new Map();
  for (const [slot, buffers] of Object.entries(built.slots)) {
    if (!shared[slot] || !buffers.position.length) continue;
    const material = shared[slot].clone(); // (its own: the drawer lets a part's material go with it)
    mine.set(slot, material);
    parts.push({ name: `${BUILT[kind].part}:${slot}`, of: BUILT[kind].part, geometry: hullGeometry(buffers), material, ...(slot === 'glow' ? { additive: true } : {}) });
  }
  shared.whenMaps((slot, maps) => {
    const m = mine.get(slot);
    if (!m) return;
    Object.assign(m, maps);
    m.needsUpdate = true;
  });
  for (const m of Object.values(shared)) if (m?.isMaterial) m.dispose(); // (the clones are the ones kept)
  return parts;
}

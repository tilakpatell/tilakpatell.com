// The generated stations as plans: each family's and archetype's own
// structure, put together in code from stationParts.js's parts (a kit, the
// docks' design's part B), in place of the one generated model each wore
// ([the decision](docs/decisions/2026-12-14-a-generated-station-is-built-from-a-kit.md)).
// Pure: lib/three/hull's builder makes numbers, stationLook.js makes meshes
// of them.
//
// PLANS: { [model]: (hull) → { mouth, rocks } }, the model's names stationKit.js's ('st-own-mining')
// planned(model) → whether the model has a plan (one without wears its old model still)
// buildStation(model, { detail }) → { slots, rocks, mouth, triangles, scale }
//   in the frame the map draws a station in: centred on its box, its longest side 1.
//   slots: { [slot]: { position, normal, uv, color } } (lib/three/hull/build.js's);
//   rocks: [{ at, r, seed }] (lib/three/stone.js's stone, r its radius: its lumps reach 1.37 of it);
//   mouth: { at, face, r }, the hangar's; scale: the map's frame over the plan's own units. The frame
//   is the whole plan's, whatever the detail, so every cut of a station lies in one place
// planMouth(model) → its mouth, worked out once from the plan's bounds, nothing made
// TILE: how many of a station's own units one repeat of its plating covers

import { createHull } from '../../../lib/three/hull/build';
import { LIGHT, PAINT, approach, bayHousing, cargoRack, dish, flood, habBlock, mast, navLight, pipe, radiator, strut, tank } from './stationParts';

export const TILE = 26;

// The universe's own mining station: a hangar and its habs on legs driven into a rock, cargo
// racked beside it, tanks and a pipe down to the diggings, floods on the rock.
function ownMining(h) {
  const rock = { at: [3, -32, -5], r: 23, seed: 4242 }; // (its lumps reach 1.37 of that: clear of the hangar's floor)
  h.claim(rock.at, rock.r * 1.37);
  // the hangar, its mouth looking down +z
  let mouth = null;
  h.at([0, 9, 20], null, (q) => (mouth = bayHousing(q, { w: 20, hgt: 9, depth: 24, wall: 3 })));
  h.at([0, 3.2, 20.5], null, (q) => approach(q, 17, 11));
  // radiators off the back of the command hab, one a side, canted
  h.at([10, 23.5, -6], [0.25, -0.5, 0], (q) => radiator(q, 15, 7));
  h.at([-16, 23.5, -6], [0.25, Math.PI + 0.5, 0], (q) => radiator(q, 13, 7));
  // the command hab over it, and a wing beside it
  h.at([-3, 23.2, 2], null, (q) => habBlock(q, [26, 13, 20], { paint: PAINT.white }));
  h.at([-21, 9.5, 4], null, (q) => habBlock(q, [10, 14, 22], { paint: PAINT.bone, accent: PAINT.amber, windowsOn: ['-x', '+z'] }));
  h.at([-3, 30.2, 2], null, (q) => q.box('plating', [18, 1.2, 14], { bevel: 0.3, color: PAINT.graphite }));
  // on the roof: a mast, a dish on its yoke, a pair of small tanks
  h.at([-11, 30.8, -3], null, (q) => mast(q, 9, { r: 1 }));
  h.at([4, 31.2, 0], [0.5, 0.4, 0.2], (q) => dish(q, 4.6));
  h.at([6.5, 31.6, 7], [Math.PI / 2, 0, 0], (q) => tank(q, 1.1, 4.4));
  // the ore tanks on the wing, a pipe from them down to the diggings
  for (const x of [-23.6, -18.4]) h.at([x, 19.2, 4], [Math.PI / 2, 0, 0], (q) => tank(q, 2.3, 13, { color: PAINT.bone }));
  pipe(
    h,
    [
      [-27, 14, 10],
      [-30, 14, 10],
      [-30, -10, 8],
      [-22, -16, 6],
    ],
    0.7,
  );
  h.at([-22, -16, 6], [0, 0, 0.5], (q) => {
    q.cyl('dark', 2.4, 3, { seg: 16, color: PAINT.graphite });
    q.at([0, 1.9, 0], null, (m) => m.cyl('worn', 1.5, 1.4, { seg: 14, color: PAINT.amber }));
  });
  // the cargo, racked on the hangar's other side
  h.at([18.6, 9.6, 6], null, (q) => cargoRack(q, [2, 4, 3]));
  h.at([27.6, 7.9, 6], null, (q) => cargoRack(q, [2, 3, 3]));
  // machinery under the hangar, and the legs down into the rock
  h.at([0, 0.2, 6], null, (q) => q.box('dark', [20, 3, 18], { bevel: 0.5, color: PAINT.graphite }));
  h.fine((f) => {
    for (const x of [-7, 0, 7]) f.at([x, -1.6, 6], [0, 0, Math.PI / 2], (q) => q.cyl('worn', 1, 16, { seg: 12, color: PAINT.steel }));
  });
  h.at([0, -7, 4], null, (q) => q.cyl('dark', 5, 14, { seg: 20, color: PAINT.graphite, bevel: 0.6 }));
  for (const y of [-3, -7, -11]) h.at([0, y, 4], null, (q) => q.ring('worn', 5.3, 0.8, 0.9, { seg: 24, color: PAINT.steel }));
  for (const [sx, sz] of [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ])
    strut(h, [sx * 11, 1.5, 7 + sz * 10], [sx * 15, -14, 5 + sz * 12], 1.1);
  // floods on the rock, looking up at the hull, and the running lights
  h.at([20, -17, 12], null, (q) => flood(q, 6, [-0.35, 0.6, -0.3]));
  h.at([-18, -17, 13], null, (q) => flood(q, 6, [0.3, 0.7, -0.3]));
  h.at([14.5, 17.4, 19], null, (q) => navLight(q, LIGHT.green));
  h.at([-14.5, 17.4, 19], null, (q) => navLight(q, LIGHT.red));
  h.at([31.6, 14, 6], null, (q) => navLight(q, LIGHT.white));
  return { mouth, rocks: [rock] };
}

export const PLANS = Object.freeze({ 'st-own-mining': ownMining });
export const planned = (model) => Object.hasOwn(PLANS, model);

// A model's frame: the middle of its box and what fits its longest side to 1, from the whole plan (detail 1), so a
// lighter cut of it, which leaves its small parts out, is laid in the same place at the same size.
const frames = new Map();
function frameOf(model) {
  if (!frames.has(model)) {
    const hull = createHull({ detail: 1, texel: 1 / TILE, seed: model, dry: true });
    const { mouth } = PLANS[model](hull);
    const { bounds } = hull.done();
    const size = [0, 1, 2].map((i) => bounds.max[i] - bounds.min[i]);
    frames.set(model, { k: 1 / Math.max(...size), mid: [0, 1, 2].map((i) => (bounds.max[i] + bounds.min[i]) / 2), mouth });
  }
  return frames.get(model);
}

export function buildStation(model, { detail = 1 } = {}) {
  const plan = PLANS[model];
  if (!plan) return null;
  const { k, mid } = frameOf(model);
  const hull = createHull({ detail, texel: 1 / TILE, seed: model });
  const { mouth, rocks = [] } = plan(hull);
  const { slots, triangles } = hull.done();
  const fit = (p) => [(p[0] - mid[0]) * k, (p[1] - mid[1]) * k, (p[2] - mid[2]) * k];
  for (const s of Object.values(slots)) for (let i = 0; i < s.position.length; i += 3) for (let j = 0; j < 3; j++) s.position[i + j] = (s.position[i + j] - mid[j]) * k;
  return {
    slots,
    rocks: rocks.map((r) => ({ at: fit(r.at), r: r.r * k, seed: r.seed })),
    mouth: mouth ? { at: fit(mouth.at), face: mouth.face, r: mouth.r * k } : null,
    triangles,
    scale: k,
  };
}

// (a model's mouth in the map's frame, from its plan run for its bounds alone: nothing is made)
export function planMouth(model) {
  if (!PLANS[model]) return null;
  const { k, mid, mouth } = frameOf(model);
  return mouth ? { at: [(mouth.at[0] - mid[0]) * k, (mouth.at[1] - mid[1]) * k, (mouth.at[2] - mid[2]) * k], face: mouth.face, r: mouth.r * k } : null;
}

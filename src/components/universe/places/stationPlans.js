// The generated stations as plans: each family's and archetype's own
// structure, put together in code from stationParts.js's parts (a kit, the
// docks' design's part B), in place of the one generated model each wore
// ([the decision](docs/decisions/2026-12-14-a-generated-station-is-built-from-a-kit.md)).
// Pure: lib/three/hull's builder makes numbers, stationLook.js makes meshes
// of them.
//
// PLANS: { [model]: (hull) → { mouth, rocks } }, the model's names stationKit.js's ('st-own-mining'): the
//   universe's own eight here, the weathered six (stationPlansWeathered.js) and the Curve's six (stationPlansCurve.js)
// planned(model) → whether the model has a plan (one without wears its old model still)
// buildStation(model, { detail }) → { slots, rocks, mouth, triangles, scale }
//   in the frame the map draws a station in: centred on its box, its longest side 1.
//   slots: { [slot]: { position, normal, uv, color } } (lib/three/hull/build.js's);
//   rocks: [{ at, r, seed }] (lib/three/stone.js's stone, r its radius: its lumps reach 1.37 of it);
//   mouth: { at, face, r }, the hangar's; scale: the map's frame over the plan's own units. The frame
//   is the whole plan's, whatever the detail, so every cut of a station lies in one place
// planMouth(model) → its mouth, worked out once from the plan's bounds, nothing made
// TILE: how many of a station's own units one repeat of its plating covers

import { createHull } from "../../../lib/three/hull/build";
import { CURVE } from "./stationPlansCurve";
import { WEATHERED } from "./stationPlansWeathered";
import { WRECK_SHIPS } from "./shipWrecks";
import {
  LIGHT,
  PAINT,
  approach,
  cargoRack,
  dish,
  drum,
  flood,
  furnace,
  greenhouse,
  habBlock,
  mast,
  navLight,
  pipe,
  pod,
  radiator,
  ringHab,
  solarWing,
  spire,
  strut,
  tank,
  truss,
  turret,
} from "./stationParts";
import { hangarBay } from "./stationHangars";

export const TILE = 26;

// The universe's own mining station: a hangar and its habs on legs driven into a rock, cargo
// racked beside it, tanks and a pipe down to the diggings, floods on the rock.
function ownMining(h) {
  const rock = { at: [3, -32, -5], r: 23, seed: 4242 }; // (its lumps reach 1.37 of that: clear of the hangar's floor)
  h.claim(rock.at, rock.r * 1.37);
  // the hangar, its mouth looking down +z
  let mouth = null;
  h.at(
    [0, 9, 20],
    null,
    (q) =>
      (mouth = hangarBay(q, "mining", { w: 20, hgt: 9, depth: 24, wall: 3 })),
  );
  h.at([0, 3.2, 20.5], null, (q) => approach(q, 17, 11));
  // radiators off the back of the command hab, one a side, canted
  h.at([10, 23.5, -6], [0.25, -0.5, 0], (q) => radiator(q, 15, 7));
  h.at([-16, 23.5, -6], [0.25, Math.PI + 0.5, 0], (q) => radiator(q, 13, 7));
  // the command hab over it, and a wing beside it
  h.at([-3, 23.2, 2], null, (q) =>
    habBlock(q, [26, 13, 20], { paint: PAINT.white }),
  );
  h.at([-21, 9.5, 4], null, (q) =>
    habBlock(q, [10, 14, 22], {
      paint: PAINT.bone,
      accent: PAINT.amber,
      windowsOn: ["-x", "+z"],
    }),
  );
  h.at([-3, 30.2, 2], null, (q) =>
    q.box("plating", [18, 1.2, 14], { bevel: 0.3, color: PAINT.graphite }),
  );
  // on the roof: a mast, a dish on its yoke, a pair of small tanks
  h.at([-11, 30.8, -3], null, (q) => mast(q, 9, { r: 1 }));
  h.at([4, 31.2, 0], [0.5, 0.4, 0.2], (q) => dish(q, 4.6));
  h.at([6.5, 31.6, 7], [Math.PI / 2, 0, 0], (q) => tank(q, 1.1, 4.4));
  // the ore tanks on the wing, a pipe from them down to the diggings
  for (const x of [-23.6, -18.4])
    h.at([x, 19.2, 4], [Math.PI / 2, 0, 0], (q) =>
      tank(q, 2.3, 13, { color: PAINT.bone }),
    );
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
    q.cyl("dark", 2.4, 3, { seg: 16, color: PAINT.graphite });
    q.at([0, 1.9, 0], null, (m) =>
      m.cyl("worn", 1.5, 1.4, { seg: 14, color: PAINT.amber }),
    );
  });
  // the cargo, racked on the hangar's other side
  h.at([18.6, 9.6, 6], null, (q) => cargoRack(q, [2, 4, 3]));
  h.at([27.6, 7.9, 6], null, (q) => cargoRack(q, [2, 3, 3]));
  // machinery under the hangar, and the legs down into the rock
  h.at([0, 0.2, 6], null, (q) =>
    q.box("dark", [20, 3, 18], { bevel: 0.5, color: PAINT.graphite }),
  );
  h.fine((f) => {
    for (const x of [-7, 0, 7])
      f.at([x, -1.6, 6], [0, 0, Math.PI / 2], (q) =>
        q.cyl("worn", 1, 16, { seg: 12, color: PAINT.steel }),
      );
  });
  h.at([0, -7, 4], null, (q) =>
    q.cyl("dark", 5, 14, { seg: 20, color: PAINT.graphite, bevel: 0.6 }),
  );
  for (const y of [-3, -7, -11])
    h.at([0, y, 4], null, (q) =>
      q.ring("worn", 5.3, 0.8, 0.9, { seg: 24, color: PAINT.steel }),
    );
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

const HALF = Math.PI / 2;

// The universe's own bastion: an armoured wheel with turrets round its rim, a command tower on its hub, its
// hangar through the rim.
function ownMilitary(h) {
  const paint = PAINT.steel;
  ringHab(h, 34, 9, 9, {
    paint,
    accent: PAINT.red,
    spokes: 4,
    hub: 8,
    lit: 0.45,
  });
  // the hub and its tower
  drum(h, 8.5, 15, { paint, accent: PAINT.red, cols: 10 });
  h.at([0, 13.5, 0], null, (q) =>
    drum(q, 5, 12, {
      paint: PAINT.graphite,
      accent: PAINT.red,
      cols: 8,
      belt: 0.3,
    }),
  );
  h.at([0, 19.6, 0], null, (q) =>
    q.cyl("worn", 6.2, 0.8, { seg: 24, color: PAINT.steel }),
  );
  h.at([0, 20, 0], null, (q) => spire(q, 13, 1.6, { paint: PAINT.steel }));
  h.at([3.4, 20.2, -2.5], [0.3, 0.8, 0], (q) =>
    dish(q, 2.6, { color: PAINT.steel }),
  );
  h.at([0, -9.5, 0], null, (q) =>
    q.cyl("dark", 6, 4, { seg: 24, color: PAINT.graphite, r2: 8 }),
  );
  // turrets round the rim, over and under
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.52;
    if (Math.cos(a) > 0.6) continue; // (none over the hangar)
    for (const s of [-1, 1])
      h.at(
        [Math.sin(a) * 34, s * 4.6, Math.cos(a) * 34],
        [s < 0 ? Math.PI : 0, s < 0 ? -a : a, 0],
        (q) => turret(q, 2.2),
      );
  }
  // the hangar through the rim, its mouth out past it
  let mouth = null;
  h.at(
    [0, 0, 46],
    null,
    (q) =>
      (mouth = hangarBay(q, "military", {
        w: 20,
        hgt: 9,
        depth: 22,
        wall: 3,
        paint,
        accent: PAINT.red,
      })),
  );
  h.at([0, -5.8, 46.5], null, (q) => approach(q, 17, 9, { light: LIGHT.red }));
  for (const s of [-1, 1]) {
    h.at([s * 12.6, 7.6, 45], null, (q) =>
      navLight(q, s < 0 ? LIGHT.red : LIGHT.green),
    );
    h.at([s * 38.6, 0, 0], [0, 0, -s * HALF], (q) => navLight(q, LIGHT.white));
  }
  h.at([0, 0, -38.6], [-HALF, 0, 0], (q) => navLight(q, LIGHT.white));
  return { mouth };
}

// The universe's own foundry: a long spindle through a furnace, radiators fanned round it, plate stacked on a
// gantry, its hangar at one end.
function ownIndustry(h) {
  // the spindle along x: two drums either side of the furnace
  h.at([-21, 0, 0], [0, 0, HALF], (q) =>
    drum(q, 5.5, 24, { paint: PAINT.bone, accent: PAINT.amber, cols: 10 }),
  );
  h.at([17, 0, 0], [0, 0, HALF], (q) =>
    drum(q, 5.5, 16, { paint: PAINT.bone, accent: PAINT.amber, cols: 10 }),
  );
  h.at([0, 0, 0], [0, 0, HALF], (q) => furnace(q, 8.5, 17));
  // radiators fanned round the furnace's two ends
  for (const x of [-10.5, 10.5])
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + (x > 0 ? 0.52 : 0);
      h.at(
        [x, Math.sin(a) * 5.6, Math.cos(a) * 5.6],
        [-a + HALF, 0, HALF],
        (q) => radiator(q, 17, 6.5),
      );
    }
  // the gantry: a truss over the long drum, a crane beam, plate stacked under it
  h.at([-22, 10.5, 0], null, (q) => truss(q, 26, 1.5));
  for (const x of [-33, -11])
    for (const z of [-1.5, 1.5])
      h.beam("worn", [x, 5.4, z], [x, 9, z], 0.3, {
        square: true,
        color: PAINT.steel,
      });
  h.at([-22, 12.6, 0], null, (q) =>
    q.box("worn", [3, 1.4, 9], { bevel: 0.2, color: PAINT.amber }),
  );
  h.beam("dark", [-22, 12, 3.5], [-22, 6.5, 6.5], 0.12, {
    seg: 6,
    color: PAINT.steel,
  });
  for (let i = 0; i < 5; i++)
    h.at(
      [-22 + (h.rand() - 0.5) * 2, -6.2 - i * 0.55, 0.5 + (h.rand() - 0.5)],
      [0, (h.rand() - 0.5) * 0.3, 0],
      (q) =>
        q.box("worn", [12 - i, 0.4, 7], { bevel: 0.06, color: PAINT.steel }),
    );
  h.at([-22, -5.7, 0.5], null, (q) =>
    q.box("dark", [13, 0.5, 8], { bevel: 0.1, color: PAINT.graphite }),
  );
  // tanks slung under the short drum
  for (const z of [-3, 3])
    h.at([17, -7, z], [0, 0, HALF], (q) =>
      tank(q, 2.2, 11, { color: PAINT.bone }),
    );
  // the hangar at the long drum's end, looking down −x
  let mouth = null;
  h.at(
    [-60, 0, 0],
    [0, -HALF, 0],
    (q) =>
      (mouth = hangarBay(q, "industry", {
        w: 20,
        hgt: 9,
        depth: 24,
        wall: 3,
        paint: PAINT.bone,
        accent: PAINT.amber,
      })),
  );
  h.at([-60.5, -5.8, 0], [0, -HALF, 0], (q) =>
    approach(q, 17, 9, { light: LIGHT.amber }),
  );
  h.at([-46, 8, 0], null, (q) => mast(q, 8, { r: 0.9 }));
  h.at([26, 0, 0], [0, 0, -HALF], (q) => navLight(q, LIGHT.white, 0.5));
  for (const s of [-1, 1])
    h.at([-59, 7.6, s * 12.6], null, (q) =>
      navLight(q, s < 0 ? LIGHT.red : LIGHT.green),
    );
  return { mouth };
}

// The universe's own farm: three fat habs round a core, greenhouses out either side lit green, a mirror on an arm
// to throw the star's light on them, its hangar in front.
function ownFarming(h) {
  h.at([0, 2, -6], null, (q) =>
    q.cyl("worn", 3, 34, { seg: 20, color: PAINT.steel }),
  );
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI;
    h.at(
      [Math.sin(a) * 11, 2 + (i - 1) * 3, -6 + Math.cos(a) * 11],
      null,
      (q) =>
        drum(q, 8, 20, {
          paint: PAINT.white,
          accent: PAINT.teal,
          light: LIGHT.window,
          cols: 10,
        }),
    );
    h.beam(
      "worn",
      [0, 2 + (i - 1) * 3, -6],
      [Math.sin(a) * 5, 2 + (i - 1) * 3, -6 + Math.cos(a) * 5],
      1.2,
      { square: true, color: PAINT.steel },
    );
  }
  // the greenhouses, out along x either side, two a side
  for (const s of [-1, 1])
    for (const y of [-4, 9]) {
      h.at([s * 32, y, -6], null, (q) => greenhouse(q, 26, 4.6));
      h.beam("worn", [s * 8, y - 1, -6], [s * 19, y - 1, -6], 0.8, {
        square: true,
        color: PAINT.steel,
      });
    }
  // the mirror on its arm, over it all
  h.beam("worn", [0, 19, -6], [0, 30, -14], 0.5, {
    square: true,
    color: PAINT.steel,
  });
  h.at([0, 31, -15], [-0.9, 0, 0], (q) => dish(q, 11, { color: PAINT.white }));
  // water tanks under the core
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    h.at([Math.sin(a) * 4.4, -17, -6 + Math.cos(a) * 4.4], null, (q) =>
      tank(q, 2.4, 6, { color: PAINT.bone }),
    );
  }
  let mouth = null;
  h.at(
    [0, 2, 30],
    null,
    (q) =>
      (mouth = hangarBay(q, "farming", {
        w: 20,
        hgt: 9,
        depth: 22,
        wall: 3,
        paint: PAINT.white,
        accent: PAINT.teal,
      })),
  );
  h.at([0, -3.8, 30.5], null, (q) =>
    approach(q, 17, 9, { light: LIGHT.green }),
  );
  for (const s of [-1, 1]) {
    h.at([s * 12.6, 9.6, 29], null, (q) =>
      navLight(q, s < 0 ? LIGHT.red : LIGHT.green),
    );
    h.at([s * 45.4, 9, -6], [0, 0, -s * HALF], (q) => navLight(q, LIGHT.white));
  }
  return { mouth };
}

// The universe's own observatory: a sensor spire over a lab block, a dish on its yoke, lab pods round its foot,
// solar wings out either side, its hangar under the labs.
function ownResearch(h) {
  h.at([0, 6, 0], null, (q) =>
    habBlock(q, [22, 10, 22], {
      paint: PAINT.white,
      accent: PAINT.navy,
      light: LIGHT.cool,
    }),
  );
  h.at([0, 11.4, 0], null, (q) =>
    q.cyl("worn", 6.4, 1.2, { seg: 28, color: PAINT.steel }),
  );
  h.at([0, 12, 0], null, (q) => spire(q, 38, 4.6, { paint: PAINT.white }));
  h.at([-9, 22, -4], [0.2, -0.9, 0.5], (q) => dish(q, 7.5));
  h.beam("worn", [-3.5, 16, -2], [-8, 20.4, -3.6], 0.5, {
    square: true,
    color: PAINT.steel,
  });
  // lab pods round the block, on stubs
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.6;
    const [x, z] = [Math.sin(a) * 18, Math.cos(a) * 18];
    if (z > 12) continue; // (the hangar's side is kept clear)
    h.at([x, 5 + (i % 2) * 3, z], null, (q) =>
      pod(q, 3.2, 8, { paint: i % 2 ? PAINT.bone : PAINT.white }),
    );
    h.beam(
      "worn",
      [Math.sin(a) * 11, 5 + (i % 2) * 3, Math.cos(a) * 11],
      [Math.sin(a) * 15, 5 + (i % 2) * 3, Math.cos(a) * 15],
      0.9,
      { square: true, color: PAINT.steel },
    );
  }
  for (const s of [-1, 1])
    h.at([s * 11, 9, -3], [s * 0.95, s < 0 ? Math.PI : 0, 0], (q) =>
      solarWing(q, 30, 10),
    );
  let mouth = null;
  h.at(
    [0, -6.6, 13],
    null,
    (q) =>
      (mouth = hangarBay(q, "research", {
        w: 20,
        hgt: 9,
        depth: 24,
        wall: 3,
        paint: PAINT.white,
        accent: PAINT.navy,
        strip: LIGHT.strip,
      })),
  );
  h.at([0, -12.4, 13.5], null, (q) =>
    approach(q, 17, 9, { light: LIGHT.cool }),
  );
  h.at([0, -15.6, 1], null, (q) =>
    q.box("dark", [16, 3, 16], { bevel: 0.5, color: PAINT.graphite }),
  );
  for (const s of [-1, 1]) {
    h.at([s * 12.6, 1, 12], null, (q) =>
      navLight(q, s < 0 ? LIGHT.red : LIGHT.green),
    );
    h.at([s * 41.4, 9, -3], [0, 0, -s * HALF], (q) => navLight(q, LIGHT.white));
  }
  return { mouth };
}

// The universe's own trading post: mismatched habs bolted along an open truss, a lit wheel of stalls round its
// middle, cargo racked along it, its hangar at one end.
function ownFrontier(h) {
  truss(h, 84, 2.4, { chord: 0.26 });
  // the stalls: a small wheel round the truss, its rim all windows and signs
  h.at([4, 0, 0], [0, 0, HALF], (q) => {
    ringHab(q, 15, 4, 4.4, {
      paint: PAINT.bone,
      accent: PAINT.amber,
      spokes: 6,
      hub: 2.6,
      lit: 0.85,
      light: LIGHT.window,
    });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const c = [LIGHT.amber, LIGHT.grow, LIGHT.cool, LIGHT.red][i % 4];
      q.at([Math.sin(a) * 17.4, 2.6, Math.cos(a) * 17.4], [0, a, 0], (m) =>
        m.box("glow", [2.2, 0.7, 0.12], {
          bevel: 0,
          color: c.map((v) => v * 0.5),
        }),
      );
    }
  });
  // the habs, none like the next
  h.at([-20, 6.6, 0], null, (q) =>
    habBlock(q, [15, 8.4, 11], { paint: PAINT.white, accent: PAINT.teal }),
  );
  h.at([-22, -7.4, 1], [0, 0.2, 0], (q) =>
    habBlock(q, [11, 10, 9], {
      paint: PAINT.olive,
      accent: PAINT.amber,
      windowsOn: ["+z", "-z"],
    }),
  );
  h.at([25, 7.5, 0], [HALF, 0, 0], (q) =>
    drum(q, 5, 15, { paint: PAINT.bone, accent: PAINT.red, cols: 8 }),
  );
  h.at([24, -6.6, 0], null, (q) =>
    habBlock(q, [12, 8, 10], {
      paint: PAINT.steel,
      accent: PAINT.navy,
      windowsOn: ["+z", "+x"],
    }),
  );
  for (const z of [-2.4, 2.4])
    h.at([-36, 5, z], [0, 0, HALF], (q) =>
      tank(q, 2, 9, { color: PAINT.bone }),
    );
  h.at([36, 0.6, 7.6], null, (q) => cargoRack(q, [2, 3, 2]));
  h.at([36, 0.6, -7.6], null, (q) => cargoRack(q, [2, 2, 2]));
  h.at([-20, 10.8, -2], null, (q) => mast(q, 10, { r: 1 }));
  h.at([-15, 11.2, 2], [0.4, 0.3, 0], (q) => dish(q, 2.6));
  h.at([24, 13, 0], null, (q) => mast(q, 7, { r: 0.8, light: LIGHT.white }));
  let mouth = null;
  h.at([42, 0, 0], [0, HALF, 0], (q) =>
    q.at(
      [0, 0, 27],
      null,
      (m) =>
        (mouth = hangarBay(m, "frontier", {
          w: 20,
          hgt: 9,
          depth: 22,
          wall: 3,
          paint: PAINT.bone,
          accent: PAINT.amber,
        })),
    ),
  );
  h.at([69.5, -5.8, 0], [0, HALF, 0], (q) =>
    approach(q, 17, 9, { light: LIGHT.amber }),
  );
  for (const s of [-1, 1])
    h.at([68, 7.6, s * 12.6], null, (q) =>
      navLight(q, s < 0 ? LIGHT.green : LIGHT.red),
    );
  h.at([-42.6, 0, 0], [0, 0, HALF], (q) => navLight(q, LIGHT.white, 0.5));
  return { mouth };
}

// The universe's own pirate haven: a dark rock with a hangar sunk in its side, platforms and gantries built on
// it, scrap welded on, red lamps.
function ownHaven(h) {
  const rock = { at: [0, -2, -16], r: 25, seed: 7373 };
  h.claim(rock.at, rock.r * 1.37);
  const paint = PAINT.graphite;
  let mouth = null;
  h.at(
    [0, 0, 29],
    null,
    (q) =>
      (mouth = hangarBay(q, "haven", {
        w: 20,
        hgt: 9,
        depth: 24,
        wall: 3,
        paint,
        accent: PAINT.red,
        strip: LIGHT.amber,
      })),
  );
  h.at([0, -5.8, 29.5], null, (q) => approach(q, 17, 8, { light: LIGHT.red }));
  // platforms built out from the rock, on braces, each with its clutter
  for (const [x, y, w, d] of [
    [-22, 7, 14, 12],
    [22, -6, 13, 11],
    [19, 12, 10, 9],
  ]) {
    h.at([x, y, 13], null, (q) => {
      q.box("worn", [w, 0.7, d], { bevel: 0.12, color: PAINT.rust });
      for (const s of [-1, 1])
        q.beam(
          "dark",
          [(s * w) / 2.4, -0.3, d / 2 - 1],
          [(s * w) / 3.4, -7, -d / 2 - 5],
          0.3,
          { seg: 6, color: PAINT.steel },
        );
      q.at([w * 0.2, 2.4, -d * 0.1], null, (m) =>
        habBlock(m, [w * 0.5, 4, d * 0.55], {
          paint: h.rand() < 0.5 ? PAINT.olive : PAINT.rust,
          accent: PAINT.red,
          plate: 2,
          light: LIGHT.amber,
        }),
      );
      q.at([-w * 0.3, 0.9, d * 0.25], null, (m) =>
        m.box("worn", [2.2, 1.6, 2.2], { bevel: 0.12, color: PAINT.steel }),
      );
      q.at([w * 0.42, 0.5, d * 0.42], null, (m) => navLight(m, LIGHT.red));
    });
  }
  // a docking clamp and a crane on the hangar's roof, scrap plates welded on its sides
  h.at([0, 7.8, 20], null, (q) => truss(q, 30, 1.2));
  h.at([-14, 7.8, 20], null, (q) => mast(q, 12, { r: 1, light: LIGHT.red }));
  h.at([13, 8.6, 20], [0, 0.4, 0], (q) =>
    q.box("worn", [5, 2.6, 4], { bevel: 0.2, color: PAINT.rust }),
  );
  h.fine((f) => {
    for (let i = 0; i < 9; i++) {
      const s = i % 2 ? 1 : -1;
      f.at(
        [s * 13.2, -5 + f.rand() * 10, 8 + f.rand() * 18],
        [f.rand() * 0.2, s * HALF, (f.rand() - 0.5) * 0.5],
        (q) =>
          q.box("worn", [2 + f.rand() * 4, 2 + f.rand() * 3, 0.2], {
            bevel: 0.04,
            color: [PAINT.rust, PAINT.steel, PAINT.olive][i % 3],
          }),
      );
    }
  });
  for (const s of [-1, 1])
    h.at([s * 12.6, 7.6, 28], null, (q) => navLight(q, LIGHT.red));
  h.at([-26, -14, 10], null, (q) =>
    flood(q, 5, [0.5, 0.6, 0.3], { light: LIGHT.amber }),
  );
  return { mouth, rocks: [rock] };
}

// The universe's own graveyard station: the hulks of old ships welded round a core, scaffolds bridging them,
// a salvage crane, a few lit windows, its hangar a patched shed on one side.
function ownGrave(h) {
  h.at([0, 0, -4], null, (q) =>
    drum(q, 6, 28, {
      paint: PAINT.bone,
      accent: PAINT.rust,
      cols: 8,
      belt: 0.16,
    }),
  );
  // (the hulks are ships one can name, the wreck field's own, places/shipWrecks.js: a frigate snapped in two, a
  // freighter whose spine broke, a gunship's bow, another frigate; each drawn its length off the plan's)
  const hulks = [
    [[-22, 8, -8], [0.2, 0.5, 0.35], 34, WRECK_SHIPS.frigate, 64],
    [[22, -6, -10], [-0.3, 2.6, -0.2], 30, WRECK_SHIPS.freighter, 60],
    [[4, 16, -22], [0.5, 1.5, 0.9], 26, WRECK_SHIPS.gunship, 62],
    [[-8, -16, -18], [1.2, 0.3, -0.5], 28, WRECK_SHIPS.frigate, 64],
  ];
  for (const [at, rot, len, ship, long] of hulks) {
    h.at(at, rot, (q) => ship(q), len / long);
    // a scaffold from the core to each hulk
    h.beam(
      "dark",
      [0, at[1] * 0.4, -4],
      [at[0] * 0.7, at[1] * 0.8, at[2] * 0.8 - 1],
      0.5,
      { square: true, color: PAINT.steel },
    );
    h.fine((f) =>
      f.beam(
        "dark",
        [0, at[1] * 0.4 + 4, -4],
        [at[0] * 0.75, at[1] * 0.7, at[2] * 0.9],
        0.16,
        { seg: 6, color: PAINT.steel },
      ),
    );
  }
  // the salvage crane on the core's head, a cut plate in its grab
  h.at([0, 14.4, -4], null, (q) => mast(q, 12, { r: 1.3, light: LIGHT.amber }));
  h.beam("worn", [0, 25, -4], [16, 27, 6], 0.4, {
    square: true,
    color: PAINT.amber,
  });
  h.beam("dark", [16, 27, 6], [16, 20, 6], 0.08, {
    seg: 5,
    color: PAINT.steel,
  });
  h.at([16, 19.6, 6], [0.2, 0.5, 0.1], (q) =>
    q.box("worn", [6, 0.3, 4], { bevel: 0.05, color: PAINT.steel }),
  );
  let mouth = null;
  h.at(
    [0, -2, 30],
    null,
    (q) =>
      (mouth = hangarBay(q, "grave", {
        w: 20,
        hgt: 9,
        depth: 24,
        wall: 3,
        paint: PAINT.olive,
        accent: PAINT.rust,
        strip: LIGHT.amber,
      })),
  );
  h.at([0, -7.8, 30.5], null, (q) =>
    approach(q, 17, 8, { light: LIGHT.amber }),
  );
  for (const s of [-1, 1])
    h.at([s * 12.6, 5.6, 29], null, (q) =>
      navLight(q, s < 0 ? LIGHT.red : LIGHT.green),
    );
  h.at([10, -9.5, 12], null, (q) =>
    cargoRack(q, [1, 2, 2], { colors: [PAINT.rust, PAINT.steel, PAINT.olive] }),
  );
  return { mouth };
}

export const PLANS = Object.freeze({
  "st-own-mining": ownMining,
  "st-own-industry": ownIndustry,
  "st-own-farming": ownFarming,
  "st-own-research": ownResearch,
  "st-own-military": ownMilitary,
  "st-own-frontier": ownFrontier,
  "st-own-haven": ownHaven,
  "st-own-grave": ownGrave,
  ...WEATHERED,
  ...CURVE,
});
export const planned = (model) => Object.hasOwn(PLANS, model);

// A model's frame: the middle of its box and what fits its longest side to 1, from the whole plan (detail 1), so a
// lighter cut of it, which leaves its small parts out, is laid in the same place at the same size.
const frames = new Map();
function frameOf(model) {
  if (!frames.has(model)) {
    const hull = createHull({
      detail: 1,
      texel: 1 / TILE,
      seed: model,
      dry: true,
    });
    const { mouth } = PLANS[model](hull);
    const { bounds } = hull.done();
    const size = [0, 1, 2].map((i) => bounds.max[i] - bounds.min[i]);
    frames.set(model, {
      k: 1 / Math.max(...size),
      mid: [0, 1, 2].map((i) => (bounds.max[i] + bounds.min[i]) / 2),
      mouth,
    });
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
  const fit = (p) => [
    (p[0] - mid[0]) * k,
    (p[1] - mid[1]) * k,
    (p[2] - mid[2]) * k,
  ];
  for (const s of Object.values(slots))
    for (let i = 0; i < s.position.length; i += 3)
      for (let j = 0; j < 3; j++)
        s.position[i + j] = (s.position[i + j] - mid[j]) * k;
  return {
    slots,
    rocks: rocks.map((r) => ({ at: fit(r.at), r: r.r * k, seed: r.seed })),
    mouth: mouth
      ? { at: fit(mouth.at), face: mouth.face, r: mouth.r * k }
      : null,
    triangles,
    scale: k,
  };
}

// (a model's mouth in the map's frame, from its plan run for its bounds alone: nothing is made)
export function planMouth(model) {
  if (!PLANS[model]) return null;
  const { k, mid, mouth } = frameOf(model);
  return mouth
    ? {
        at: [
          (mouth.at[0] - mid[0]) * k,
          (mouth.at[1] - mid[1]) * k,
          (mouth.at[2] - mid[2]) * k,
        ],
        face: mouth.face,
        r: mouth.r * k,
      }
    : null;
}

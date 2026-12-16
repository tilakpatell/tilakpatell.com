// The weathered stations' plans (the Star Wars and Maelstrom areas' family, `sw`): worked, patched and
// run with rust, dark steel under amber lamps, every one of them built and rebuilt by whoever held it last.
// Each from stationParts.js's parts on lib/three/hull's builder, as stationPlans.js's own; pure.
//
// WEATHERED: { [model]: (hull) → { mouth, rocks } } (stationPlans.js's PLANS takes them in)
// rustPatch(h, w, hgt, opts)   a face of plates run with rust, w by hgt looking down +z, a few gone
// dome(h, r, { slot, color, ribs, glass, shell, rings })   a dome on y 0: its shell (or none: a lattice), ribs
//   down it, rings round it, a band of glass

import {
  LIGHT,
  PAINT,
  approach,
  cargoRack,
  dish,
  drum,
  flood,
  greenhouse,
  habBlock,
  mast,
  navLight,
  pipe,
  radiator,
  ringHab,
  spire,
  tank,
  truss,
  turret,
} from "./stationParts";
import { hangarBay } from "./stationHangars";
import { engines, prow, section } from "./shipWrecks";

const HALF = Math.PI / 2;
const TAU = Math.PI * 2;
const times = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const GREY = times(PAINT.steel, 0.72); // (a worked grey, darker than the universe's own white)

// Plates run with rust over a face, w by hgt looking down +z; one or two gone to the dark under them.
export function rustPatch(
  h,
  w,
  hgt,
  { color = PAINT.rust, holes = 0.12 } = {},
) {
  h.box("dark", [w, hgt, 0.2], { bevel: 0.05, color: PAINT.dark });
  const cols = Math.max(1, Math.round(w / 3.4));
  const rows = Math.max(1, Math.round(hgt / 3.4));
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      if (h.rand() < holes) continue;
      const t = 0.7 + h.rand() * 0.5;
      h.at(
        [
          -w / 2 + (w * (i + 0.5)) / cols,
          -hgt / 2 + (hgt * (j + 0.5)) / rows,
          0.15 + h.rand() * 0.06,
        ],
        null,
        (q) =>
          q.box("rust", [w / cols - 0.18, hgt / rows - 0.18, 0.14], {
            bevel: 0.05,
            color: times(color, t),
          }),
      );
    }
}

// A dome on y 0 of radius r: a shell turned from a quarter circle, ribs down it, and glass in a band of it.
export function dome(
  h,
  r,
  {
    slot = "plating",
    color = PAINT.white,
    ribs = 8,
    glass = false,
    shell = true,
    rings = 0,
  } = {},
) {
  const arc = [];
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * HALF;
    arc.push([Math.max(r * 0.02, r * Math.cos(a)), r * Math.sin(a)]);
  }
  if (shell) h.lathe(slot, arc, { seg: 28, color, soft: true });
  // (rings round it: with no shell, a lattice one sees in through)
  for (let i = 1; i <= rings; i++) {
    const b = (i / (rings + 1)) * HALF;
    h.at([0, Math.sin(b) * r, 0], null, (q) =>
      q.ring(
        "dark",
        Math.cos(b) * r,
        Math.max(0.2, r * 0.03),
        Math.max(0.2, r * 0.03),
        { seg: 28, color: shell ? PAINT.graphite : color },
      ),
    );
  }
  for (let k = 0; k < ribs; k++) {
    const a = (k / ribs) * TAU;
    for (let i = 0; i < 4; i++) {
      const [a0, a1] = [(i / 4) * HALF * 0.95, ((i + 1) / 4) * HALF * 0.95];
      const p = (b) => [
        Math.sin(a) * Math.cos(b) * (r + 0.15),
        Math.sin(b) * (r + 0.15),
        Math.cos(a) * Math.cos(b) * (r + 0.15),
      ];
      h.beam("dark", p(a0), p(a1), Math.max(0.12, r * 0.025), {
        square: true,
        color: shell ? PAINT.graphite : color,
      });
    }
  }
  if (glass) {
    // (a band of glass round its shoulder, lit from within)
    h.at([0, r * 0.32, 0], null, (q) =>
      q.ring("pane", r * 0.96, 0.3, r * 0.22, {
        seg: 28,
        color: [0.03, 0.035, 0.04],
      }),
    );
  }
  h.ring("dark", r, 0.6, 0.6, { seg: 28, color: PAINT.graphite });
}

// Rust laid over the top of a ring of radius R and width w (at y), in patches round it, a gap at its hangar.
function rustRing(h, R, w, y, { n = 14, skip = 0.55 } = {}) {
  for (let i = 0; i < n; i++) {
    const a = ((i + h.rand() * 0.4) / n) * TAU;
    if (Math.cos(a) > 1 - skip * 0.2 && Math.abs(Math.sin(a)) < 0.25) continue; // (none over the hangar)
    if (h.rand() < 0.3) continue;
    h.at([Math.sin(a) * R, y, Math.cos(a) * R], [-HALF, a, 0], (q) =>
      rustPatch(q, ((TAU * R) / n) * (0.5 + h.rand() * 0.4), w * 0.8, {
        holes: 0.08,
      }),
    );
  }
}

// The hangar every weathered station has: a bay in a rusted shell fitted out for its `kind` (stationHangars.js), amber strips, its approach.
function hangar(h, at, rot, { paint = GREY, kind } = {}) {
  let mouth = null;
  h.at(at, rot, (q) => {
    mouth = hangarBay(q, kind, {
      w: 20,
      hgt: 9,
      depth: 22,
      wall: 3,
      paint,
      accent: PAINT.rust,
      strip: LIGHT.amber,
    });
    q.at([0, -5.8, 0.5], null, (m) =>
      approach(m, 17, 9, { light: LIGHT.amber }),
    );
    for (const s of [-1, 1])
      q.at([s * 12.6, 7.6, -1], null, (m) =>
        navLight(m, s < 0 ? LIGHT.red : LIGHT.green),
      );
    // (rust round its mouth: the shell's face patched)
    q.fine((f) => {
      for (const s of [-1, 1])
        f.at([s * 11.6, 0, 0.12], null, (m) =>
          rustPatch(m, 2.6, 12, { holes: 0.2 }),
        );
    });
  });
  return mouth;
}

// A mining ring: a wheel of rusted modules round a hub, asteroids chained into its rim, ore tanks and a
// crane on it, its hangar through the rim.
function swMining(h) {
  ringHab(h, 36, 8, 7, {
    paint: GREY,
    accent: PAINT.rust,
    spokes: 4,
    hub: 6,
    light: LIGHT.amber,
    lit: 0.45,
  });
  drum(h, 6, 12, { paint: GREY, accent: PAINT.rust, light: LIGHT.amber });
  rustRing(h, 36, 8, 3.6);
  const rocks = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.4;
    const [x, z] = [Math.sin(a) * 36, Math.cos(a) * 36];
    if (z > 26) continue; // (the hangar's side kept clear)
    if (i % 3 === 0) {
      // an asteroid chained into the rim, cradled in a frame
      const at = [Math.sin(a) * 41, i % 2 ? 4 : -3, Math.cos(a) * 41];
      rocks.push({ at, r: 5.5, seed: 9100 + i });
      h.claim(at, 5.5 * 1.37);
      for (const s of [-1, 1])
        h.beam("dark", [x, s * 3, z], [at[0], at[1] + s * 4, at[2]], 0.35, {
          seg: 6,
          color: PAINT.graphite,
        });
    } else {
      // a module on the rim: a block of rusted plates, a tank or two
      h.at([Math.sin(a) * 36, 5.6, Math.cos(a) * 36], [0, a, 0], (q) => {
        q.box("plating", [9, 4, 6], { bevel: 0.4, color: GREY });
        q.at([0, 0, 3.1], null, (m) => rustPatch(m, 8, 3.4));
        q.at([2.6, 3.4, 0], [HALF, 0, 0], (m) =>
          tank(m, 1.2, 5, { color: PAINT.bone }),
        );
      });
    }
  }
  // the crane on the hub, and the ore chutes down it
  h.at([0, 6, 0], null, (q) => mast(q, 14, { r: 1.2, light: LIGHT.amber }));
  h.beam("worn", [0, 19, 0], [14, 20, -8], 0.45, {
    square: true,
    color: PAINT.amber,
  });
  h.beam("dark", [14, 20, -8], [14, 12, -8], 0.08, {
    seg: 5,
    color: PAINT.steel,
  });
  for (const s of [-1, 1])
    pipe(
      h,
      [
        [s * 4, -6, 0],
        [s * 4, -10, s * 8],
        [s * 20, -6, s * 26],
      ],
      0.6,
      { color: PAINT.rust },
    );
  const mouth = hangar(h, [0, 0, 47], null, { kind: "mining" });
  h.at([-40, 0, -10], [0, 0, HALF], (q) => navLight(q, LIGHT.white));
  return { mouth, rocks };
}

// A yard: an open gantry frame round a hull half built, cranes on its rails, floods at its corners, its
// hangar at one end.
function swIndustry(h) {
  const [L, W, H] = [90, 26, 22];
  // the frame: four long chords and a square frame every twelve
  for (const [y, z] of [
    [-H / 2, -W / 2],
    [-H / 2, W / 2],
    [H / 2, W / 2],
    [H / 2, -W / 2],
  ])
    h.beam("worn", [-L / 2, y, z], [L / 2, y, z], 0.7, {
      square: true,
      color: GREY,
    });
  const n = Math.round(L / 12);
  for (let i = 0; i <= n; i++) {
    const x = -L / 2 + (L * i) / n;
    const c = [
      [x, -H / 2, -W / 2],
      [x, -H / 2, W / 2],
      [x, H / 2, W / 2],
      [x, H / 2, -W / 2],
    ];
    for (let k = 0; k < 4; k++)
      h.beam("worn", c[k], c[(k + 1) % 4], 0.45, {
        square: true,
        color: i % 2 ? PAINT.rust : GREY,
      });
    h.fine((f) =>
      f.beam("dark", c[0], c[2], 0.18, { seg: 5, color: PAINT.graphite }),
    );
  }
  // the hull on the slip, plated at its bow, its stern still open frames and decks
  h.at([-8, -1, 0], null, (q) => {
    q.at([-14, 0, 0], null, (p) => prow(p, 20, 12, 10, { paint: GREY }));
    section(q, 28, 12, 10, { paint: GREY, open: "+x", decks: 3, tear: 3 });
  });
  for (let i = 0; i < 5; i++)
    h.beam("dark", [16 + i * 5, -6, -6], [16 + i * 5, 6, 6], 0.3, {
      square: true,
      color: PAINT.graphite,
    });
  // the cranes on the top rails, each with its cab and a plate in its grab
  for (const x of [-20, 14]) {
    h.at([x, H / 2 + 1.4, 0], null, (q) =>
      q.box("worn", [4, 2, W + 2], { bevel: 0.2, color: PAINT.amber }),
    );
    h.at([x + 1, H / 2 + 3.4, W / 2 - 2], null, (q) =>
      q.box("plating", [3, 2.4, 3], { bevel: 0.3, color: GREY }),
    );
    h.beam("dark", [x, H / 2, 0], [x, 2, 0], 0.08, {
      seg: 5,
      color: PAINT.steel,
    });
  }
  h.at([14, 1.6, 0], [0.1, 0.2, 0], (q) => rustPatch(q, 7, 4.4));
  // floods on the frame's corners, looking in at the slip
  for (const [x, z] of [
    [-L / 2, -W / 2],
    [-L / 2, W / 2],
    [L / 2 - 12, -W / 2],
    [L / 2 - 12, W / 2],
  ])
    h.at([x, H / 2, z], null, (q) =>
      flood(q, 3, [x > 0 ? -0.5 : 0.5, -0.6, -Math.sign(z) * 0.6]),
    );
  // stores along its back, a tank farm under it
  h.at([0, -H / 2 - 5, -W / 2 + 6], null, (q) =>
    cargoRack(q, [4, 1, 1], { colors: [PAINT.rust, PAINT.steel, PAINT.olive] }),
  );
  for (const x of [-30, -22])
    h.at([x, -H / 2 - 4, 6], [0, 0, HALF], (q) =>
      tank(q, 2.6, 7, { color: PAINT.bone }),
    );
  const mouth = hangar(h, [L / 2 + 13, 0, 0], [0, HALF, 0], {
    kind: "industry",
  });
  return { mouth };
}

// An agri-freighter: a long hull, its back all greenhouses lit green, its bridge aft over the engines and
// its hangar in the bow.
function swFarming(h) {
  const [L, W, H] = [78, 16, 13];
  h.box("plating", [L, H, W], { bevel: 1.2, color: GREY });
  // the hull's sides patched with rust, its keel dark
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++)
      h.at(
        [-L / 2 + 9 + i * 19, (h.rand() - 0.5) * 3, s * (W / 2 + 0.05)],
        [0, s < 0 ? Math.PI : 0, 0],
        (q) => rustPatch(q, 14, 9),
      );
  h.at([0, -H / 2 - 0.6, 0], null, (q) =>
    q.box("dark", [L - 6, 1.2, W - 4], { bevel: 0.3, color: PAINT.graphite }),
  );
  // the greenhouses along its back, two rows
  for (const z of [-4, 4])
    h.at([-4, H / 2 + 0.3, z], null, (q) => greenhouse(q, L - 22, 3.2));
  // the bridge aft, high over it, and its engines
  h.at([-L / 2 + 8, H / 2 + 4, 0], null, (q) =>
    habBlock(q, [10, 7, 12], {
      paint: GREY,
      accent: PAINT.rust,
      light: LIGHT.amber,
      windowsOn: ["+x", "+z", "-z"],
    }),
  );
  h.at([-L / 2 + 6, H / 2 + 7.6, 0], null, (q) => mast(q, 6, { r: 0.7 }));
  h.at([-L / 2, 0, 0], [0, Math.PI, 0], (q) =>
    engines(q, W - 2, H - 2, { paint: GREY, bells: 3, len: 6 }),
  );
  // water tanks slung under it
  for (const x of [-16, 0, 16])
    for (const z of [-4.5, 4.5])
      h.at([x, -H / 2 - 3.4, z], [0, 0, HALF], (q) =>
        tank(q, 2, 10, { color: PAINT.bone }),
      );
  // the hangar in the bow
  const mouth = hangar(h, [L / 2 + 13, 0, 0], [0, HALF, 0], {
    kind: "farming",
  });
  return { mouth };
}

// A listening post: a squat drum of a lab, a great dish over it on a yoke, a dome of glass beside the
// dish, aerials, its hangar low in its side.
function swResearch(h) {
  h.at([0, -6, 0], null, (q) =>
    drum(q, 24, 20, {
      paint: GREY,
      accent: PAINT.rust,
      light: LIGHT.amber,
      cols: 30,
    }),
  );
  h.at([0, 4.2, 0], null, (q) =>
    q.cyl("plating", 23, 1.2, { seg: 40, color: times(GREY, 0.8), bevel: 0.3 }),
  );
  rustRing(h, 18, 8, 4.85, { n: 12 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3;
    if (Math.cos(a) > 0.5) continue;
    h.at([Math.sin(a) * 24.1, -6, Math.cos(a) * 24.1], [0, a, 0], (q) =>
      rustPatch(q, 8, 8),
    );
  }
  // the dish on its yoke, the dome of glass and the aerials
  h.at([-7, 5, -4], null, (q) =>
    q.cyl("dark", 3, 6, { seg: 16, color: PAINT.graphite }),
  );
  h.at([-7, 12, -4], [0.6, 0.5, 0], (q) => dish(q, 15, { color: PAINT.bone }));
  h.at([10, 4.8, 4], null, (q) => dome(q, 8, { color: GREY, glass: true }));
  for (const [x, z, t] of [
    [14, -10, 12],
    [-16, 9, 9],
  ])
    h.at([x, 4.8, z], null, (q) => mast(q, t, { r: 0.6 }));
  h.at([0, -17, 0], null, (q) =>
    q.cyl("dark", 12, 3, { seg: 28, r2: 16, color: PAINT.graphite }),
  );
  // the hangar low in its side
  const mouth = hangar(h, [0, -9, 34], null, { kind: "research" });
  return { mouth };
}

// A fort: an armoured block under a command tower, wings of radiators and guns out either side, its
// hangar under the tower.
function swMilitary(h) {
  h.at([0, 0, 0], null, (q) =>
    habBlock(q, [24, 18, 26], {
      paint: GREY,
      accent: PAINT.red,
      light: LIGHT.amber,
      windowsOn: ["-x", "+x", "-z"],
    }),
  );
  h.at([0, 13, -4], null, (q) =>
    drum(q, 6, 9, { paint: GREY, accent: PAINT.red, light: LIGHT.amber }),
  );
  h.at([0, 17.6, -4], null, (q) => spire(q, 12, 2.6, { paint: GREY }));
  for (const s of [-1, 1]) {
    // a wing: a truss out to the side, radiators fanned off it, a gun at its end
    h.at([s * 30, 0, -2], null, (q) =>
      truss(q, 36, 2, { chord: 0.4, color: GREY }),
    );
    for (let i = 0; i < 4; i++)
      h.at(
        [s * (16 + i * 7.5), 0, -2],
        [0, s < 0 ? Math.PI : 0, (i % 2 ? 1 : -1) * 0.2],
        (q) =>
          q.at([0, 0, 0], [HALF, 0, 0], (m) =>
            radiator(m, 6, 12, { panels: 2 }),
          ),
      );
    h.at([s * 49, 0, -2], null, (q) => {
      q.box("plating", [6, 6, 8], { bevel: 0.6, color: GREY });
      q.at([0, 3, 0], null, (m) => turret(m, 2.4));
      q.at([0, -3, 0], [Math.PI, 0, 0], (m) => turret(m, 2.4));
    });
    h.at([s * 12.1, 0, -2], [0, s * HALF, 0], (q) => rustPatch(q, 20, 12));
    h.at([s * 52.4, 0, -2], [0, 0, -s * HALF], (q) => navLight(q, LIGHT.white));
  }
  for (const [x, z] of [
    [-8, 9],
    [8, 9],
  ])
    h.at([x, 9.4, z], null, (q) => turret(q, 2));
  const mouth = hangar(h, [0, -6, 26], null, { kind: "military" });
  return { mouth };
}

// A waystation: a flat wheel of shops and bunks round a hub, its spokes hung with cargo, its lit hangar
// in the rim.
function swFrontier(h) {
  ringHab(h, 36, 9, 5, {
    paint: GREY,
    accent: PAINT.amber,
    spokes: 4,
    hub: 7,
    light: LIGHT.amber,
    lit: 0.75,
  });
  drum(h, 7, 8, { paint: GREY, accent: PAINT.amber, light: LIGHT.amber });
  rustRing(h, 36, 9, 2.6, { n: 16 });
  h.at([0, 4, 0], null, (q) => mast(q, 10, { r: 0.8, light: LIGHT.white }));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    h.at([Math.sin(a) * 20, -3.2, Math.cos(a) * 20], [0, a, 0], (q) =>
      cargoRack(q, [1, 1, 3], {
        colors: [PAINT.rust, PAINT.olive, PAINT.steel, PAINT.amber],
      }),
    );
  }
  // shacks on the rim, each its own
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.35;
    if (Math.cos(a) > 0.75) continue;
    h.at([Math.sin(a) * 36, 4.4, Math.cos(a) * 36], [0, a, 0], (q) => {
      const [w, ht] = [5 + q.rand() * 4, 3 + q.rand() * 2];
      q.box(q.rand() < 0.5 ? "rust" : "plating", [w, ht, 5], {
        bevel: 0.3,
        color: [PAINT.rust, PAINT.steel, PAINT.olive][i % 3],
      });
      q.at([0, 0, 2.55], null, (m) =>
        m.box("glow", [w * 0.5, 0.5, 0.08], {
          bevel: 0,
          color: times([LIGHT.amber, LIGHT.red, LIGHT.cool][i % 3], 0.4),
        }),
      );
    });
  }
  const mouth = hangar(h, [0, 0, 47], null, { kind: "frontier" });
  return { mouth };
}

export const WEATHERED = Object.freeze({
  "st-sw-mining": swMining,
  "st-sw-industry": swIndustry,
  "st-sw-farming": swFarming,
  "st-sw-research": swResearch,
  "st-sw-military": swMilitary,
  "st-sw-frontier": swFrontier,
});

// The Curve's stations' plans (the Rift and the Curve, family `rm`): built hard-surfaced and plated as every
// station is, but painted like toys (violet, cream, orange, teal), lit lime, round where the others are square:
// domes, saucers, a cog, a bell jar, a town on a rock. Each from stationParts.js's parts on lib/three/hull's
// builder, as stationPlans.js's own; pure.
//
// CURVE: { [model]: (hull) → { mouth, rocks } } (stationPlans.js's PLANS takes them in)
// saucer(h, R, hgt, { color, rim })   a saucer about y: its hull turned from a lens's profile, a rim band

import {
  LIGHT,
  PAINT,
  approach,
  dish,
  drum,
  habBlock,
  mast,
  navLight,
  pipe,
  pod,
  tank,
  turret,
  windowRing,
} from "./stationParts";
import { hangarBay } from "./stationHangars";
import { dome } from "./stationPlansWeathered";

const HALF = Math.PI / 2;
const TAU = Math.PI * 2;
const times = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const { violet: VIOLET, cream: CREAM, orange: ORANGE, teal: TEAL } = PAINT;

// A saucer about y, R across and hgt deep: a lens turned from its profile, a band round its rim.
export function saucer(h, R, hgt, { color = CREAM, rim = VIOLET } = {}) {
  h.lathe(
    "plating",
    [
      [R * 0.25, -hgt / 2],
      [R * 0.7, -hgt * 0.36],
      [R, -hgt * 0.06],
      [R, hgt * 0.06],
      [R * 0.72, hgt * 0.34],
      [R * 0.3, hgt / 2],
      [R * 0.02, hgt / 2],
    ],
    { seg: 48, color },
  );
  h.ring("worn", R + 0.2, 1.2, hgt * 0.16, { seg: 48, color: rim });
}

// The hangar every one of them has: a bay in a painted shell fitted out for its `kind` (stationHangars.js), lime strips, its approach.
function hangar(h, at, rot, { paint = CREAM, accent = VIOLET, kind } = {}) {
  let mouth = null;
  h.at(at, rot, (q) => {
    mouth = hangarBay(q, kind, {
      w: 20,
      hgt: 9,
      depth: 22,
      wall: 3,
      paint,
      accent,
      strip: LIGHT.lime,
    });
    q.at([0, -5.8, 0.5], null, (m) =>
      approach(m, 17, 9, { light: LIGHT.lime }),
    );
    for (const s of [-1, 1])
      q.at([s * 12.6, 7.6, -1], null, (m) =>
        navLight(m, s < 0 ? LIGHT.red : LIGHT.green),
      );
    // (a sign over its mouth, lit)
    q.at([0, 8.4, 0.3], null, (m) =>
      m.box("glow", [12, 1.4, 0.12], {
        bevel: 0,
        color: times(LIGHT.lime, 0.35),
      }),
    );
  });
  return mouth;
}

// A dig on half a rock: the rock below, a deck over its cut face, domed habs and tanks on the deck, a
// crane over the diggings, its hangar at the deck's edge.
function rmMining(h) {
  const rock = { at: [0, -24, 0], r: 26, seed: 5150 };
  h.claim(rock.at, rock.r * 1.37);
  h.at([0, 0, 0], null, (q) =>
    q.cyl("plating", 30, 2.4, {
      seg: 48,
      color: times(CREAM, 0.9),
      bevel: 0.5,
    }),
  );
  h.at([0, 1.2, 0], null, (q) =>
    q.ring("worn", 30.2, 1, 1, { seg: 48, color: VIOLET }),
  );
  // the habs: a big dome and three small, violet over cream
  h.at([-4, 4.2, -6], null, (q) => {
    q.cyl("plating", 13, 6, { seg: 36, color: CREAM, bevel: 0.4 });
    windowRing(q, 13, 0, { n: 30, hgt: 1.4, lit: 0.7, light: LIGHT.window });
    q.at([0, 3, 0], null, (m) => dome(m, 12, { color: VIOLET, ribs: 10 }));
  });
  for (const [x, z, r] of [
    [16, -12, 5],
    [18, 6, 4],
    [-20, 10, 4.5],
  ])
    h.at([x, 2.7, z], null, (q) => {
      q.cyl("plating", r, 3, { seg: 24, color: CREAM, bevel: 0.3 });
      q.at([0, 1.5, 0], null, (m) => dome(m, r, { color: VIOLET, ribs: 6 }));
    });
  for (const x of [8, 12])
    h.at([x, 5.2, 16], null, (q) => tank(q, 1.8, 6, { color: TEAL }));
  // the crane, its arm over the edge, its drill down into the rock
  h.at([-16, 1.2, -14], null, (q) =>
    mast(q, 20, { r: 1.2, light: LIGHT.amber }),
  );
  h.beam("worn", [-16, 20, -14], [-30, 22, -22], 0.5, {
    square: true,
    color: PAINT.hazard,
  });
  h.beam("dark", [-30, 22, -22], [-30, -8, -22], 0.12, {
    seg: 5,
    color: PAINT.steel,
  });
  h.at([-30, -9, -22], null, (q) =>
    q.cyl("dark", 1.4, 3, { seg: 12, r2: 0.2, color: PAINT.graphite }),
  );
  pipe(
    h,
    [
      [10, 1.2, 14],
      [10, -2, 26],
      [4, -10, 30],
    ],
    0.6,
    { color: VIOLET },
  );
  const mouth = hangar(h, [0, -3, 40], null, { kind: "mining" });
  return { mouth, rocks: [rock] };
}

// A works in a cog: a great toothed ring standing on its edge, its spokes meeting at a core lit lime,
// machinery bolted round the core, its hangar at the cog's foot.
function rmIndustry(h) {
  const R = 34;
  h.at([0, 0, 0], [HALF, 0, 0], (q) => {
    q.ring("worn", R, 7, 8, { seg: 64, color: PAINT.amber, bevel: 0.6 });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      q.at([Math.sin(a) * (R + 5), 0, Math.cos(a) * (R + 5)], [0, a, 0], (m) =>
        m.box("worn", [6, 7, 4.4], {
          bevel: 0.7,
          color: times(PAINT.amber, 0.85),
        }),
      );
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      q.beam(
        "worn",
        [Math.sin(a) * 8, 0, Math.cos(a) * 8],
        [Math.sin(a) * (R - 3), 0, Math.cos(a) * (R - 3)],
        1.1,
        { square: true, color: times(PAINT.amber, 0.7) },
      );
    }
  });
  // the core: a drum lit lime round its belt, a glowing eye on its face
  h.at([0, 0, 0], [HALF, 0, 0], (q) =>
    drum(q, 9, 12, {
      paint: VIOLET,
      accent: TEAL,
      light: LIGHT.lime,
      cols: 12,
    }),
  );
  h.at([0, 0, 6.2], [HALF, 0, 0], (q) => {
    q.cyl("dark", 5, 0.6, { seg: 28, color: PAINT.graphite });
    q.at([0, 0.35, 0], null, (m) =>
      m.cyl("glow", 4, 0.1, { seg: 28, color: times(LIGHT.lime, 0.5) }),
    );
  });
  // machinery round the core: pistons, tanks, chimneys venting
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.6;
    h.at([Math.sin(a) * 16, Math.cos(a) * 16, -2], [0, 0, -a], (q) => {
      q.box("plating", [5, 6, 5], {
        bevel: 0.5,
        color: [VIOLET, TEAL, CREAM][i % 3],
      });
      q.at([0, 4, 0], null, (m) =>
        m.cyl("dark", 0.9, 4, { seg: 12, color: PAINT.graphite }),
      );
    });
  }
  for (const s of [-1, 1])
    h.at([s * 12, -20, -5], null, (q) => tank(q, 3, 9, { color: CREAM }));
  const mouth = hangar(h, [0, -R - 2, 18], null, { kind: "industry" });
  return { mouth };
}

// An orchard under a bell jar: a great lattice dome on a round base, a tree in it lit from below, pipes and
// tanks round the base's feet, its hangar in the base.
function rmFarming(h) {
  const R = 22;
  h.at([0, -8, 0], null, (q) =>
    drum(q, R + 1, 14, {
      paint: CREAM,
      accent: VIOLET,
      light: LIGHT.window,
      cols: 26,
    }),
  );
  h.at([0, -1, 0], null, (q) =>
    q.ring("worn", R + 1.2, 1.6, 1.4, { seg: 48, color: VIOLET }),
  );
  // the jar: a dome of ribs and rings, glass in its lower band; the orchard under it
  h.at([0, -1, 0], null, (q) =>
    dome(q, R, { shell: false, color: VIOLET, ribs: 16, rings: 5 }),
  );
  h.at([0, -1, 0], null, (q) =>
    q.ring("pane", R - 0.2, 0.3, 2.6, { seg: 40, color: [0.04, 0.05, 0.05] }),
  ); // (glass round its foot)
  h.at([0, -0.6, 0], null, (q) =>
    q.cyl("worn", R - 0.6, 0.6, { seg: 40, color: times(PAINT.olive, 0.6) }),
  );
  h.at([0, 4, 0], null, (q) =>
    q.cyl("worn", 1.6, 10, { seg: 12, r2: 1.1, color: PAINT.rust }),
  );
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    const r = i ? 6 : 0;
    h.at([Math.sin(a) * r, 11 + (i ? 0 : 3), Math.cos(a) * r], null, (q) =>
      q.lathe(
        "plating",
        [
          [0.1, -4],
          [4.6, -2.4],
          [5.2, 0],
          [4, 2.6],
          [0.1, 4],
        ],
        { seg: 16, color: times([0.18, 0.5, 0.2], 1), soft: true },
      ),
    );
  }
  h.at([0, 0.2, 0], null, (q) =>
    q.ring("glow", R * 0.5, R * 0.8, 0.1, {
      seg: 40,
      color: times(LIGHT.grow, 0.12),
    }),
  );
  // the base's feet: claws down to pads, tanks between them
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    h.beam(
      "worn",
      [Math.sin(a) * R * 0.8, -15, Math.cos(a) * R * 0.8],
      [Math.sin(a) * R * 1.05, -24, Math.cos(a) * R * 1.05],
      1.4,
      { square: true, color: VIOLET },
    );
    h.at([Math.sin(a) * R * 1.05, -24.6, Math.cos(a) * R * 1.05], null, (q) =>
      q.cyl("dark", 2.6, 1.2, { seg: 16, color: PAINT.graphite }),
    );
    h.at(
      [Math.sin(a + 0.8) * R * 0.6, -18, Math.cos(a + 0.8) * R * 0.6],
      null,
      (q) => tank(q, 2, 5, { color: TEAL }),
    );
  }
  const mouth = hangar(h, [0, -9, R + 13], null, { kind: "farming" });
  return { mouth };
}

// A laboratory saucer: domes on its back (one glass, two orange), an aerial over them, lab pods hung
// under its rim, its hangar in its rim.
function rmResearch(h) {
  saucer(h, 32, 12, { color: CREAM, rim: TEAL });
  h.at([0, 0, 0], null, (q) =>
    windowRing(q, 32.4, 0, { n: 48, hgt: 1.2, lit: 0.6, light: LIGHT.cool }),
  );
  h.at([0, 6, 0], null, (q) =>
    dome(q, 9, {
      slot: "pane",
      color: [0.04, 0.05, 0.05],
      ribs: 10,
      glass: false,
    }),
  );
  for (const [x, z] of [
    [-14, -8],
    [12, -10],
  ])
    h.at([x, 4.2, z], null, (q) => dome(q, 5, { color: ORANGE, ribs: 6 }));
  h.at([0, 6, 0], null, (q) =>
    q.at([0, 9, 0], null, (m) => mast(m, 14, { r: 0.8, light: LIGHT.lime })),
  );
  h.at([16, 5, 8], [0.4, 0.8, 0], (q) => dish(q, 4, { color: CREAM }));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    h.at([Math.sin(a) * 20, -9, Math.cos(a) * 20], null, (q) =>
      pod(q, 3, 7, { paint: [VIOLET, TEAL][i % 2] }),
    );
    h.beam(
      "worn",
      [Math.sin(a) * 18, -4, Math.cos(a) * 18],
      [Math.sin(a) * 20, -6, Math.cos(a) * 20],
      0.6,
      { square: true, color: PAINT.steel },
    );
  }
  const mouth = hangar(h, [0, 0, 40], null, { kind: "research", accent: TEAL });
  return { mouth };
}

// A fort that is a saucer: its rim armoured in red and white plates, turrets on its back round a command
// dome, its hangar in the rim.
function rmMilitary(h) {
  const R = 36;
  saucer(h, R, 10, { color: CREAM, rim: PAINT.red });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    if (Math.cos(a) > 0.9) continue;
    h.at(
      [Math.sin(a) * (R + 0.6), 0, Math.cos(a) * (R + 0.6)],
      [0, a, 0],
      (q) =>
        q.box("plating", [8, 2.4, 1.2], {
          bevel: 0.3,
          color: i % 2 ? PAINT.red : CREAM,
        }),
    );
  }
  h.at([0, 5, 0], null, (q) => {
    q.cyl("plating", 9, 3, { seg: 32, color: PAINT.red, bevel: 0.4 });
    q.at([0, 1.5, 0], null, (m) =>
      dome(m, 7, { color: CREAM, ribs: 8, glass: true }),
    );
  });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.6;
    h.at([Math.sin(a) * 20, 3.6, Math.cos(a) * 20], [0, a, 0], (q) =>
      turret(q, 2.4, { color: CREAM }),
    );
  }
  h.at([0, -5, 0], null, (q) =>
    q.cyl("dark", 10, 3, { seg: 32, r2: 6, color: PAINT.graphite }),
  );
  for (const s of [-1, 1])
    h.at([s * (R + 1.4), 0, 0], [0, 0, -s * HALF], (q) =>
      navLight(q, LIGHT.white),
    );
  const mouth = hangar(h, [0, 0, R + 10], null, {
    kind: "military",
    accent: PAINT.red,
  });
  return { mouth };
}

// A town on a rock: the rock, its top built over with houses, domes and shops in every colour, signs lit,
// a mast, its hangar's doors in the rock's face.
function rmFrontier(h) {
  const rock = { at: [0, -12, -4], r: 26, seed: 6262 };
  h.claim(rock.at, rock.r * 1.37);
  h.at([0, 12, -4], null, (q) =>
    q.cyl("plating", 24, 2, {
      seg: 40,
      color: times(PAINT.steel, 0.9),
      bevel: 0.4,
    }),
  );
  const colors = [ORANGE, TEAL, VIOLET, CREAM];
  const signs = [LIGHT.lime, LIGHT.amber, LIGHT.cool, LIGHT.red];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + 0.2;
    const r = i % 3 === 0 ? 7 : 16;
    h.at([Math.sin(a) * r, 13, -4 + Math.cos(a) * r], [0, a, 0], (q) => {
      const ht = 5 + q.rand() * 6;
      if (i % 2) {
        q.at([0, ht / 2, 0], null, (m) =>
          habBlock(m, [6 + q.rand() * 3, ht, 6], {
            paint: colors[i % 4],
            accent: CREAM,
            windowsOn: ["+z"],
            plate: 2,
          }),
        );
      } else {
        q.at([0, ht / 2, 0], null, (m) =>
          m.cyl("plating", 3.4, ht, {
            seg: 20,
            color: colors[i % 4],
            bevel: 0.3,
          }),
        );
        q.at([0, ht / 2, 0], null, (m) =>
          dome(m, 3.4, { color: colors[(i + 1) % 4], ribs: 4 }),
        );
      }
      q.at([0, ht + 1.6, 3.2], null, (m) =>
        m.box("glow", [4, 1.2, 0.12], {
          bevel: 0,
          color: times(signs[i % 4], 0.4),
        }),
      );
    });
  }
  h.at([0, 14, -4], null, (q) => mast(q, 16, { r: 0.9, light: LIGHT.lime }));
  const mouth = hangar(h, [0, -6, 24], null, {
    kind: "frontier",
    paint: PAINT.steel,
    accent: ORANGE,
  });
  return { mouth, rocks: [rock] };
}

export const CURVE = Object.freeze({
  "st-rm-mining": rmMining,
  "st-rm-industry": rmIndustry,
  "st-rm-farming": rmFarming,
  "st-rm-research": rmResearch,
  "st-rm-military": rmMilitary,
  "st-rm-frontier": rmFrontier,
});

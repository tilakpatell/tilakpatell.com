// What you come on out in the free roam, past a world's core (roam.js): a
// kilometre square region at a time, seeded by the world and the region
// alone, so it is the same every visit, holds one place or none: a camp, a
// downed starfighter, an outpost, a ruin or a small town (town.js) on most
// worlds, and what its own far land (roam.js's wildsFor) turns up besides:
// a moisture farm or a krayt dragon's bones in a sand sea, a mining works in
// fire country, a shelter or a probe droid's wreck on the ice, a lookout in
// the hills, a shrine among the towers, a hermit's hut in a mire.
// Pure: the scene puts a region's things in (`abs`, on the land's own height,
// so they sit on the ground as the ground is drawn when you get there) as it
// comes within sight (docs/superpowers/specs/2026-10-20-galaxy-living-free-
// roam-design.md, 3).
//
//   REGION = 1000 (metres a side)
//   waysideAt(site, rx, rz, height?) → { id, kind, name, at: [x, z], things: [spec…] } | null
//     (`name`: what a map or a compass calls it, NAMES[kind])
//   KINDS: every kind a place may be; NAMES: { <kind>: its name }
//   oddsFor(site) → { <kind>: how often }: what the world's far land turns up
//     (given the land's height, the place goes on the flattest of a few
//     spots in its region, the first flat enough: no camp on a cliff, no
//     ship across a hilltop)
//     (a thing's `lie`: metres each way the scene lays it along the land's slope)
//   regionsAround(x, z, reach) → [[rx, rz]] whose middles are within reach
//   wreckOf(at, yaw, rand) → { things: [a downed ship, its smoke], metres } (the
//     wreck's own, alone: free roam's salvage jobs lay one at their spot, jobs.js)
//   laidOn(thing, height) → the thing on the land's own height (`abs`, `y`),
//     one with a `lie` pitched and rolled to the land's slope under it, one
//     with a `seat` (a house's) on the lowest of the land round it, so no
//     corner of it hangs over a slope

import { seeded } from '../../../lib/seeded.js';
import { wildsFor } from './roam.js';
import { SPAN as TOWN, townOf } from './town.js';

export const REGION = 1000;
const CHANCE = 0.55; // of a region holding a place
const JITTER = 0.35; // of a region its place may stand off its middle
const CORE = 300; // metres past the world's reach before the first
const TRIES = 8; // spots in its region a place may try for flat ground
const FLAT = 0.12; // the most its ground may rise across it, a metre a metre
// (the metres across a place that must be flat: a ship's its length)
const SPAN = { camp: 10, outpost: 12, ruin: 12, town: TOWN, farm: 14, bones: 15, pod: 6, shrine: 14, lookout: 10, dig: 16, shelter: 14, probe: 6, hut: 8 };

// (a fire out here is its flame alone: a light put in as you walk has every
// lit thing's shader made again, a frame lost to it: props/generic.js's fire)
const UNLIT = { opts: { light: false } };
// a place's things, about its middle and turned with it: [kind, x, z, more]
const KITS = {
  camp: [
    ['tent', 0, 0],
    ['tent', 7, 3, { yaw: 0.9 }],
    ['fire', 3, -4, UNLIT],
    ['crates', -5, 2],
    ['barrels', -4, -3],
    ['log', 2, -7, { yaw: 1.3 }],
  ],
  wreck: [
    ['$ship', 0, 0],
    ['wrecksmoke', 1, 1, { solid: false, opts: { h: 18, r: 1.1 } }],
    ['crates', 9, 4],
    ['crates', -7, -5, { yaw: 2.1 }],
  ],
  outpost: [
    ['bunker', 0, 0],
    ['turret', 9, 7],
    ['turret', -9, 7],
    ['crates', 3, -9],
    ['barrels', -4, -9],
  ],
  ruin: [
    ['statue', 0, 0, { scale: 0.8 }],
    ['statue', 11, 5, { scale: 0.7, roll: 1.4 }],
    ['statue', -9, 6, { scale: 0.6, roll: 0.3 }],
  ],
  // (a moisture farm: a house, its vaporators stood off it)
  farm: [
    ['adobe', 0, 0],
    ['vaporator', 9, 5],
    ['vaporator', -9, 7],
    ['vaporator', 4, -11],
    ['crates', -6, -4],
    ['barrels', 6, -3],
  ],
  bones: [
    ['krayt', 0, 0],
    ['crates', 7, 9],
    ['tent', -8, -10],
  ],
  pod: [
    ['escapepod', 0, 0],
    ['wrecksmoke', 1, -1, { solid: false, opts: { h: 10, r: 0.7 } }],
    ['crates', 5, 3],
  ],
  shrine: [
    ['stonehead', 0, 0],
    ['statue', 9, 6, { scale: 0.6 }],
    ['statue', -9, 6, { scale: 0.6, yaw: 0.4 }],
    ['fire', 0, 7, UNLIT],
  ],
  lookout: [
    ['lookout', 0, 0],
    ['barricade', 7, 6, { yaw: 0.6 }],
    ['tent', -7, 4],
    ['crates', -4, -6],
  ],
  dig: [
    ['mining', 0, 0],
    ['crates', 10, 7],
    ['barrels', -10, 6],
    ['barrels', 8, -9],
  ],
  shelter: [
    ['hanshelter', 0, 0],
    ['eweb', 7, 8],
    ['crates', -6, 3],
    ['barrels', -5, -5],
  ],
  probe: [
    ['probewreck', 0, 0],
    ['wrecksmoke', 1, 1, { solid: false, opts: { h: 12, r: 0.8 } }],
    ['crates', -5, 4],
  ],
  hut: [
    ['yodahut', 0, 0],
    ['fire', 6, 4, UNLIT],
    ['log', -5, 5, { yaw: 0.8 }],
  ],
};
export const KINDS = [...Object.keys(KITS), 'town'];
export const NAMES = {
  camp: 'A camp',
  wreck: 'A downed starfighter',
  outpost: 'An outpost',
  ruin: 'A ruin',
  town: 'A small town',
  farm: 'A moisture farm',
  bones: 'A krayt dragon’s bones',
  pod: 'An escape pod',
  shrine: 'A shrine',
  lookout: 'A lookout',
  dig: 'A mining works',
  shelter: 'A shelter',
  probe: 'A probe droid’s wreck',
  hut: 'A hermit’s hut',
};
// (the flight's own models, at their lengths: props/generic.js's downed)
const SHIPS = [
  ['xwing', 12.5],
  ['ywing', 23.4],
  ['tie', 6.3],
];
// which a world's far land turns up (lib/land/wilds.js's kinds), and how
// often: nobody farms a mire or builds a town on an airless rock
const ODDS = {
  prairie: { town: 0.25, camp: 0.2, ruin: 0.15, wreck: 0.15, lookout: 0.15, pod: 0.1 },
  spires: { town: 0.25, camp: 0.2, shrine: 0.15, wreck: 0.15, lookout: 0.15, pod: 0.1 },
  dunesea: { town: 0.22, farm: 0.2, wreck: 0.16, bones: 0.12, pod: 0.12, outpost: 0.1, camp: 0.08 },
  canyons: { town: 0.2, outpost: 0.2, farm: 0.15, wreck: 0.15, lookout: 0.1, pod: 0.1, camp: 0.1 },
  mire: { ruin: 0.25, camp: 0.25, hut: 0.2, wreck: 0.2, pod: 0.1 },
  calderas: { dig: 0.3, outpost: 0.25, wreck: 0.2, pod: 0.15, town: 0.1 },
  glacier: { shelter: 0.25, probe: 0.2, wreck: 0.2, outpost: 0.15, town: 0.1, pod: 0.1 },
  highland: { camp: 0.25, town: 0.2, ruin: 0.2, lookout: 0.15, wreck: 0.12, pod: 0.08 },
  karst: { ruin: 0.3, camp: 0.25, shrine: 0.15, wreck: 0.15, lookout: 0.1, pod: 0.05 },
  isles: { camp: 0.3, town: 0.2, wreck: 0.2, ruin: 0.15, pod: 0.15 },
  craters: { outpost: 0.3, wreck: 0.3, pod: 0.25, dig: 0.15 },
};
export const oddsFor = (site) => ODDS[wildsFor(site)] ?? ODDS.highland;

const pick = (rand, odds) => {
  let t = rand();
  for (const [k, p] of Object.entries(odds)) if ((t -= p) <= 0) return k;
  return Object.keys(odds)[0];
};

// how steep the ground is across (x, z), r round: its rise over its width
const roughAt = (height, x, z, r) => {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * Math.PI * 2;
    const h = i === 8 ? height(x, z) : height(x + Math.cos(a) * r, z + Math.sin(a) * r);
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  return (hi - lo) / (2 * r);
};

export function waysideAt(site, rx, rz, height = null) {
  const rand = seeded((Math.imul(rx | 0, 73856093) ^ Math.imul(rz | 0, 19349663) ^ Math.imul((site.ground?.seed ?? 1) + 7, 83492791)) >>> 0);
  const mx = (rx + 0.5) * REGION;
  const mz = (rz + 0.5) * REGION;
  const held = rand();
  let x = mx + (rand() * 2 - 1) * JITTER * REGION;
  let z = mz + (rand() * 2 - 1) * JITTER * REGION;
  const yaw = rand() * Math.PI * 2;
  const kind = pick(rand, oddsFor(site));
  const [ship, metres] = SHIPS[Math.floor(rand() * SHIPS.length)];
  const roll = (rand() < 0.5 ? -1 : 1) * (0.3 + rand() * 0.3);
  if (held > CHANCE || Math.hypot(x, z) < (site.reach ?? 590) + CORE) return null;
  if (height) {
    // (more spots drawn after the rest, so the place is the same without the land's height)
    const r = kind === 'wreck' ? metres / 2 : SPAN[kind];
    let best = roughAt(height, x, z, r);
    for (let i = 1; i < TRIES && best > FLAT; i++) {
      const cx = mx + (rand() * 2 - 1) * JITTER * REGION;
      const cz = mz + (rand() * 2 - 1) * JITTER * REGION;
      const rough = Math.hypot(cx, cz) < (site.reach ?? 590) + CORE ? Infinity : roughAt(height, cx, cz, r);
      if (rough < best) [x, z, best] = [cx, cz, rough];
    }
  }
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const things = (kind === 'town' ? townOf(rand, site) : KITS[kind]).map(([k, dx, dz, more = {}]) => ({
    kind: k === '$ship' ? 'downed' : k,
    // (a ship laid along the land under its length: `lie`)
    ...(k === '$ship' ? { opts: { ship, metres, roll }, lie: metres * 0.45 } : {}),
    at: [x + dx * c + dz * s, z - dx * s + dz * c],
    ...more,
    yaw: yaw + (more.yaw ?? 0),
  }));
  return { id: `wayside:${rx},${rz}`, kind, name: NAMES[kind], at: [x, z], things };
}

export function wreckOf(at, yaw, rand) {
  const [ship, metres] = SHIPS[Math.floor(rand() * SHIPS.length)];
  const roll = (rand() < 0.5 ? -1 : 1) * (0.3 + rand() * 0.3);
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  // (its smoke a metre off each way, turned with it, as the wreck's kit has it)
  return {
    metres,
    things: [
      { kind: 'downed', opts: { ship, metres, roll }, lie: metres * 0.45, at: [at[0], at[1]], yaw },
      { kind: 'wrecksmoke', solid: false, opts: { h: 18, r: 1.1 }, at: [at[0] + c + s, at[1] - s + c], yaw },
    ],
  };
}

export function regionsAround(x, z, reach) {
  const out = [];
  const r = Math.ceil(reach / REGION);
  const cx = Math.floor(x / REGION);
  const cz = Math.floor(z / REGION);
  for (let i = cx - r; i <= cx + r; i++) for (let j = cz - r; j <= cz + r; j++) if (Math.hypot((i + 0.5) * REGION - x, (j + 0.5) * REGION - z) <= reach) out.push([i, j]);
  return out;
}

// (a long thing laid along the land, `lie` metres each way: pitched up the
// slope ahead of it and rolled to the slope across it, so a downed ship's
// ends neither hang over a drop nor dig in deep)
const lowest = (height, x, z, r) => {
  let y = height(x, z);
  for (let i = 0; i < 8; i++) y = Math.min(y, height(x + Math.cos((i / 8) * Math.PI * 2) * r, z + Math.sin((i / 8) * Math.PI * 2) * r));
  return y;
};
export function laidOn(t, height) {
  const [x, z] = t.at;
  const out = { ...t, abs: true, y: t.seat ? lowest(height, x, z, t.seat) : height(x, z) };
  const L = t.lie ?? 0;
  if (!L) return out;
  const f = [Math.sin(t.yaw ?? 0), Math.cos(t.yaw ?? 0)];
  const slope = ([dx, dz]) => (height(x + dx * L, z + dz * L) - height(x - dx * L, z - dz * L)) / (2 * L);
  const along = slope(f);
  // (the roll turns about the pitched nose, so the slope across is foreshortened by the pitch)
  return { ...out, pitch: (t.pitch ?? 0) - Math.atan(along), roll: (t.roll ?? 0) + Math.atan(slope([f[1], -f[0]]) / Math.hypot(1, along)) };
}

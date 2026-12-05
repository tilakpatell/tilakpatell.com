// The Graysons' suburb's yards, as plain data from ./map.js's world: what
// stands round each house besides the house itself. Hedges and flower beds
// along the fronts, a hedge for the back fence between the rows, bushes at the corners, a stepping-stone path from the
// door to the pavement, a light by every front door, a car on most drives
// and some at the kerb (for the city's fleet of car models to park); and
// which of the kit's trees stands for each of the map's yard trees
// (./yardKit.js draws them, every one a kit model). Pure, from the map alone and its seed, so a test holds all of it
// out of the houses, off the streets (the kerb's parked cars in the
// parking strip, never the lane), off the Graysons' lawn where he lands,
// their door and the photo of home from the street.
//
//   YTILE                             the streamed square, metres (a yard's things are small: only the near ones drawn)
//   yardTileOf(x, z) → key            yardTilesNear(x, z, r) → [key]
//   houseFrame(house) → { s, face, back, front, lawn, centre, drive, lot: [x0, x1], deep }
//   planYards(world) → { tiles: Map(key → { [kind]: [{ x, z, yaw, … }] }), trees: [{ x, z, s, pick, tile }] }
//     KINDS the kinds; y is the ground (0) but for a porch light's

import { SPAWN, SUBURB, rng } from './map';

export const YTILE = 100;
export const KINDS = ['hedges', 'beds', 'flowers', 'bushes', 'paths', 'cars', 'porch'];

export const yardTileOf = (x, z) => `${Math.floor(x / YTILE)},${Math.floor(z / YTILE)}`;
export function yardTilesNear(x, z, r) {
  const out = [];
  for (let i = Math.floor((x - r) / YTILE); i <= Math.floor((x + r) / YTILE); i++) for (let j = Math.floor((z - r) / YTILE); j <= Math.floor((z + r) / YTILE); j++) out.push(`${i},${j}`);
  return out;
}

// (a number from a place, 0 to 1, the same every time)
const hash = (a, b, c = 0) => {
  let h = Math.imul(Math.round(a * 10) | 0, 374761393) + Math.imul(Math.round(b * 10) | 0, 668265263) + Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// Where a house's yard is, from how ./map.js lays a lot out: the front 8 m
// out from the house's face to the lot's street edge, the street's centre
// 6 m past that, its kit pavement 3 to 6 m off the centre (./paving.js: so
// the lawn runs to the lot's edge and the kerb is 3 m outside it); the
// drive (./city.js) from the face to the street, beside a narrow
// house, in front of a wide one's garage. `s` is the way the front faces
// in z; `lot` the yard's width, clear of the neighbours' and of the N–S
// streets' pavements; `deep` how far back the back yard goes (to the
// fence behind the south row, or the block's middle behind the north).
export function houseFrame(h) {
  const s = h.yaw === 0 ? 1 : -1;
  const face = h.z + (s * h.d) / 2;
  const front = face + 8 * s;
  const a = Math.round((SUBURB.x1 - SUBURB.cx / 2 - h.x) / SUBURB.cx);
  const bx = SUBURB.x1 - SUBURB.cx / 2 - SUBURB.cx * a;
  const edge = (SUBURB.cx - SUBURB.street) / 2 - 2.4; // (the block's lots, inside the N–S streets' pavements)
  return {
    s,
    face,
    back: h.z - (s * h.d) / 2,
    front,
    lawn: front,
    centre: front + 6 * s,
    drive: h.x + s * (h.w >= 12 ? h.w * 0.5 - 2.7 : h.w * 0.5 + 1.8),
    lot: [Math.max(bx - edge, h.x - 11.6), Math.min(bx + edge, h.x + 11.6)],
    deep: s > 0 ? 8.2 : 20.4 - h.d,
  };
}

// the spots kept clear: where he lands on the Graysons' lawn, their door,
// and the photo of home from the street (./missions.js's photo4), where no
// car parks either
const PHOTO = { x: -2050.2, z: 240 };
function clearSpots(world) {
  const door = world.places.find((p) => p.id === 'home')?.door ?? [0, 0];
  return [
    [SPAWN.x, SPAWN.z, 3.55],
    [door[0], door[1], 2.6],
    [PHOTO.x, PHOTO.z, 4.2],
  ];
}

// how likely each thing is round an ordinary house, and round one on the
// Graysons' street (the first street a visitor sees: the best kept)
const ODDS = {
  plain: { beds: 0.75, hedge: 0.42, bush: 0.6, drive: 0.55, kerb: 0.16, side: 0.35 },
  best: { beds: 1, hedge: 0.75, bush: 1, drive: 0.7, kerb: 0.25, side: 0.8 },
};
const CAR_KINDS = [0, 0, 0, 1, 1, 3]; // saloons mostly, SUVs, the odd van (./life.js's kinds; no cabs at home)

export function planYards(world) {
  const tiles = new Map();
  const tileFor = (key) => {
    if (!tiles.has(key)) tiles.set(key, Object.fromEntries(KINDS.map((k) => [k, []])));
    return tiles.get(key);
  };
  const put = (kind, it) => tileFor(yardTileOf(it.x, it.z))[kind].push(it);
  const clear = clearSpots(world);

  // the map's yard trees, each the kit tree it is drawn as near, and a grid to find them by
  const trees = [];
  const grid = new Map();
  for (const t of world.trees) {
    if (t[3] !== 1) continue;
    const [x, z, s] = t;
    trees.push({ x, z, s, pick: hash(x, z, 5), tile: yardTileOf(x, z) });
    const key = `${Math.floor(x / 20)},${Math.floor(z / 20)}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push([x, z]);
  }
  const treesNear = (x, z) => {
    const out = [];
    for (let i = Math.floor(x / 20) - 1; i <= Math.floor(x / 20) + 1; i++) for (let j = Math.floor(z / 20) - 1; j <= Math.floor(z / 20) + 1; j++) out.push(...(grid.get(`${i},${j}`) ?? []));
    return out;
  };

  const home = world.houses.find((h) => h.home);
  const homeFrame = home ? houseFrame(home) : null;
  const kerbCars = []; // (every street's, so two lots' cars never meet)

  world.houses.forEach((h, n) => {
    const f = houseFrame(h);
    const { s } = f;
    const r = rng((world.seed ?? 11) * 7919 + n * 31 + 1);
    const isHome = h === home;
    // (both sides of the Graysons' street, a block either way)
    const best = isHome || (homeFrame && Math.abs(h.x - home.x) < 140 && (Math.abs(f.front - homeFrame.front) < 0.5 || Math.abs(f.front - (homeFrame.front + 12 * homeFrame.s)) < 0.5));
    const P = best ? ODDS.best : ODDS.plain;
    const yaw = s > 0 ? 0 : Math.PI; // (a thing facing the street)
    const at = (u, v) => [h.x + u, f.face + s * v]; // across the lot, out from the face (back yard: v < 0)
    const outward = Math.sign(f.drive - h.x) || 1; // the drive's side of the house

    // what's taken: circles [x, z, r] and boxes [x0, x1, z0, z1]
    const circles = treesNear(h.x, h.z).map(([x, z]) => [x, z, 0.9]);
    const boxes = [];
    const span = (v0, v1) => [Math.min(f.face + s * v0, f.face + s * v1), Math.max(f.face + s * v0, f.face + s * v1)];
    boxes.push([h.x - h.w / 2 - 0.3, h.x + h.w / 2 + 0.3, h.z - h.d / 2 - 0.3, h.z + h.d / 2 + 0.3]); // the house
    boxes.push([f.drive - 1.8, f.drive + 1.8, ...span(0, 9.2)]); // the drive
    boxes.push([h.x - 0.8, h.x + 0.8, ...span(0, 8)]); // the path (the Graysons' is the landmarks' walk)
    if (isHome) boxes.push([h.x - 2.4, h.x + 2.4, ...span(0, 2.6)]); // their porch
    const ok = (x, z, rr) => {
      if (x - rr < f.lot[0] || x + rr > f.lot[1]) return false;
      for (const [cx, cz, cr] of clear) if (Math.hypot(x - cx, z - cz) < cr + rr) return false;
      for (const [cx, cz, cr] of circles) if (Math.hypot(x - cx, z - cz) < cr + rr) return false;
      for (const [x0, x1, z0, z1] of boxes) if (x > x0 - rr && x < x1 + rr && z > z0 - rr && z < z1 + rr) return false;
      return true;
    };
    const take = (x, z, rr) => circles.push([x, z, rr]);
    const roll = (p) => r() < p;

    // a light by the front door, on the wall (the side away from the drive)
    {
      const [x, z] = at(-outward * 1.3, 0.08);
      put('porch', { x, y: 2.3, z, yaw });
    }
    // the path from the door to the pavement: a stone every metre (the Graysons' is the landmarks' walk)
    if (!isHome) for (let v = 0.6; v < 7.6; v += 1.05) {
      const [x, z] = at((r() - 0.5) * 0.12, v);
      const turn = yaw + (r() - 0.5) * 0.2;
      const pick = r();
      if (!clear.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr + 0.5)) put('paths', { x, z, yaw: turn, pick });
    }
    // the flower beds along the front, either side of the door, their flowers in them
    const door = isHome ? 2.5 : 1.5;
    const driveIn = Math.abs(f.drive - h.x) < h.w / 2 + 1.8 ? [f.drive - h.x - 2, f.drive - h.x + 2] : null;
    if (roll(P.beds)) {
      for (const [u0, u1] of [
        [-h.w / 2 + 0.4, -door],
        [door, h.w / 2 - 0.4],
      ]) {
        let a = u0;
        let b = u1;
        if (driveIn && driveIn[1] > a && driveIn[0] < b) {
          if (driveIn[0] - a > b - driveIn[1]) b = driveIn[0];
          else a = driveIn[1];
        }
        if (b - a < 1.4) continue;
        const [x, z] = at((a + b) / 2, 0.75);
        put('beds', { x, z, yaw, len: b - a, d: 1.1 });
        // (the best kept beds planted closer)
        for (let u = a + 0.5; u < b - 0.35; u += (best ? 0.7 : 1.25) + r() * 0.5) {
          const [fx, fz] = at(u, 0.7 + (r() - 0.5) * 0.3);
          put('flowers', { x: fx, z: fz, yaw: r() * Math.PI * 2, s: 0.4 + r() * 0.18, pick: r() });
        }
        boxes.push([h.x + Math.min(a, b) - 0.2, h.x + Math.max(a, b) + 0.2, ...span(0, 1.4)]);
      }
    }
    // bushes at the front corners, and one down the side
    for (const side of [-1, 1]) {
      const pick = r();
      if (!roll(P.bush)) continue;
      const [x, z] = at(side * (h.w / 2 + 0.9), 1.25);
      if (!ok(x, z, 0.7)) continue;
      take(x, z, 0.9);
      put('bushes', { x, z, yaw: r() * Math.PI * 2, s: 0.75 + r() * 0.25, pick });
    }
    if (roll(P.side) || isHome) {
      const [x, z] = at(-outward * (h.w / 2 + 2.2), -h.d * 0.5);
      if (ok(x, z, 1)) {
        take(x, z, 1.1);
        put('bushes', { x, z, yaw: r() * Math.PI * 2, s: 0.9 + r() * 0.3, pick: r() });
      }
    }
    // a hedge along the front, inside the lawn's edge, gapped for the path, the drive and any tree
    if (isHome || roll(P.hedge)) {
      const z = f.face + s * 5.4;
      const cuts = [
        [h.x - 1.3, h.x + 1.3],
        [f.drive - 2.2, f.drive + 2.2],
        ...circles.filter(([, cz]) => Math.abs(cz - z) < 1.6).map(([cx]) => [cx - 1.4, cx + 1.4]),
        // (a kept spot's circle cut where the hedge's line crosses it)
        ...clear.filter(([, cz, cr]) => Math.abs(cz - z) < cr + 0.5).map(([cx, cz, cr]) => {
          const half = Math.sqrt(Math.max(0, (cr + 0.5) ** 2 - (cz - z) ** 2)) + 0.3;
          return [cx - half, cx + half];
        }),
      ].sort((p, q) => p[0] - q[0]);
      let a = f.lot[0] + 0.6;
      const runs = [];
      for (const [c0, c1] of cuts) {
        if (c0 > a) runs.push([a, Math.min(c0, f.lot[1] - 0.6)]);
        a = Math.max(a, c1);
      }
      if (a < f.lot[1] - 0.6) runs.push([a, f.lot[1] - 0.6]);
      for (let [x0, x1] of runs) {
        // (on the best kept streets, a bush stands at each end of a long run, the hedge stopping at it)
        if (best && x1 - x0 >= 3.6)
          for (const end of [-1, 1]) {
            const x = end < 0 ? x0 + 0.6 : x1 - 0.6;
            if (!ok(x, z, 0.6)) continue;
            take(x, z, 0.7);
            put('bushes', { x, z, yaw: r() * Math.PI * 2, s: 0.7 + r() * 0.15, pick: r() });
            if (end < 0) x0 += 1;
            else x1 -= 1;
          }
        if (x1 - x0 >= 1.6) put('hedges', { x: (x0 + x1) / 2, z, yaw: 0, len: x1 - x0 });
      }
    }
    // the back fence between the rows, behind each south-row house: a hedge, gapped for any tree on its line
    if (s > 0) {
      const z = f.back - 9;
      const cuts = treesNear(h.x, z).filter(([, cz]) => Math.abs(cz - z) < 1.6).map(([cx]) => [cx - 1.4, cx + 1.4]).sort((p, q) => p[0] - q[0]);
      let a = h.x - 12.5;
      const end = h.x + 12.5;
      for (const [c0, c1] of [...cuts, [end, end]]) {
        if (Math.min(c0, end) - a >= 1.6) put('hedges', { x: (a + Math.min(c0, end)) / 2, z, yaw: 0, len: Math.min(c0, end) - a });
        a = Math.max(a, c1);
      }
    }
    // a car on the drive, nose to the garage; the Graysons' is Mom's, a red saloon (./cars.js's paint)
    if (isHome) {
      const [x, z] = at(f.drive - h.x, 4.2);
      put('cars', { x, z, yaw: s > 0 ? Math.PI : 0, kind: 0, colour: 0.29, kerb: false, mom: true });
    } else if (roll(P.drive)) {
      const [x, z] = at(f.drive - h.x, 4.3);
      put('cars', { x, z, yaw: s > 0 ? Math.PI : 0, kind: CAR_KINDS[Math.floor(r() * CAR_KINDS.length)], colour: r(), kerb: false });
    }
    // one at the kerb on the house's side, in the road beside it, the way that side's traffic goes, clear of the drive's mouth
    if (roll(P.kerb)) {
      const x = h.x - outward * (3 + r() * 4);
      const z = f.front + s * 4;
      const free = Math.abs(x - f.drive) > 4.8 && x > f.lot[0] - 1 && x < f.lot[1] + 1 && Math.hypot(x - PHOTO.x, z - PHOTO.z) > 7.5 && !kerbCars.some(([cx, cz]) => Math.abs(cx - x) < 5.2 && Math.abs(cz - z) < 2);
      if (free) {
        kerbCars.push([x, z]);
        put('cars', { x, z, yaw: s > 0 ? -Math.PI / 2 : Math.PI / 2, kind: CAR_KINDS[Math.floor(r() * CAR_KINDS.length)], colour: r(), kerb: true });
      }
    } else r();
  });
  return { tiles, trees };
}

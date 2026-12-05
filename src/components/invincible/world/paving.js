// The city's streets as the Downtown City MegaKit lays them, as plain data
// from ./map.js's grid (./pavingKit.js draws it): the asphalt, the kerbed
// pavements either side, the rounded corners at each crossing, the double
// yellow down the middle and a zebra across each way in. Pure and a tile at
// a time, as ./streetPlan.js's furniture is, so a test holds the pavements
// to the strip the walkers keep (7 to 10 m off the centre line), the
// asphalt under every lane, and nothing laid where there is no street.
//
//   pavingIn(key) → { asphalt, walks, corners, lines, dashes, zebras }
//     asphalt  [{ x, z, size? }]        a square SQUARE across (or `size`), its middle
//     walks    [{ x, z, yaw, scale? }]  a WALK-metre slab, its kerb (its +z) toward the street
//     corners  [{ x, z, yaw }]          a block's rounded corner at a crossing
//     lines    [{ x, z, yaw }]          6 m of double yellow (along its own x)
//     dashes   [{ x, z, yaw }]          6 m of broken white line, the suburb's
//     zebras   [{ x, z, yaw }]          a crossing's stripes (the road runs along its own x)
//
// A street is 20 m between the lots: the road to 7 m either side of its
// centre line, the pavement from there to 10. The asphalt runs the whole
// 20, under the pavements, so no slab's rounded corner shows the ground.
// The suburb's streets are 12 m between its lots (SUBURB.street): a road
// 3 m either side, the pavement from there to 6, its slabs a hair off the
// kit's 3 m so a whole number of them runs from corner to corner.

import { BEACH, COAST, GRID, HILLS, SUBURB, blockKind } from './map';
import { TILE } from './streetPlan';
import { segmentOk } from './traffic';

const CELL = GRID.cell;
const HALF = CELL / 2;
export const SQUARE = GRID.street / 2; // an asphalt square: two abreast, near the kit's own 9 m so its grain keeps its size
export const WALK = 3; // the kit's pavement slab
const ROAD = 7; // the kerb, off the centre line
const MID = ROAD + WALK / 2; // a slab's middle
const ZEBRA = 9.4; // a zebra's middle, off its crossing's
const LINE = 6; // the kit's length of double yellow
// the suburb: its N–S streets at x = SUBURB.x1 − cx·a, its E–W ones at z = cz·(m + ½)
export const LANE = 7; // an asphalt square down a suburb street: ten to a block's depth, twenty to its width
const SUB_A = Math.floor((SUBURB.x1 - SUBURB.x0) / SUBURB.cx);
const SUB_M = [Math.ceil((HILLS + 80) / SUBURB.cz) - 1, Math.floor((COAST - BEACH - 40) / SUBURB.cz)];
const EDGE = SUBURB.street / 2; // a lot's edge off its street's centre line

const boundsOf = (key) => {
  const [i, j] = key.split(',').map(Number);
  return { x0: i * TILE, x1: (i + 1) * TILE, z0: j * TILE, z1: (j + 1) * TILE };
};

export function pavingIn(key) {
  const t = boundsOf(key);
  const f = { asphalt: [], walks: [], corners: [], lines: [], dashes: [], zebras: [] };
  const put = (list, x, z, yaw, extra) => {
    if (x >= t.x0 && x < t.x1 && z >= t.z0 && z < t.z1) list.push(yaw == null ? { x, z, ...extra } : { x, z, yaw, ...extra });
  };
  suburb(t, f, put);
  const i0 = Math.floor((t.x0 - HALF) / CELL) - 1;
  const i1 = Math.ceil((t.x1 - HALF) / CELL);
  const j0 = Math.floor((t.z0 - HALF) / CELL) - 1;
  const j1 = Math.ceil((t.z1 - HALF) / CELL);
  for (let a = i0; a <= i1; a++)
    for (let b = j0; b <= j1; b++) {
      // the crossing at this corner of the grid, and the stretch of street east and south of it
      const cx = a * CELL + HALF;
      const cz = b * CELL + HALF;
      const east = segmentOk('x', cz, cx);
      const south = segmentOk('z', cx, cz);
      const west = segmentOk('x', cz, cx - CELL);
      const north = segmentOk('z', cx, cz - CELL);
      if (east || south || west || north) for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(f.asphalt, cx + (sx * SQUARE) / 2, cz + (sz * SQUARE) / 2);
      // a block's corner, rounded toward the crossing (the slab's kerbs are its −x and its +z)
      for (const [sx, sz, yaw] of [
        [1, -1, 0],
        [-1, -1, Math.PI / 2],
        [-1, 1, Math.PI],
        [1, 1, -Math.PI / 2],
      ])
        if (blockKind(a + (sx > 0 ? 1 : 0), b + (sz > 0 ? 1 : 0))) put(f.corners, cx + sx * MID, cz + sz * MID, yaw);
      if (east) put(f.zebras, cx + ZEBRA, cz, 0);
      if (west) put(f.zebras, cx - ZEBRA, cz, 0);
      if (south) put(f.zebras, cx, cz + ZEBRA, Math.PI / 2);
      if (north) put(f.zebras, cx, cz - ZEBRA, Math.PI / 2);
      for (const ns of [false, true]) {
        if (!(ns ? south : east)) continue;
        const at = (across, along) => (ns ? [cx + across, cz + along] : [cx + along, cz + across]);
        for (let k = SQUARE * 1.5; k < CELL - SQUARE; k += SQUARE) for (const s of [-1, 1]) put(f.asphalt, ...at((s * SQUARE) / 2, k));
        for (let k = HALF - 4 * LINE; k < HALF + 4 * LINE + 1; k += LINE) put(f.lines, ...at(0, k), ns ? Math.PI / 2 : 0);
        for (const s of [-1, 1]) {
          // (the block this pavement is the front of: none, and the road has only the ground beside it)
          const kind = ns ? blockKind(s < 0 ? a : a + 1, b + 1) : blockKind(a + 1, s < 0 ? b : b + 1);
          if (!kind) continue;
          const yaw = ns ? (s < 0 ? Math.PI / 2 : -Math.PI / 2) : s < 0 ? 0 : Math.PI;
          for (let k = ROAD + WALK + WALK / 2; k < CELL - ROAD - WALK; k += WALK) put(f.walks, ...at(s * MID, k), yaw);
        }
      }
    }
  return f;
}

// The suburb's streets within a tile: every crossing of its grid, the
// stretch of street south of it and the stretch west.
function suburb(t, f, put) {
  if (t.x0 > SUBURB.x1 + EDGE || t.x1 < SUBURB.x0 - EDGE) return;
  const { cx, cz } = SUBURB;
  const a0 = Math.max(0, Math.floor((SUBURB.x1 - t.x1) / cx) - 1);
  const a1 = Math.min(SUB_A - 1, Math.ceil((SUBURB.x1 - t.x0) / cx));
  const m0 = Math.max(SUB_M[0], Math.floor(t.z0 / cz - 0.5) - 1);
  const m1 = Math.min(SUB_M[1], Math.ceil(t.z1 / cz - 0.5));
  // a run of slabs from corner to corner, a whole number of them
  const slabs = (len) => {
    const n = Math.round(len / WALK);
    return { n, pitch: len / n, scale: len / n / WALK };
  };
  for (let a = a0; a <= a1; a++)
    for (let m = m0; m <= m1; m++) {
      const x = SUBURB.x1 - cx * a;
      const z = cz * (m + 0.5);
      put(f.asphalt, x, z, null, { size: LANE });
      for (const [sx, sz, yaw] of [
        [1, -1, 0],
        [-1, -1, Math.PI / 2],
        [-1, 1, Math.PI],
        [1, 1, -Math.PI / 2],
      ])
        put(f.corners, x + sx * (EDGE - WALK / 2), z + sz * (EDGE - WALK / 2), yaw);
      for (const ns of [true, false]) {
        // (south to the next crossing, or west to it; the last street of each has none beyond)
        if (ns ? m === SUB_M[1] : a === SUB_A - 1) continue;
        const len = ns ? cz : cx;
        const at = (across, along) => (ns ? [x + across, z + along] : [x - along, z + across]);
        for (let k = LANE; k < len - 1; k += LANE) put(f.asphalt, ...at(0, k), null, { size: LANE });
        for (let k = LANE * 2; k < len - LANE * 1.5; k += LANE * 2) put(f.dashes, ...at(0, k), ns ? Math.PI / 2 : 0);
        const run = slabs(len - 2 * EDGE);
        for (const s of [-1, 1]) {
          const yaw = ns ? (s < 0 ? Math.PI / 2 : -Math.PI / 2) : s < 0 ? 0 : Math.PI;
          for (let i = 0; i < run.n; i++) put(f.walks, ...at(s * (EDGE - WALK / 2), EDGE + run.pitch * (i + 0.5)), yaw, { scale: run.scale });
        }
      }
    }
}

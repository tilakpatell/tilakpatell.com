// The city's streets as the Downtown City MegaKit lays them, as plain data
// from ./map.js's grid (./pavingKit.js draws it): the asphalt, the kerbed
// pavements either side, the rounded corners at each crossing, the double
// yellow down the middle and a zebra across each way in. Pure and a tile at
// a time, as ./streetPlan.js's furniture is, so a test holds the pavements
// to the strip the walkers keep (7 to 10 m off the centre line), the
// asphalt under every lane, and nothing laid where there is no street.
//
//   pavingIn(key) → { asphalt, walks, corners, lines, zebras }
//     asphalt  [{ x, z }]        a square SQUARE across, its middle (two abreast)
//     walks    [{ x, z, yaw }]   a WALK-metre slab, its kerb (its +z) toward the street
//     corners  [{ x, z, yaw }]   a block's rounded corner at a crossing
//     lines    [{ x, z, yaw }]   6 m of double yellow (along its own x)
//     zebras   [{ x, z, yaw }]   a crossing's stripes (the road runs along its own x)
//
// A street is 20 m between the lots: the road to 7 m either side of its
// centre line, the pavement from there to 10. The asphalt runs the whole
// 20, under the pavements, so no slab's rounded corner shows the ground.

import { GRID, blockKind } from "./map";
import { TILE } from "./streetPlan";
import { segmentOk } from "./traffic";

const CELL = GRID.cell;
const HALF = CELL / 2;
export const SQUARE = GRID.street / 2; // an asphalt square: two abreast, near the kit's own 9 m so its grain keeps its size
export const WALK = 3; // the kit's pavement slab
const ROAD = 7; // the kerb, off the centre line
const MID = ROAD + WALK / 2; // a slab's middle
const ZEBRA = 9.4; // a zebra's middle, off its crossing's
const LINE = 6; // the kit's length of double yellow

const boundsOf = (key) => {
  const [i, j] = key.split(",").map(Number);
  return { x0: i * TILE, x1: (i + 1) * TILE, z0: j * TILE, z1: (j + 1) * TILE };
};

export function pavingIn(key) {
  const t = boundsOf(key);
  const f = { asphalt: [], walks: [], corners: [], lines: [], zebras: [] };
  const put = (list, x, z, yaw) => {
    if (x >= t.x0 && x < t.x1 && z >= t.z0 && z < t.z1)
      list.push(yaw == null ? { x, z } : { x, z, yaw });
  };
  const i0 = Math.floor((t.x0 - HALF) / CELL) - 1;
  const i1 = Math.ceil((t.x1 - HALF) / CELL);
  const j0 = Math.floor((t.z0 - HALF) / CELL) - 1;
  const j1 = Math.ceil((t.z1 - HALF) / CELL);
  for (let a = i0; a <= i1; a++)
    for (let b = j0; b <= j1; b++) {
      // the crossing at this corner of the grid, and the stretch of street east and south of it
      const cx = a * CELL + HALF;
      const cz = b * CELL + HALF;
      const east = segmentOk("x", cz, cx);
      const south = segmentOk("z", cx, cz);
      const west = segmentOk("x", cz, cx - CELL);
      const north = segmentOk("z", cx, cz - CELL);
      if (east || south || west || north)
        for (const sx of [-1, 1])
          for (const sz of [-1, 1])
            put(f.asphalt, cx + (sx * SQUARE) / 2, cz + (sz * SQUARE) / 2);
      // a block's corner, rounded toward the crossing (the slab's kerbs are its −x and its +z)
      for (const [sx, sz, yaw] of [
        [1, -1, 0],
        [-1, -1, Math.PI / 2],
        [-1, 1, Math.PI],
        [1, 1, -Math.PI / 2],
      ])
        if (blockKind(a + (sx > 0 ? 1 : 0), b + (sz > 0 ? 1 : 0)))
          put(f.corners, cx + sx * MID, cz + sz * MID, yaw);
      if (east) put(f.zebras, cx + ZEBRA, cz, 0);
      if (west) put(f.zebras, cx - ZEBRA, cz, 0);
      if (south) put(f.zebras, cx, cz + ZEBRA, Math.PI / 2);
      if (north) put(f.zebras, cx, cz - ZEBRA, Math.PI / 2);
      for (const ns of [false, true]) {
        if (!(ns ? south : east)) continue;
        const at = (across, along) =>
          ns ? [cx + across, cz + along] : [cx + along, cz + across];
        for (let k = SQUARE * 1.5; k < CELL - SQUARE; k += SQUARE)
          for (const s of [-1, 1]) put(f.asphalt, ...at((s * SQUARE) / 2, k));
        for (let k = HALF - 4 * LINE; k < HALF + 4 * LINE + 1; k += LINE)
          put(f.lines, ...at(0, k), ns ? Math.PI / 2 : 0);
        for (const s of [-1, 1]) {
          // (the block this pavement is the front of: none, and the road has only the ground beside it)
          const kind = ns
            ? blockKind(s < 0 ? a : a + 1, b + 1)
            : blockKind(a + 1, s < 0 ? b : b + 1);
          if (!kind) continue;
          const yaw = ns
            ? s < 0
              ? Math.PI / 2
              : -Math.PI / 2
            : s < 0
              ? 0
              : Math.PI;
          for (
            let k = ROAD + WALK + WALK / 2;
            k < CELL - ROAD - WALK;
            k += WALK
          )
            put(f.walks, ...at(s * MID, k), yaw);
        }
      }
    }
  return f;
}

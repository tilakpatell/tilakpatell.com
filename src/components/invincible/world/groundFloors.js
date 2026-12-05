// The city's ground floors as the Downtown City MegaKit builds them, as
// plain data from ./map.js's buildings (./groundKit.js draws them): along
// every wall that faces a street across its pavement, the kit's own first
// floor, a 2 m module at a time: the metal shopfront under a glass tower,
// the trim's green shopfronts under the stone, concrete and brick, a door
// in its frame in each wall with a step before it. Each module is fitted to
// the same grid as the painted bays above it (./facade.js: whole 4 m bays
// across the face, two modules a bay; the street's storey as tall as the
// tower's storeys), so the glass lines up with the storeys over it. Pure,
// a tile at a time, as ./streetLife.js's pavements are.
//
//   frontsOf(b) → [{ n: [nx, nz], len, yaw }]   the walls that face a street
//   floorsOf(b) → [{ model, x, z, yaw, sx, sy, id, door? }]   the modules, on the wall's line
//   floorsIn(world, key) → the same, every building whose middle is in the tile
//   SETS, STEP

import { GRID, LOT, blockKind } from './map';
import { isTenement, tileOf } from './streetPlan';

export const MODULE = 2; // the kit's first-floor module, metres across
const BAY = 4; // and the painted bays (./bays.js), two modules each
const STOREY = 3; // the kit's storey
const OUT = 0.03; // a module's front this far proud of the wall, over the painted bay
// what each set's first floor is made of: the window that fills it, the blank wall its ends
// may be, and the door's frame and door
export const SETS = {
  metal: { window: 'Metal_FirstFloor_Window', wall: 'Metal_FirstFloor_Wall', frame: 'DoorFrame_Metal_Single', door: 'Door_2' },
  trim: { window: 'Trim_FirstFloor_Window_001', wall: 'Trim_FirstFloor_Wall', frame: 'DoorFrame_Trim', door: 'Door_3' },
};
export const STEP = 'Entrance_Concrete_2x1';

const cellOf = (v) => Math.round(v / GRID.cell);
const hash = (a, b, c = 0) => {
  let h = Math.imul(Math.round(a * 10) | 0, 374761393) + Math.imul(Math.round(b * 10) | 0, 668265263) + Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// A building's walls that face a street across its pavement (within 5 m of
// its lot's edge). The outer city's brick tenements are the kit's whole
// buildings (./streetPlan.js), a warehouse has no shopfront, nor a building
// on a landmark's or a park's block.
export function frontsOf(b) {
  if (isTenement(b) || b.h < 9 || (b.zone === 'outer' && b.h < 17 && b.w > 40)) return [];
  const cx = cellOf(b.x) * GRID.cell;
  const cz = cellOf(b.z) * GRID.cell;
  if (blockKind(cellOf(b.x), cellOf(b.z)) !== 'built') return [];
  return [
    { n: [0, 1], gap: cz + LOT - (b.z + b.d / 2), len: b.w, yaw: 0 }, // south
    { n: [0, -1], gap: b.z - b.d / 2 - (cz - LOT), len: b.w, yaw: Math.PI }, // north
    { n: [1, 0], gap: cx + LOT - (b.x + b.w / 2), len: b.d, yaw: Math.PI / 2 }, // east
    { n: [-1, 0], gap: b.x - b.w / 2 - (cx - LOT), len: b.d, yaw: -Math.PI / 2 }, // west
  ].filter((w) => w.gap >= 0 && w.gap <= 5);
}

export function floorsOf(b) {
  const set = b.kind === 'glass' ? SETS.metal : SETS.trim;
  // (the street's storey as tall as the painted storeys: the tower's height in whole 3 m storeys)
  const sy = b.h / Math.max(1, Math.round(b.h / STOREY)) / STOREY;
  const out = [];
  frontsOf(b).forEach((w, wi) => {
    const bays = Math.max(1, Math.round(w.len / BAY));
    const n = bays * 2;
    const step = w.len / n;
    const sx = step / MODULE;
    // the door: a module near the wall's middle, not at either end
    const door = n >= 3 ? 1 + Math.floor(hash(b.x + wi, b.z, 50) * (n - 2)) : -1;
    for (let k = 0; k < n; k++) {
      const along = -w.len / 2 + step * (k + 0.5);
      // (the wall's own line, a hair out, then along it)
      const x = b.x + w.n[0] * (b.w / 2 + OUT) + (w.n[0] ? 0 : along);
      const z = b.z + w.n[1] * (b.d / 2 + OUT) + (w.n[1] ? 0 : along);
      const end = (k === 0 || k === n - 1) && n >= 6 && hash(b.x + wi, b.z + k, 51) < 0.5;
      const model = k === door ? set.frame : end ? set.wall : set.window;
      out.push({ model, x, z, yaw: w.yaw, sx, sy, id: b.id });
      if (k === door) {
        out.push({ model: set.door, x, z, yaw: w.yaw, sx, sy, id: b.id, door: true });
        // (a low step on the pavement before it: the kit's entrance, a fifth of its height)
        out.push({ model: STEP, x: x + w.n[0] * 0.02, z: z + w.n[1] * 0.02, yaw: w.yaw, sx, sy: 0.18, id: b.id });
      }
    }
  });
  return out;
}

// every building's ground floor, by the tile its middle is in (made once a world)
const byWorld = new WeakMap();
export function floorsIn(world, key) {
  if (!byWorld.has(world)) {
    const tiles = new Map();
    for (const b of world.buildings) {
      const list = floorsOf(b);
      if (!list.length) continue;
      const k = tileOf(b.x, b.z);
      if (!tiles.has(k)) tiles.set(k, []);
      tiles.get(k).push(...list);
    }
    byWorld.set(world, tiles);
  }
  return byWorld.get(world).get(key) ?? [];
}

// Reject distant systems before working out where every planet is on its orbit.
// Sector rows live for one streaming visit and their orbital elements stay fixed.
import { ORBIT } from '../../../lib/space/planetPlay.js';

export const planetRange = (radius) => radius * (ORBIT + 4) + 400;
const systemRanges = new WeakMap();
const sectorRanges = new WeakMap();
const EMPTY = [];
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const within = (centre, ship, reach) => {
  const x = centre[0] - ship[0];
  const y = centre[1] - ship[1];
  const z = centre[2] - ship[2];
  return x * x + y * y + z * z <= reach * reach;
};

function rangeOf(system) {
  if (!system.at) return Infinity;
  let reach = systemRanges.get(system);
  if (reach === undefined) {
    reach = 0;
    for (const p of system.planets ?? []) {
      const centre = p.centre ?? system.at;
      const offset = centre === system.at ? 0 : distance(centre, system.at);
      reach = Math.max(reach, offset + distance(p.at, centre) + planetRange(p.radius));
    }
    systemRanges.set(system, reach);
  }
  return reach;
}

export function withinPlanetRange(system, ship) {
  return !system.at || within(system.at, ship, rangeOf(system));
}

export function planetSystemsNear(sector, ship) {
  const systems = sector.systems ?? EMPTY;
  const origin = sector.origin;
  if (!origin || !systems.length) return systems;
  let reach = sectorRanges.get(sector);
  if (reach === undefined) {
    reach = 0;
    for (const system of systems) {
      if (!system.at) return systems;
      const offset = Math.max(...system.at.map((v, axis) => Math.abs(v - origin[axis])));
      reach = Math.max(reach, offset + rangeOf(system));
    }
    sectorRanges.set(sector, reach);
  }
  for (let axis = 0; axis < 3; axis++) if (Math.abs(ship[axis] - origin[axis]) > reach) return EMPTY;
  return systems;
}

export function withinCometRange(row, ship) {
  // At aphelion the furthest possible tail adds its length and its widest cross-section.
  return !Number.isFinite(row.extent) || !row.star || within(row.star, ship, row.extent + row.size * (row.tail + 4));
}

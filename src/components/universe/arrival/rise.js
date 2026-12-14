// Where a ship is as it comes back up out of a generated planet's flight: the map's half of the
// way out. The flight leaves by climbing (lib/land/flight/touchdown.js's climbOn) while the map is
// made behind it, and the map then has the same ship in the same climb, just clear of the air it
// left: no park off beside the planet, no start at home and a jump back out to it.
//
// The planet flight's page names only the planet (its link, /universe/E:…), not the spot flown
// from, so the side is the day's (toward its star, where the ship and the world behind it are lit;
// +x for a world with no star), level with the planet's middle as a dive begins. The nose is the
// climb's: CLIMB off the horizon there, so that far short of straight out, turned the way the
// planet goes round, and the speed the cruise's, flying on.
//
// Pure: no three.js, no scene. Tested beside.
//
//   CLIMB: rad off the local horizon the ship climbs at (touchdown.js's CLIMB_PITCH, the flight's)
//   risePose(dest, t) → { x, y, z, heading, speed } | null: dest a resolved place (resolve.js's: a
//     planet, a moon or a rogue world, with its `r`), t the map's time; null for anything with no
//     size or no place to be

import { AIR, ENTRY } from '../entry';
import { atTime } from '../places/ids';
import { SHIP, headingTo } from '../ship';

export const CLIMB = 0.9;

export function risePose(dest, t) {
  const at = dest ? atTime(dest, t) : null;
  if (!at || !(dest.r > 0)) return null;
  const star = dest.src?.system?.at ?? null;
  let nx = star ? star[0] - at[0] : 1;
  let nz = star ? star[2] - at[2] : 0;
  const l = Math.hypot(nx, nz);
  if (l > 1e-9) {
    nx /= l;
    nz /= l;
  } else {
    nx = 1;
    nz = 0;
  }
  const up = dest.r * AIR + ENTRY.clear;
  // (the nose: the way out turned toward the level tangent (−nz, nx) by the rest of the right angle)
  const off = Math.PI / 2 - CLIMB;
  const dx = nx * Math.cos(off) - nz * Math.sin(off);
  const dz = nz * Math.cos(off) + nx * Math.sin(off);
  return { x: at[0] + nx * up, y: at[1], z: at[2] + nz * up, heading: headingTo(dx, dz), speed: SHIP.cruise };
}

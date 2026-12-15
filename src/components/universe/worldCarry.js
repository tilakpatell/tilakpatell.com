// A ship at a hand-made world that goes round its star is carried with it,
// as a ship at a generated planet is (places/carry.js, whose rules these
// are): parked, coming in on the autopilot, landing or walking, it keeps its
// place beside the world while the world moves. Pure (no React, DOM or
// three.js), tested in Node.
//
// Why: a fandom's world moves about 0.2 units a second (4,100 out, a year of
// a day and a half). The ship is 0.26 long and parks 4 off the world's
// reach, so left alone it is a ship's length off its park in under two
// seconds and inside the world's moons within the hour. The frame is one
// world at a time (the trip's goal, else the world it is at), its motion
// taken between two times on the shared clock, so a page left in the
// background for an hour finds the ship where the world has gone.
//
// worldBody(id, at = worldAt) → { id, at, reach, park, move }: a row places/carry.js can carry by
//   (at: layout.js's live place; move(row, t): where the world is at t)
// deepBody(id) → the same for a deep star's planet (deep.js's DEEP_MOVERS: ember-1 …), parked where the
//   autopilot's deep stop is (its solid's reach + PARK_GAP.deep), moving by deep.js's deepAt; `found`, and
//   its carry zone worked out once (`zone`, places/carry.js's carryZone)
// wonderBody(id) → the same for a wonder that is a world going round (Aurelia, Glacia, the Wanderer: systems.js's
//   MOVERS that are deep.js's WONDERS), parked at as the autopilot parks at a wonder (its solid's reach +
//   PARK_GAP.deep), moving by systems.js's worldAt; `found`, as a deep star's planet is, with its zone
// WORLD_BODIES → systems.js's MOVERS, the deep stars’ planets and the moving Solar System bodies
// besideOf(ship, bodies, t, was = null) → the id of the found body the ship is beside at t: `was` while
//   the ship is still in that one's carry zone, else the one whose zone has all of the ship's motion
//   that it is least far past the park of; null when none
// createWorldCarry(bodies = WORLD_BODIES) → { step(ship, { here, going, t, dt }) → ship, beside(), frames(), since(t), reset() }
//   step: the ship carried from the last step's time to t (the same object when that is nothing,
//   and on the first step: there is no time to carry from); here: the world it is at, going: where
//   a trip is taking it (ids; anything that is no mover is no frame). With no `here`, the frame
//   is the found body it is beside (besideOf, where the bodies were at the last step's time: after
//   an hour away the ship is where its planet was, not where it is now); beside() is that body's id
//   (the save's place, arrival/firstMinute.js), or null; since(t): a ship just put down where the worlds
//   were at t (a spawn, placed by the worlds' clock), carried on its next step from t, not from that step's
//   own time: on a slow first frame the world has gone on since it was placed beside it
//
// Why a deep star's planet is found and a world is not: the scene's `at` (ship.js's orbiting) is
// the hand-made worlds' alone, and a deep star's planet is no place of its own to be at (no card,
// no market, no arrival). Unfound, a ship parked at one was left where the planet had been, and
// the planet came back round through it. A wonder going round is found for the same reason: the
// scene's `at` is never a wonder.

import { POSITIONS, REACH } from './layout';
import { PARK_GAP } from './ship';
import { MOVERS, worldAt } from './systems';
import { DEEP_MOVERS, DEEP_SOLIDS, deepAt } from './deep';
import { SOLAR_MOVERS, solarAt } from './solarSystem';
import { SOLAR_SOLIDS } from './solarGoals';
import { carry, carryFrames, carryZone, frameOf } from './places/carry';

export function worldBody(id, at = worldAt) {
  const scratch = [0, 0, 0];
  return { id, at: POSITIONS[id], reach: REACH[id], park: REACH[id] + PARK_GAP.near, move: (row, t) => at(id, t, scratch) };
}

// (they go round at three units a second or so, on the same clock: a ship parked at one is left a ship's
// length behind in a tenth of a second, and the planet comes back round through its park)
export function deepBody(id) {
  const solid = DEEP_SOLIDS.find((o) => o.id === id);
  const scratch = [0, 0, 0];
  const body = { id, at: solid.at, reach: solid.reach, park: solid.reach + PARK_GAP.deep, move: (row, t) => deepAt(id, t, scratch), found: true };
  return { ...body, zone: carryZone(body) };
}

// (they go round slowly, a tenth of a unit a second, 21,600 to 40,000 out: still a ship's length off its park in a few
// seconds, and a page left an hour finds it 300 behind)
export function wonderBody(id, at = worldAt) {
  const solid = DEEP_SOLIDS.find((o) => o.id === id);
  const scratch = [0, 0, 0];
  const body = { id, at: solid.at, reach: solid.reach, park: solid.reach + PARK_GAP.deep, move: (row, t) => at(id, t, scratch), found: true };
  return { ...body, zone: carryZone(body) };
}

// Solar parks are farther out than the deep stars’ parks. Carry the ship
// from that exact distance, including through a pause or a background tab.
function solarBody(id) {
  const { at, reach, park } = SOLAR_SOLIDS.find((s) => s.id === id);
  const scratch = [0, 0, 0];
  const body = { id, at, reach, park, move: (row, t) => solarAt(id, t, scratch), found: true };
  return { ...body, zone: carryZone(body) };
}

export const WORLD_BODIES = [...MOVERS.map((id) => (POSITIONS[id] ? worldBody(id) : wonderBody(id))), ...DEEP_MOVERS.map(deepBody), ...SOLAR_MOVERS.map(solarBody)];

// (it runs every frame: a deep star has two planets, and Ember's outer one passes the inner one's park
// 122 off once in twenty minutes, inside its own zone, so the one the ship is beside is kept while the
// ship is still in its zone, and else the nearest to its park is taken)
export function besideOf(ship, bodies, t, was = null) {
  let best = null;
  let bd = Infinity;
  for (const b of bodies) {
    if (!b.found) continue;
    const c = b.move(b, t);
    const d = Math.hypot(ship.x - c[0], ship.y - c[1], ship.z - c[2]);
    if (b.id === was && d < b.zone.outer) return was;
    if (d < b.zone.inner && d - b.park < bd) {
      best = b.id;
      bd = d - b.park;
    }
  }
  return best;
}

export function createWorldCarry(bodies = WORLD_BODIES) {
  let frames = [];
  let last = null;
  let beside = null;
  return {
    step(ship, { here = null, going = null, t, dt = 0 }) {
      if (!ship) return ship;
      beside = here === null ? besideOf(ship, bodies, last ?? t, beside) : null;
      frames = carryFrames(frames, frameOf(bodies, { here: here ?? beside, going }), dt);
      const out = last === null ? ship : carry(ship, frames, last, t);
      last = t;
      return out;
    },
    beside: () => beside,
    frames: () => frames,
    since(t) {
      frames = [];
      last = t;
      beside = null;
    },
    reset() {
      frames = [];
      last = null;
      beside = null;
    },
  };
}

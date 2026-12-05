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
// WORLD_BODIES → a body for each of systems.js's MOVERS, then each deep star's planet
// besideOf(ship, bodies, t, was = null) → the id of the found body the ship is beside at t: `was` while
//   the ship is still in that one's carry zone, else the one whose zone has all of the ship's motion
//   that it is least far past the park of; null when none
// createWorldCarry(bodies = WORLD_BODIES) → { step(ship, { here, going, t, dt }) → ship, since(t, here), beside(), frames(), reset() }
//   step: the ship carried from the last step's time to t (the same object when that is nothing,
//   and on the first step, unless since() said when the ship was placed: there is no time to carry from);
//   since(t, here = null): the ship has just been put where it is, beside the worlds as they were at t
//   (a spawn at a park, a save resumed), at the world `here` if any: the next step carries it from then.
//   A scene places its ship as it is made and draws its first frame when its models are in, a second
//   later or a minute; a station goes a unit a second, so without this the first frame finds the
//   station gone on and the ship left where it was, inside the station's reach; here: the world it is at, going: where
//   a trip is taking it (ids; anything that is no mover is no frame). With no `here`, the frame
//   is the found body it is beside (besideOf, where the bodies were at the last step's time: after
//   an hour away the ship is where its planet was, not where it is now); beside() is that body's id
//   (the save's place, arrival/firstMinute.js), or null
//
// Why a deep star's planet is found and a world is not: the scene's `at` (ship.js's orbiting) is
// the hand-made worlds' alone, and a deep star's planet is no place of its own to be at (no card,
// no market, no arrival). Unfound, a ship parked at one was left where the planet had been, and
// the planet came back round through it.

import { POSITIONS, REACH } from './layout';
import { PARK_GAP } from './ship';
import { MOVERS, worldAt } from './systems';
import { DEEP_MOVERS, DEEP_SOLIDS, deepAt } from './deep';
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

export const WORLD_BODIES = [...MOVERS.map((id) => worldBody(id)), ...DEEP_MOVERS.map(deepBody)];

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
  let placed = null;
  return {
    since(t, here = null) {
      last = t;
      placed = here;
      frames = [];
    },
    step(ship, { here = null, going = null, t, dt = 0 }) {
      if (!ship) return ship;
      // (the first step after it was placed: at the world it was placed at, whatever the scene has made of it since)
      here ??= placed;
      placed = null;
      beside = here === null ? besideOf(ship, bodies, last ?? t, beside) : null;
      frames = carryFrames(frames, frameOf(bodies, { here: here ?? beside, going }), dt);
      const out = last === null ? ship : carry(ship, frames, last, t);
      last = t;
      return out;
    },
    beside: () => beside,
    frames: () => frames,
    reset() {
      frames = [];
      last = null;
      beside = null;
      placed = null;
    },
  };
}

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
//   autopilot's deep stop is (its solid's reach + PARK_GAP.deep), moving by deep.js's deepAt
// WORLD_BODIES → a body for each of systems.js's MOVERS, then each deep star's planet
// createWorldCarry(bodies = WORLD_BODIES) → { step(ship, { here, going, t, dt }) → ship, frames(), reset() }
//   step: the ship carried from the last step's time to t (the same object when that is nothing,
//   and on the first step: there is no time to carry from); here: the world it is at, going: where
//   a trip is taking it (ids; anything that is no mover is no frame)

import { POSITIONS, REACH } from './layout';
import { PARK_GAP } from './ship';
import { MOVERS, worldAt } from './systems';
import { DEEP_MOVERS, DEEP_SOLIDS, deepAt } from './deep';
import { carry, carryFrames, frameOf } from './places/carry';

export function worldBody(id, at = worldAt) {
  const scratch = [0, 0, 0];
  return { id, at: POSITIONS[id], reach: REACH[id], park: REACH[id] + PARK_GAP.near, move: (row, t) => at(id, t, scratch) };
}

// (they go round at three units a second or so, on the same clock: a ship parked at one is left a ship's
// length behind in a tenth of a second, and the planet comes back round through its park)
export function deepBody(id) {
  const solid = DEEP_SOLIDS.find((o) => o.id === id);
  const scratch = [0, 0, 0];
  return { id, at: solid.at, reach: solid.reach, park: solid.reach + PARK_GAP.deep, move: (row, t) => deepAt(id, t, scratch) };
}

export const WORLD_BODIES = [...MOVERS.map((id) => worldBody(id)), ...DEEP_MOVERS.map(deepBody)];

export function createWorldCarry(bodies = WORLD_BODIES) {
  let frames = [];
  let last = null;
  return {
    step(ship, { here = null, going = null, t, dt = 0 }) {
      if (!ship) return ship;
      frames = carryFrames(frames, frameOf(bodies, { here, going }), dt);
      const out = last === null ? ship : carry(ship, frames, last, t);
      last = t;
      return out;
    },
    frames: () => frames,
    reset() {
      frames = [];
      last = null;
    },
  };
}

// The Star Destroyer as one ship to walk: where every room of the tour sits
// inside the real hull, the people who walk it at their true sizes, and the
// lifts that make its distances walkable. Pure: plain numbers in the hull's
// own frame (lib/three/destroyer's model: metres, +y up, bow at −z 800,
// stern at +z 800). The rooms the owner made are placed whole, never resized.
//
//   PEOPLE: { vader, piett, crew } → { height, eye, stride, walk }   metres, metres a second
//   SIZES: what a person meets: a door's clear height and width, a rail's height, a seat's,
//     a console's, a stair's rise, a lift car's floor
//   ROOMS: { [id]: { at: [x, y, z], size: [w, h, d], deck, made } }
//     at: the room's own origin (its floor's middle, as its builder draws it) in the hull's frame;
//     size: its width, height and depth in metres; off: where its box's middle lies from its
//     origin, on z (the bridge's origin is forward of its middle); deck: the lift stop that serves it;
//     made: 'owner' for a room he built, 'site' for one added since
//   HULL: the hull's box, and halfBeam(z): its half width at a station (the wedge's plan)
//   inHull(point) → bool; roomInHull(id) → bool: all eight corners inside the wedge's plan and the box
//   LIFTS: { [id]: { stops: [{ deck, at }], speed } }; rideSeconds(lift, from, to)
//   wayBetween(a, b) → { walk: metres, ride: seconds, seconds }   by the corridors and the lifts
//   UNPLACED: rooms that are not yet at a true place, each with why (the walkable ship's open work)

import { BRIDGE_AT, GUNNERY_AT } from './bow';

const person = (height) => Object.freeze({ height, eye: Math.round(height * 0.935 * 100) / 100, stride: Math.round(height * 0.415 * 100) / 100, walk: 1.4 });
export const PEOPLE = Object.freeze({ vader: person(2.02), piett: person(1.73), crew: person(1.8) });

export const SIZES = Object.freeze({
  door: Object.freeze({ clear: 2.1, width: 1.0 }),
  rail: 1.1,
  seat: 0.5,
  console: 0.78,
  stair: 0.18,
  lift: Object.freeze([2.4, 2.4]),
});

// The model's own box, and its plan: a wedge from the bow's point to its full beam at the stern.
export const HULL = Object.freeze({ min: Object.freeze([-485, -140.7, -800]), max: Object.freeze([485, 346.9, 800]), length: 1600 });
export const halfBeam = (z) => Math.max(0, Math.min(1, (z - HULL.min[2]) / HULL.length)) * HULL.max[0];
export const inHull = ([x, y, z]) => y >= HULL.min[1] && y <= HULL.max[1] && z >= HULL.min[2] && z <= HULL.max[2] && Math.abs(x) <= halfBeam(z);

const room = (at, size, deck, made, off = 0) => Object.freeze({ at: Object.freeze(at), size: Object.freeze(size), deck, made, off });
// a room's box in the hull's frame: its middle on the deck's plan, its floor's height, its size
export const boxOf = (r) => ({ x: r.at[0], y: r.at[1], z: r.at[2] + r.off, w: r.size[0], h: r.size[1], d: r.size[2] });
// The bridge's deck is the tower head's; the passage runs aft from its door at the same height;
// the gunnery room is in the foremost port turret's stack; the hangar's flight deck lies over the
// hull's ventral bay (the model's aperture runs z −200 … −25, its lip at y −60), flight control
// behind its aft wall.
const HANGAR_AT = [0, -52, -112];
export const ROOMS = Object.freeze({
  // (the bridge runs from its windows at −12 to its door at +9.5 of its own origin)
  bridge: room([...BRIDGE_AT], [24, 4.3, 21.5], 'command', 'owner', -1.25),
  corridor: room([BRIDGE_AT[0], BRIDGE_AT[1], BRIDGE_AT[2] + 9.5 + 18.25], [4.8, 3.6, 36.5], 'command', 'owner'),
  gunnery: room([...GUNNERY_AT], [11.2, 3.3, 11.2], 'battery', 'site'),
  hangar: room(HANGAR_AT, [36.8, 21.5, 60.3], 'flight', 'owner'),
  control: room([HANGAR_AT[0], HANGAR_AT[1] + 9.4, HANGAR_AT[2] + 30.7 + 3.35], [15, 3.2, 6.7], 'flight', 'site'),
});
export function roomInHull(id) {
  const r = ROOMS[id];
  if (!r) return false;
  const b = boxOf(r);
  for (const sx of [-1, 1]) for (const sy of [0, 1]) for (const sz of [-1, 1]) {
    if (!inHull([b.x + (sx * b.w) / 2, b.y + sy * b.h, b.z + (sz * b.d) / 2])) return false;
  }
  return true;
}

// Rooms with no true place yet, and why: the walkable ship's open work.
export const UNPLACED = Object.freeze({
  training: 'off the passage by its C6 hatch: to be placed beside it once the passage has real length',
  deck: 'the command deck of the corridor kit (components/universe/aboard): a deck of its own, below the bridge',
  cockpit: 'a fighter’s own seat: it moves with its fighter, in the hangar',
});

// The lifts: a car ridden between decks. The tower lift serves the bridge's deck, the battery
// deck and the flight deck down the tower's axis; the battery deck's cross passage runs out to the
// port turrets from its stop.
const stop = (deck, at) => Object.freeze({ deck, at: Object.freeze(at) });
export const LIFTS = Object.freeze({
  tower: Object.freeze({
    speed: 14,
    stops: Object.freeze([
      stop('command', [0, ROOMS.corridor.at[1], ROOMS.corridor.at[2] + 18.25]),
      stop('battery', [0, GUNNERY_AT[1], ROOMS.corridor.at[2] + 18.25]),
      stop('flight', [0, HANGAR_AT[1], ROOMS.corridor.at[2] + 18.25]),
    ]),
  }),
});
const stopOf = (lift, deck) => LIFTS[lift]?.stops.find((s) => s.deck === deck) ?? null;
// a car gathers and sheds its speed over two seconds each: a ride is never under four
export function rideSeconds(lift, from, to) {
  const a = stopOf(lift, from), b = stopOf(lift, to);
  if (!a || !b) return Infinity;
  if (from === to) return 0;
  return Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]) / LIFTS[lift].speed + 4;
}

const flat = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]);
// From one room's origin to another's: on foot along its own deck to the lift, the ride, and on
// foot from the lift to the room (a deck's passages run square to the hull: across, then along).
export function wayBetween(a, b, who = PEOPLE.crew) {
  const A = ROOMS[a], B = ROOMS[b];
  if (!A || !B) return null;
  if (A.deck === B.deck) {
    const walk = Math.abs(A.at[0] - B.at[0]) + Math.abs(A.at[2] - B.at[2]);
    return { walk, ride: 0, seconds: walk / who.walk };
  }
  const up = stopOf('tower', A.deck), down = stopOf('tower', B.deck);
  const square = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[2] - q[2]);
  const walk = square(A.at, up.at) + square(down.at, B.at);
  const ride = rideSeconds('tower', A.deck, B.deck);
  return { walk, ride, seconds: walk / who.walk + ride, crow: flat(A.at, B.at) };
}

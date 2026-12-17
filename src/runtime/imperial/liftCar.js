// The Star Destroyer's lift, as a car that is ridden: where it is in the hull
// at every moment of a ride, which deck its door stands at, and what its wall
// panel offers. The plan is ./shipPlan.js's (LIFTS.tower: one car that runs
// down the tower and along the spine, a lobby at each room's door, and
// rideSeconds, which a ride here takes to the frame). Pure.
//
//   CAR: { half, height, reach, door, panel }   the car's own metres: half its 2.4 m floor, its roof,
//     how far from its middle a body's middle walks, its door's clear half width, and its wall
//     panel (proud of the port wall: its face's x, its middle's z and height, how tall it is, and the
//     rows' heights, one a deck)
//   DECKS: [{ deck, room, name }]   the car's stops, in the panel's order, top row first (command, battery,
//     flight control, flight: as they stand in the ship, the highest first)
//   DOORS: the car's door at each stop as a walked join (./shipWalk.js's shape, with `deck`):
//     the room's threshold (its aft door) and the car's own (its forward door)
//   placeAt(deck) → [x, y, z]   the car's floor middle in the hull's frame, docked at a deck
//   createCar(deck = 'command') → car
//     car.deck: the deck it stands at, or is bound for;  car.phase: 'docked' | 'shutting' | 'riding' | 'opening'
//     car.call(deck): the car stood at a deck at once (a walker who came another way finds it there)
//     car.ride(deck) → bool: shut the door and go (false: already there, or under way)
//     car.step(dt, ready = true) → 'left' | 'arrived' | null   `ready`: the deck's room stands built;
//       a car at its stop keeps its door shut until it is
//     car.at() → [x, y, z]; car.velocity() → [x, y, z] m/s; car.share() → 0 … 1 of the ride done
//     car.open() → 0 … 1   how far the door stands open (the doorway is passable at 1)
//   pick(eye: [x, y, z], yaw, pitch) → deck | null   the panel's row the walker looks at, within reach
//
// A ride runs the shafts square to the hull: down (or up), across, then along, gathering its speed
// over two seconds and shedding it over two, with a second for the door at each end: rideSeconds.

import { LIFTS, rideSeconds } from './shipPlan';

export const CAR = Object.freeze({
  half: 1.2, height: 3.1, reach: 0.85, door: 0.9,
  panel: Object.freeze({ x: -1.06, z: 0.25, mid: 1.44, tall: 0.78, rows: Object.freeze([1.71, 1.53, 1.35, 1.17]), w: 0.36, h: 0.14, arm: 1.9 }),
});
export const DECKS = Object.freeze([
  Object.freeze({ deck: 'command', room: 'corridor', name: 'Command deck' }),
  Object.freeze({ deck: 'battery', room: 'batteryway', name: 'Battery deck' }),
  Object.freeze({ deck: 'control', room: 'control', name: 'Flight control' }),
  Object.freeze({ deck: 'flight', room: 'flightway', name: 'Flight deck' }),
]);
const LIFT = LIFTS.tower;
const RAMP = 2, DOOR = 1;
const stopAt = (deck) => LIFT.stops.find((s) => s.deck === deck)?.at ?? null;
// (the car stands aft of its lobby: its forward door at the lobby's edge)
export const placeAt = (deck) => (stopAt(deck) ? [stopAt(deck)[0], stopAt(deck)[1], stopAt(deck)[2] + CAR.half] : null);

const side = (room, x, z, out, y = 0) => Object.freeze({ room, x, z, out, y });
// each room's own aft door (the edge of its walked floor), and the car's forward door
// (flight control's hatch is in the hangar's frame, on its deck 9.4 m up)
const THRESHOLD = Object.freeze({ corridor: [17.3, 1.2], batteryway: [17.3, 1.2], control: [36.9, 1.0, 9.4], flightway: [17.3, 1.2] });
export const DOORS = Object.freeze(DECKS.map(({ deck, room }) => Object.freeze({
  id: 'lift-' + deck, kind: 'lift', deck, half: Math.min(CAR.door, THRESHOLD[room][1]),
  a: side(room, 0, THRESHOLD[room][0], 1, THRESHOLD[room][2] ?? 0), b: side('lift', 0, -CAR.reach, -1),
})));

// how far along a run of `length` metres the car is `t` seconds into it
function along(length, t) {
  const v = LIFT.speed;
  const total = length / v + RAMP;
  // (a run too short to reach its speed eases over the same seconds, and is at rest when the door opens)
  if (length < v * RAMP) return length * smooth(Math.max(0, Math.min(1, t / total)));
  if (t <= 0) return 0;
  if (t >= total) return length;
  if (t < RAMP) return (v * t * t) / (2 * RAMP);
  if (t > total - RAMP) return length - (v * (total - t) ** 2) / (2 * RAMP);
  return (v * RAMP) / 2 + v * (t - RAMP);
}
const smooth = (x) => x * x * (3 - 2 * x);

export function createCar(deck = 'command') {
  let from = deck, t = 0, total = 0, length = 0, legs = [0, 0, 0];
  const car = {
    deck, phase: 'docked',
    call(to) {
      if (!stopAt(to)) return;
      car.deck = from = to;
      car.phase = 'docked';
      t = 0;
    },
    ride(to) {
      if (car.phase !== 'docked' || to === car.deck || !stopAt(to)) return false;
      const a = placeAt(car.deck), b = placeAt(to);
      from = car.deck;
      car.deck = to;
      legs = [b[1] - a[1], b[0] - a[0], b[2] - a[2]];
      length = legs.reduce((sum, l) => sum + Math.abs(l), 0);
      total = rideSeconds('tower', from, to);
      t = 0;
      car.phase = 'shutting';
      return true;
    },
    step(dt, ready = true) {
      if (car.phase === 'docked') return null;
      const was = car.phase;
      // (the door does not open on a deck that is not there yet)
      t = Math.min(t + dt, ready ? total : total - DOOR);
      car.phase = t < DOOR ? 'shutting' : t < total - DOOR ? 'riding' : t < total ? 'opening' : 'docked';
      if (car.phase === 'docked') {
        from = car.deck;
        return 'arrived';
      }
      return was === 'shutting' && car.phase === 'riding' ? 'left' : null;
    },
    share: () => (car.phase === 'docked' ? 1 : Math.max(0, Math.min(1, (t - DOOR) / Math.max(1e-6, total - 2 * DOOR)))),
    open: () => (car.phase === 'docked' ? 1 : car.phase === 'shutting' ? 1 - t / DOOR : car.phase === 'opening' ? 1 - (total - t) / DOOR : 0),
    at(time = t) {
      const a = placeAt(from);
      if (car.phase === 'docked' || from === car.deck) return placeAt(car.deck);
      let left = along(length, time - DOOR);
      // down the shaft, across, then along the spine: the order of the plan's ride
      const out = [a[0], a[1], a[2]];
      for (const [axis, leg] of [[1, legs[0]], [0, legs[1]], [2, legs[2]]]) {
        const go = Math.min(Math.abs(leg), left);
        out[axis] += Math.sign(leg) * go;
        left -= go;
      }
      return out;
    },
    velocity() {
      if (car.phase !== 'riding') return [0, 0, 0];
      const h = 0.05, p = car.at(t - h), q = car.at(t + h);
      return q.map((v, i) => (v - p[i]) / (2 * h));
    },
  };
  return car;
}

// The row of the panel a walker looks at: the eye's ray met with the port wall, within an arm.
export function pick([x, y, z], yaw, pitch) {
  const { panel } = CAR;
  // (the camera looks down −z at yaw 0, and to port, −x, at yaw +π/2)
  const dx = -Math.sin(yaw) * Math.cos(pitch), dy = Math.sin(pitch), dz = -Math.cos(yaw) * Math.cos(pitch);
  if (dx >= -0.2) return null;
  const s = (panel.x - x) / dx;
  if (s <= 0 || s > panel.arm) return null;
  const hy = y + dy * s, hz = z + dz * s;
  if (Math.abs(hz - panel.z) > panel.w / 2) return null;
  const row = panel.rows.findIndex((r) => Math.abs(hy - r) <= panel.h / 2 + 0.02);
  return row < 0 ? null : DECKS[row].deck;
}

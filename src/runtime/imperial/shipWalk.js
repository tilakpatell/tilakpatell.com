// The Star Destroyer walked as one ship: the one frame every room stands in,
// and the joins a walker crosses on foot. A room is built in its own metres
// round its own origin (./bow.js: the room's frame is the hull's, moved and
// turned by nothing), so a point in a room is a point in the hull by adding
// the room's place (./shipPlan.js's ROOMS), and the walker who steps through
// a doorway is at the same place in the ship on its far side. Pure.
//
//   toHull(room, [x, y, z]) → [x, y, z] | null   a room's point in the hull's frame (null: a room with no true place yet)
//   FRAME: a room built in another's frame (flight control, in the hangar's)
//   toRoom(room, [x, y, z]) → [x, y, z] | null   and back
//   JOINS: [{ id, kind: 'door', half, a: { room, x, z, plane, out }, b: { … } }]
//     a doorway two rooms share, as each room meets it: the middle of its threshold in the room's
//     own metres (the edge of the room's walked floor), the z of the door's plane (where its leaves
//     stand: one plane, drawn by each room), `out` the sign of z a walker leaves by, `half` half
//     the doorway's clear width. A side with no plane (a lift's door) is crossed at its threshold.
//   crossing(room, x, z, dz, joins?) → { join, from, to } | null
//     standing at the door's plane (./deckDoor.js: its floor is walked while it stands open),
//     inside its width, and walking out through it (dz: the step's z)
//   arrive(to, from, x) → { room, x, z }   where that walker stands on the far side: the same
//     place across the ship, just inside the far door's plane
//   gap(join) → metres of the hull between the two thresholds (the doorway's own depth, crossed in the step)
//   walked(a, b) → bool   whether two rooms are joined by a doorway that is walked
//   layoutOf(joins) → the placed rooms and those doorways in lib/rooms/stream.js's shape (rooms, doors),
//     for plan(): a room a doorway away is built before it is reached, one out of reach is freed.
//     SHIP: the layout of JOINS alone. A lift's ride is no door (the decks it joins are far apart),
//     as the streamer has it: the car (./liftCar.js) is a room with the one door, at the deck it
//     stands at or is bound for.

import { ROOMS } from './shipPlan';
import { planeOf } from './deckDoor';

// (flight control is built in the hangar's own frame, its deck 9.4 m up: its points are the hangar's)
export const FRAME = Object.freeze({ control: 'hangar' });
const place = (room) => ROOMS[FRAME[room] ?? room]?.at ?? null;
export const toHull = (room, p) => (place(room) ? p.map((v, i) => v + place(room)[i]) : null);
export const toRoom = (room, p) => (place(room) ? p.map((v, i) => v - place(room)[i]) : null);

const side = (room, x, z, out, plane = z) => Object.freeze({ room, x, z, plane, out });
// The bridge's aft door and the passage's forward door are one doorway: the
// passage is placed door to door behind the bridge (ROOMS.corridor). The
// bridge's leaves stand at 9.09 (bridge.js's ENTRANCE), the passage's at
// −17.99 (corridor.js's CORRIDOR_DOOR): one door, each room's own leaves.
export const JOINS = Object.freeze([
  Object.freeze({ id: 'bridge-aft', kind: 'door', half: 1.15, a: side('bridge', 0, 8.05, 1, 9.09), b: side('corridor', 0, -17.3, -1, -17.99) }),
]);

const EDGE = 0.06; // how near its threshold a walker pressed against it stands
const INSIDE = 0.05; // how far inside the far threshold they arrive

export function crossing(room, x, z, dz, joins = JOINS) {
  for (const join of joins) {
    for (const [from, to] of [[join.a, join.b], [join.b, join.a]]) {
      if (from.room !== room || dz * from.out <= 0) continue;
      if (Math.abs(x - from.x) <= join.half && (z - planeOf(from)) * from.out >= -EDGE) return { join, from, to };
    }
  }
  return null;
}

// (the two thresholds' middles are one line across the ship, so the walker keeps their place across it)
export function arrive(to, from, x) {
  const tidy = (v) => Math.round(v * 1e6) / 1e6;
  return { room: to.room, x: tidy(to.x + (x - from.x)), z: tidy(planeOf(to) - to.out * INSIDE) };
}

export function gap(join) {
  const a = toHull(join.a.room, [join.a.x, 0, join.a.z]);
  const b = toHull(join.b.room, [join.b.x, 0, join.b.z]);
  return a && b ? Math.hypot(a[0] - b[0], a[2] - b[2]) : Infinity;
}

export const walked = (a, b, joins = JOINS) => joins.some((j) => (j.a.room === a && j.b.room === b) || (j.a.room === b && j.b.room === a));

export function layoutOf(joins = JOINS) {
  const rooms = new Map(Object.keys(ROOMS).map((id) => [id, { id, kind: 'room', doors: [] }]));
  const doors = new Map();
  for (const j of joins) {
    doors.set(j.id, { id: j.id, kind: j.kind, a: j.a.room, b: j.b.room });
    for (const id of [j.a.room, j.b.room]) {
      if (!rooms.has(id)) rooms.set(id, { id, kind: 'room', doors: [] });
      rooms.get(id).doors.push(j.id);
    }
  }
  return Object.freeze({ rooms, doors });
}
export const SHIP = layoutOf();

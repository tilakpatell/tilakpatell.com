// The Star Destroyer walked as one ship: the one frame every room stands in,
// and the joins a walker crosses on foot. A room is built in its own metres
// round its own origin (./bow.js: the room's frame is the hull's, moved and
// turned by nothing), so a point in a room is a point in the hull by adding
// the room's place (./shipPlan.js's ROOMS), and the walker who steps through
// a doorway is at the same place in the ship on its far side. Pure.
//
//   toHull(room, [x, y, z]) → [x, y, z] | null   a room's point in the hull's frame (null: a room with no true place yet)
//   toRoom(room, [x, y, z]) → [x, y, z] | null   and back
//   JOINS: [{ id, kind: 'door', half, a: { room, x, z, out }, b: { … } }]
//     a doorway two rooms share, as each room meets it: the middle of its threshold in the room's
//     own metres (the edge of the room's walked floor), `out` the sign of z a walker leaves by,
//     `half` half the doorway's clear width
//   crossing(room, x, z, dz, joins?) → { join, from, to } | null
//     standing on a threshold, inside its width, and walking out through it (dz: the step's z)
//   arrive(to, from, x) → { room, x, z }   where that walker stands on the far side: the same
//     place across the ship, just inside the far room's threshold
//   gap(join) → metres of the hull between the two thresholds (the doorway's own depth, crossed in the step)
//   walked(a, b) → bool   whether two rooms are joined by a doorway that is walked
//   SHIP: the placed rooms and their walked doorways in lib/rooms/stream.js's shape (rooms, doors),
//     for plan(): a room a doorway away is built before it is reached, one out of reach is freed.
//     A lift is no door (the decks it joins are far apart), as the streamer has it.

import { ROOMS } from './shipPlan';

const place = (room) => ROOMS[room]?.at ?? null;
export const toHull = (room, p) => (place(room) ? p.map((v, i) => v + place(room)[i]) : null);
export const toRoom = (room, p) => (place(room) ? p.map((v, i) => v - place(room)[i]) : null);

const side = (room, x, z, out) => Object.freeze({ room, x, z, out });
// The bridge's aft door and the passage's forward door are one doorway: the
// passage is placed door to door behind the bridge (ROOMS.corridor).
export const JOINS = Object.freeze([
  Object.freeze({ id: 'bridge-aft', kind: 'door', half: 1.2, a: side('bridge', 0, 8.05, 1), b: side('corridor', 0, -17.3, -1) }),
]);

const EDGE = 0.06; // how near its threshold a walker pressed against it stands
const INSIDE = 0.05; // how far inside the far threshold they arrive

export function crossing(room, x, z, dz, joins = JOINS) {
  for (const join of joins) {
    for (const [from, to] of [[join.a, join.b], [join.b, join.a]]) {
      if (from.room !== room || dz * from.out <= 0) continue;
      if (Math.abs(x - from.x) <= join.half && (z - from.z) * from.out >= -EDGE) return { join, from, to };
    }
  }
  return null;
}

export function arrive(to, from, x) {
  const hull = toHull(from.room, [x, 0, from.z]);
  const local = hull && toRoom(to.room, hull);
  return { room: to.room, x: local ? local[0] : to.x + (x - from.x), z: to.z - to.out * INSIDE };
}

export function gap(join) {
  const a = toHull(join.a.room, [join.a.x, 0, join.a.z]);
  const b = toHull(join.b.room, [join.b.x, 0, join.b.z]);
  return a && b ? Math.hypot(a[0] - b[0], a[2] - b[2]) : Infinity;
}

export const walked = (a, b, joins = JOINS) => joins.some((j) => (j.a.room === a && j.b.room === b) || (j.a.room === b && j.b.room === a));

export const SHIP = (() => {
  const rooms = new Map(Object.keys(ROOMS).map((id) => [id, { id, kind: 'room', doors: [] }]));
  const doors = new Map();
  for (const j of JOINS) {
    doors.set(j.id, { id: j.id, kind: j.kind, a: j.a.room, b: j.b.room });
    rooms.get(j.a.room).doors.push(j.id);
    rooms.get(j.b.room).doors.push(j.id);
  }
  return Object.freeze({ rooms, doors });
})();

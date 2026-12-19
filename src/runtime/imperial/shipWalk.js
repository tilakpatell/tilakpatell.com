// The Star Destroyer walked as one ship: the one frame every room stands in,
// and the joins a walker crosses on foot. A room is built in its own metres
// round its own origin (./bow.js: the room's frame is the hull's, moved and
// turned by nothing), so a point in a room is a point in the hull by adding
// the room's place (./shipPlan.js's ROOMS), and the walker who steps through
// a doorway is at the same place in the ship on its far side. Pure.
//
//   toHull(room, [x, y, z]) → [x, y, z] | null   a room's point in the hull's frame (null: a room with no
//     true place yet), turned by the room's `turn` (./shipPlan.js: the training room's)
//   turnOf(room) → radians   how far its frame is turned against the hull's
//   FRAME: a room built in another's frame (flight control, in the hangar's)
//   toRoom(room, [x, y, z]) → [x, y, z] | null   and back
//   JOINS: [{ id, kind: 'door', half, a: side, b: side }]
//     a doorway two rooms share, as each room meets it (./deckDoor.js's two shapes of a side: across
//     the room's length, the middle of its threshold, the z of the door's plane and the sign of z a
//     walker leaves by; or in any wall, its plane's middle, the way out and how far back the walked
//     floor ends), `half` half the doorway's clear width. The door's plane is where its leaves stand:
//     one plane, drawn by each room. A side with no plane (a lift's door) is crossed at its threshold.
//   crossing(room, x, z, step, joins?) → { join, from, to } | null
//     standing at the door's plane (./deckDoor.js: its floor is walked while it stands open), inside
//     its width, and walking out through it (step: the step's [dx, dz], or its dz alone)
//   arrive(to, from, [x, z]) → { room, x, z, turn }   where that walker stands on the far side: the
//     same place across the ship, just inside the far door's plane, and how far his heading turns
//   gap(join) → metres of the hull between the two thresholds (the doorway's own depth, crossed in the step)
//   walked(a, b) → bool   whether two rooms are joined by a doorway that is walked
//   layoutOf(joins) → the placed rooms and those doorways in lib/rooms/stream.js's shape (rooms, doors),
//     for plan(): a room a doorway away is built before it is reached, one out of reach is freed.
//     SHIP: the layout of JOINS alone. A lift's ride is no door (the decks it joins are far apart),
//     as the streamer has it: the car (./liftCar.js) is a room with the one door, at the deck it
//     stands at or is bound for.

import { ROOMS as PLACED, turned } from './shipPlan';
import { frameOf, through } from './deckDoor';
import { DOOR as HOLOCOMM_DOOR } from './holocommPlan';

// (flight control is built in the hangar's own frame, its deck 9.4 m up: its points are the hangar's)
export const FRAME = Object.freeze({ control: 'hangar' });
const ROOMS = PLACED;
const placed = (room) => ROOMS[FRAME[room] ?? room] ?? null;
// how far a room's frame is turned against the hull's (0 for a room with no place)
export const turnOf = (room) => placed(room)?.turn ?? 0;
export function toHull(room, [x, y, z]) {
  const r = placed(room);
  if (!r) return null;
  const [hx, hz] = turned([x, z], r.turn);
  return [hx + r.at[0], y + r.at[1], hz + r.at[2]];
}
export function toRoom(room, [x, y, z]) {
  const r = placed(room);
  if (!r) return null;
  const [rx, rz] = turned([x - r.at[0], z - r.at[2]], -r.turn);
  return [rx, y - r.at[1], rz];
}

const side = (room, x, z, out, plane = z) => Object.freeze({ room, x, z, plane, out });
const wall = (room, mid, dir, edge) => Object.freeze({ room, mid: Object.freeze(mid), dir: Object.freeze(dir), edge });
// The training room's door, in the wall that faces 3π/8 from its middle (./training.js): its plane
// is that wall's inner face, 8.31 m out, its walked floor ending 0.36 m short of it.
const TRAINING_WAY = (3 * Math.PI) / 8;
// The holocomm chamber's door (./holocomm.js): its vestibule's leaves in its west wall, their plane
// 6.76 m west of its middle, its landing's walked floor ending 1.41 m inside it.
export const HOLOCOMM_ENTRY = wall('holocomm', [HOLOCOMM_DOOR.plane, 0], [-1, 0], HOLOCOMM_DOOR.edge);
export const TRAINING_DOOR = wall('training', [8.31 * Math.cos(TRAINING_WAY), 8.31 * Math.sin(TRAINING_WAY)], [Math.cos(TRAINING_WAY), Math.sin(TRAINING_WAY)], 0.36);
// The bridge's aft door and the passage's forward door are one doorway: the
// passage is placed door to door behind the bridge (ROOMS.corridor). The
// bridge's leaves stand at 9.09 (bridge.js's ENTRANCE), the passage's at
// −17.99 (corridor.js's CORRIDOR_DOOR): one door, each room's own leaves.
// The passage's C6 hatch, in its port wall 4.5 m aft of its middle (its leaves' plane 1.9 m out,
// the walked floor ending at 1.65), is the training room's door; its H1 hatch opposite, in the
// starboard wall, the holocomm chamber's.
export const JOINS = Object.freeze([
  Object.freeze({ id: 'bridge-aft', kind: 'door', half: 1.15, a: side('bridge', 0, 8.05, 1, 9.09), b: side('corridor', 0, -17.3, -1, -17.99) }),
  Object.freeze({ id: 'training-hatch', kind: 'door', half: 0.78, a: wall('corridor', [-1.9, 4.5], [-1, 0], 0.25), b: TRAINING_DOOR }),
  Object.freeze({ id: 'holocomm-hatch', kind: 'door', half: HOLOCOMM_DOOR.half, a: wall('corridor', [1.9, 4.5], [1, 0], 0.25), b: HOLOCOMM_ENTRY }),
  // the hangar's aft airlock (its leaves' plane at 31.36, its walked floor ending at 30.8) and the flight
  // deck's passage's forward door (./corridor.js's `flightway`)
  Object.freeze({ id: 'hangar-aft', kind: 'door', half: 1.15, a: side('hangar', 0, 30.8, 1, 31.36), b: side('flightway', 0, -17.3, -1, -17.99) }),
  // the gunnery room's aft hatch (its plane at 6.56, its walked floor ending at 6.05) and the battery
  // deck's passage's forward door (./corridor.js's `batteryway`)
  Object.freeze({ id: 'gunnery-aft', kind: 'door', half: 0.75, a: side('gunnery', 0, 6.05, 1, 6.56), b: side('batteryway', 0, -17.3, -1, -17.99) }),
]);

const EDGE = 0.06; // how near its threshold a walker pressed against it stands
const INSIDE = 0.05; // how far inside the far threshold they arrive

export function crossing(room, x, z, step, joins = JOINS) {
  const [dx, dz] = Array.isArray(step) ? step : [0, step];
  for (const join of joins) {
    for (const [from, to] of [[join.a, join.b], [join.b, join.a]]) {
      if (from.room !== room) continue;
      const f = frameOf(from);
      if (dx * f.dir[0] + dz * f.dir[1] <= 0) continue;
      const vx = x - f.mid[0], vz = z - f.mid[1];
      if (Math.abs(vx * f.right[0] + vz * f.right[1]) <= join.half && vx * f.dir[0] + vz * f.dir[1] >= -EDGE) return { join, from, to };
    }
  }
  return null;
}

// (the two planes are one, so the walker keeps his place along the doorway, and stands just inside the far plane)
export function arrive(to, from, at) {
  const [x, z] = Array.isArray(at) ? at : [at, frameOf(from).mid[1]];
  // (−0 is 0)
  const tidy = (v) => Math.round(v * 1e6) / 1e6 || 0;
  const way = through(from, to);
  const f = frameOf(from), b = frameOf(to);
  // (on the plane itself, then a step in)
  const along = (x - f.mid[0]) * f.right[0] + (z - f.mid[1]) * f.right[1];
  const [px, , pz] = way.point([f.mid[0] + f.right[0] * along, 0, f.mid[1] + f.right[1] * along]);
  return { room: to.room, x: tidy(px - b.dir[0] * INSIDE), z: tidy(pz - b.dir[1] * INSIDE), turn: tidy(way.turn) };
}

export function gap(join) {
  const [ax, az] = frameOf(join.a).mid, [bx, bz] = frameOf(join.b).mid;
  const a = toHull(join.a.room, [ax, 0, az]);
  const b = toHull(join.b.room, [bx, 0, bz]);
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

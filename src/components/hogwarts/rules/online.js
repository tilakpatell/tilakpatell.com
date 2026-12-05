// Where you are at Hogwarts, to the other students online, and which of
// them to draw. Pure (play/others.js draws them, module.js steps it each
// frame, HogwartsWorld.jsx holds the room: middleearth's useTravellers).
//
// The grounds are one area and every room another (the Great Hall, a common
// room, Hogsmeade's street): only those in the area you're in are listed.
// A room is built in its own frame and stood somewhere else in the world
// (rooms/host.js), so inside one your place is said in the room's frame, and
// your height is the floor's there over the room's own zero, which a
// staircase's landings need. On the grounds the height is what you are over
// the ground: nothing on foot, the broom's in the air. While the world has
// you somewhere of its own (the arrival on its rails, a Quidditch match) you
// are said to be indoors, which every world draws as gone.
//
//   ROOM: the room's options (heights and speeds sent; the grounds and the
//     broom's margin round them are wider than the link's 200 m)
//   areaOf(roomId | null) → the area's name
//   stepOf({ walk, rider, floor, room, origin, roomFloor, away, house }) → [h, flags]
//     for the link's pose(h, flags); your house goes as the link's `hero`
//     (a short id it carries for a world), so the others see your trim
//   studentsOf(list, at, most) → the nearest of them, `most` at most

import { HALF } from './places';
import { EDGE } from './airspace';

const FLY_MARGIN = EDGE.hard - HALF; // (the broom flies this far past the grounds' edge at most: rules/airspace.js)
export const ROOM = Object.freeze({ motion: true, bound: Math.ceil(HALF + FLY_MARGIN) });
export const GROUNDS = 'grounds';
export const MOST = 8; // students drawn at once: three draws each

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// (a room's id as the link takes an area: letters, digits and hyphens, 24 at most)
export function areaOf(roomId) {
  const id = typeof roomId === 'string' ? roomId.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24) : '';
  return id || GROUNDS;
}

// walk: play/walk.js's state (yaw 0 looks down −z); rider: the broom's
// (rules/flight.js: p, yaw 0 along +z, spd) or null; floor: the ground's
// height under you on the grounds; room: its id, origin: where its frame
// stands, roomFloor: its floor's height where you stand, in its own frame
export function stepOf({ walk, rider = null, floor = 0, room = null, origin = null, roomFloor = 0, away = false, house = null }) {
  const flags = { area: areaOf(room), ...(away ? { inside: true } : {}), ...(typeof house === 'string' && /^[a-z]{1,12}$/.test(house) ? { hero: house } : {}) };
  // (a figure turned by `face` looks along (sin, cos))
  if (room) {
    const o = origin ?? [0, 0, 0];
    return [{ x: walk.x - o[0], y: Math.max(0, roomFloor), z: walk.z - o[2], face: wrap(walk.yaw + Math.PI), speed: walk.speed ?? 0 }, flags];
  }
  if (rider) return [{ x: rider.p[0], y: Math.max(0, rider.p[1] - floor), z: rider.p[2], face: wrap(rider.yaw), speed: Math.abs(rider.spd ?? 0) }, { ...flags, ride: true }];
  return [{ x: walk.x, y: 0, z: walk.z, face: wrap(walk.yaw + Math.PI), speed: walk.speed ?? 0 }, flags];
}

export function studentsOf(list, at, most = MOST) {
  const far = (p) => Math.hypot(p.x - at.x, p.z - at.z);
  return [...list].sort((a, b) => far(a) - far(b) || (a.id < b.id ? -1 : 1)).slice(0, most);
}

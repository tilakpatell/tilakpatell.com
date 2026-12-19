// The Falcon's inside as rooms, walked by the rooms library (src/lib/rooms/), at the hull's true size. Pure.
//
// The ship's own frame, in metres: the middle of the disc at the origin, the deck at y = 0, the nose (the mandibles)
// toward −z and the starboard side, where the cockpit is, toward +x. The rooms are laid as the deck plans and the
// films have them, fitted inside the hull: the round core at the middle with the gun wells' ladder in it, the
// dorsal and ventral quad-laser wells over and under it; the ring corridor round the core; the main hold forward
// and to starboard of the ring, two doors onto it, with the game table, the curved couch and the engineering
// station; the bunk room beside the hold, to port; the cockpit's tunnel out from the ring to starboard and on
// forward to the cockpit, its four seats; the ramp's bay aft of the tunnel on the starboard side.
// (The film sets famously do not fit the model they belong to; these rooms do fit the hull, so the hold is the
// deck plans' 6.4 × 5.8 m, not the Shipyard explorer's 7.5 m square.)
//
//   HULL: { length, beam, height, disc }   the hull's size in metres (the ships lane's table of true sizes will be
//     the one source: until it lands, these are the YT-1300's published figures)
//   FALCON: a station in the rooms library's format (layout.js's validateStation finds nothing in it), with
//     `kinds` its own, `spots` the places a walk starts or ends, `uses` the things E does something at, and
//     `solids` what stands in a room for the walker to go round: { box } or { circle }, as walker.js takes them
//     (the furniture built from the explorer's parts adds its own, measured: build.js)
//   PARTS: where the explorer's parts stand: the cabin's origin, and the table and the station as
//     the hold's kit places them (its at(), wrapped round their own placement in the explorer's hold)
//   KINDS: the rooms' kinds
//   USE_REACH: metres: how near a use point must be for its prompt
//   reachOf(x, y, z, room) → the nearest use point in reach in that room, or null
//   inHull(x, z) → whether a point of the deck is inside the hull's outline seen from above (the disc, the
//     mandibles forward, the cockpit's pod out to starboard)
//   ladderStop(room, dir) → the room the ladder takes you to from `room`, up (dir 1) or down (dir −1), or null

export const HULL = Object.freeze({ length: 34.75, beam: 25.61, height: 8.27, disc: 12.8 });

export const KINDS = Object.freeze(['corridor', 'lift', 'hold', 'bunks', 'cockpit', 'tunnel', 'ramp']);

const DECK = 2.2; // a corridor's height, floor to ceiling
const room = (id, kind, name, x0, x1, z0, z1, o = {}) => ({ id, kind, name, section: 'falcon', x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, y: 0, h: DECK, ...o });
// a door in a wall that runs along x (constant z) or along z (constant x)
const door = (id, a, b, x, z, axis, w = 1.1, h = 2.0) => ({ id, a, b, x, z, axis, w, h, kind: 'arch' });

// the ring: a square of corridor round the core, inner half-size IN, outer OUT (1.6 m wide), its corners cut
// round by the solids below so it is walked as the curve it is drawn
export const RING = Object.freeze({ in: 2.6, out: 4.2 });
const I = RING.in;
const O = RING.out;
const M = (I + O) / 2;

const ROOMS = [
  room('core', 'lift', 'Gun well ladder', -1, 1, -1, 1),
  room('spur', 'corridor', 'Ladder passage', -0.6, 0.6, -I, -1),
  room('ringN', 'corridor', 'Ring corridor', -I, I, -O, -I),
  room('ringNE', 'corridor', 'Ring corridor', I, O, -O, -I),
  room('ringE', 'corridor', 'Ring corridor', I, O, -I, I),
  room('ringSE', 'corridor', 'Ring corridor', I, O, I, O),
  room('ringS', 'corridor', 'Ring corridor', -I, I, I, O),
  room('ringSW', 'corridor', 'Ring corridor', -O, -I, I, O),
  room('ringW', 'corridor', 'Ring corridor', -O, -I, -I, I),
  room('ringNW', 'corridor', 'Ring corridor', -O, -I, -O, -I),
  room('hold', 'hold', 'Main hold', 0.6, 7.0, -10.0, -O, { h: 2.4 }),
  room('bunks', 'bunks', 'Bunk room', -3.6, 0.6, -9.0, -O),
  room('tunnelA', 'tunnel', 'Cockpit tunnel', O, 12.0, -2.2, -0.8),
  room('tunnelB', 'tunnel', 'Cockpit tunnel', 10.6, 12.0, -6.6, -2.2),
  room('cockpit', 'cockpit', 'Cockpit', 9.9, 12.7, -10.9, -6.6),
  room('ramp', 'ramp', 'Boarding ramp', O, 7.4, 0.6, 2.6),
  // the wells, round, over and under the core: the ladder's top and bottom stops
  { id: 'dorsal', kind: 'lift', name: 'Dorsal gun well', section: 'falcon', x: 0, z: 0, w: 2.4, round: true, y: 2.3, h: 1.9 },
  { id: 'ventral', kind: 'lift', name: 'Ventral gun well', section: 'falcon', x: 0, z: 0, w: 2.4, round: true, y: -2.4, h: 2.2 },
];

const WIDE = 1.5; // the ring's arches between its sides and corners
const DOORS = [
  door('core-spur', 'core', 'spur', 0, -1, 'x', 1.0),
  door('spur-ring', 'spur', 'ringN', 0, -I, 'x', 1.0),
  door('n-ne', 'ringN', 'ringNE', I, -M, 'z', WIDE, DECK - 0.05),
  door('ne-e', 'ringNE', 'ringE', M, -I, 'x', WIDE, DECK - 0.05),
  door('e-se', 'ringE', 'ringSE', M, I, 'x', WIDE, DECK - 0.05),
  door('se-s', 'ringSE', 'ringS', I, M, 'z', WIDE, DECK - 0.05),
  door('s-sw', 'ringS', 'ringSW', -I, M, 'z', WIDE, DECK - 0.05),
  door('sw-w', 'ringSW', 'ringW', -M, I, 'x', WIDE, DECK - 0.05),
  door('w-nw', 'ringW', 'ringNW', -M, -I, 'x', WIDE, DECK - 0.05),
  door('nw-n', 'ringNW', 'ringN', -I, -M, 'z', WIDE, DECK - 0.05),
  door('hold-port', 'ringN', 'hold', 1.6, -O, 'x', 1.2),
  door('hold-star', 'ringNE', 'hold', M, -O, 'x', 1.2),
  door('bunks-hold', 'bunks', 'hold', 0.6, -7.0, 'z', 1.0),
  door('ring-tunnel', 'ringE', 'tunnelA', O, -1.5, 'z', 1.2),
  door('tunnel-bend', 'tunnelA', 'tunnelB', 11.3, -2.2, 'x', 1.2),
  door('tunnel-cockpit', 'tunnelB', 'cockpit', 11.3, -6.6, 'x', 1.1),
  door('ring-ramp', 'ringE', 'ramp', O, 1.6, 'z', 1.2),
];

// where you stand up from the pilot's seat and sit back down: behind it, facing the nose (−z: yaw 0)
const SEAT = Object.freeze({ room: 'cockpit', x: 10.75, z: -8.15, yaw: 0 });

// the things E does something at: the pilot's seat, the ladder (up and down), the ramp, the game table (dejarik,
// played: ./activities.js), a bunk, the engineering station's board (worked). `at`: where it is; `say`: the prompt's verb
export const USE_REACH = 1.0;
const USES = [
  { id: 'seat', room: 'cockpit', x: 10.75, z: -8.75, say: 'Take the controls' },
  { id: 'up', room: 'core', x: 0, z: -0.45, say: 'Climb to the dorsal gun' },
  { id: 'down', room: 'core', x: 0, z: 0.55, say: 'Down to the ventral gun' }, // (the hatch in the floor, past the ladder)
  { id: 'downFromTop', room: 'dorsal', x: 0, z: 0, say: 'Down the ladder' },
  { id: 'upFromBottom', room: 'ventral', x: 0, z: 0, say: 'Up the ladder' },
  { id: 'ramp', room: 'ramp', x: 6.4, z: 1.6, say: 'The ramp is sealed in space' },
  // (the table's and the station's points on the floor a walker can stand on, clear of what falconBuild.js measures of
  // them, the table's couch and the station's chair: the table's on its aft edge, coming in from the doors; the
  // station's in front of its chair, out of the table's reach)
  { id: 'table', room: 'hold', x: 3.7, z: -6.05, say: 'Play dejarik with Chewie' },
  { id: 'bunk', room: 'bunks', x: -2.6, z: -5.6, say: 'A bunk' },
  { id: 'station', room: 'hold', x: 4.7, z: -6.2, say: 'Work the engineering station' },
];

// what stands in the rooms: the game table and its couch, the station, the bunks, the four seats and the
// console; and the ring's corners, cut round
const ring = (sx, sz) => [
  { circle: { x: sx * O, z: sz * O, r: 0.75, y0: 0, y1: DECK } },
  { circle: { x: sx * I, z: sz * I, r: 0.35, y0: 0, y1: DECK } },
];
const SOLIDS = [
  ...ring(1, 1),
  ...ring(1, -1),
  ...ring(-1, 1),
  ...ring(-1, -1),
  // (the game table with its couch, and the engineering station, are measured from what is built: falconBuild.js's solids)
  { box: { x0: -3.6, x1: -1.9, z0: -9.0, z1: -4.2, y0: 0, y1: 0.7 } }, // the bunks along the port wall
  { box: { x0: 10.0, x1: 12.6, z0: -10.9, z1: -9.8, y0: 0, y1: 1.1 } }, // the console under the canopy
  { circle: { x: 10.75, z: -8.95, r: 0.32, y0: 0, y1: 1.3 } }, // the pilot's seat
  { circle: { x: 11.85, z: -8.95, r: 0.32, y0: 0, y1: 1.3 } }, // the co-pilot's
  { circle: { x: 10.75, z: -7.55, r: 0.3, y0: 0, y1: 1.2 } }, // the two behind
  { circle: { x: 11.85, z: -7.55, r: 0.3, y0: 0, y1: 1.2 } },
];

// (the cabin's origin is its floor under the middle of its seats; the explorer's cabin runs 2 m forward of it to the
// canopy's glass and 2.3 m aft to the tunnel's mouth. The table and the station: the at() that sets the explorer's
// own part where the plan wants it, x, z and a turn)
export const PARTS = Object.freeze({
  cabin: { x: 11.3, z: -8.6, yaw: 0 },
  table: { x: 4.36, z: -6.28, yaw: 0 },
  station: { x: 2.817, z: -5.485, yaw: -0.4698 },
});

export const FALCON = Object.freeze({
  id: 'falcon',
  name: 'Millennium Falcon',
  era: 'anh',
  sections: { falcon: 'Millennium Falcon' },
  kinds: KINDS,
  rooms: ROOMS,
  doors: DOORS,
  lifts: [{ id: 'ladder', stops: ['ventral', 'core', 'dorsal'] }],
  starts: { rebel: SEAT, imperial: SEAT },
  spots: { seat: SEAT, hold: { room: 'hold', x: 3.6, z: -5.6, yaw: 0.32 }, core: { room: 'core', x: 0, z: 0.4, yaw: 0 }, dorsal: { room: 'dorsal', x: 0, z: 0.5, yaw: 0 }, ventral: { room: 'ventral', x: 0, z: 0.5, yaw: 0 } },
  uses: USES,
  solids: SOLIDS,
});

export function reachOf(x, y, z, roomId) {
  let best = null;
  let near = USE_REACH;
  for (const u of USES) {
    if (u.room !== roomId) continue;
    const d = Math.hypot(u.x - x, u.z - z);
    if (d <= near) {
      near = d;
      best = u;
    }
  }
  return best;
}

const MANDIBLE = Object.freeze({ half: 4.2, gap: 1.6, tip: -HULL.length + HULL.disc + 0.1 });
const POD = Object.freeze({ x0: 9.6, x1: 13.0, z0: -11.2, z1: -1.5 });
export function inHull(x, z) {
  if (Math.hypot(x, z) <= HULL.disc - 0.3) return true;
  // the mandibles, forward of the disc either side of the slot between them
  if (z < 0 && z > MANDIBLE.tip && Math.abs(x) >= MANDIBLE.gap && Math.abs(x) <= MANDIBLE.half) return true;
  // the cockpit's pod and its tube, out to starboard
  return x >= POD.x0 && x <= POD.x1 && z >= POD.z0 && z <= POD.z1;
}

const LADDER = ['ventral', 'core', 'dorsal'];
export function ladderStop(roomId, dir) {
  const i = LADDER.indexOf(roomId);
  if (i < 0) return null;
  return LADDER[i + Math.sign(dir)] ?? null;
}

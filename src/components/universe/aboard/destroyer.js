// The Star Destroyer's deck you walk: the passage behind the bridge, as
// rooms joined by doors in the rooms library's station format
// (src/lib/rooms/layout.js), so its layout, walker, doors and stream serve
// it as they serve a station. Pure (no three.js): the plan, what of the
// corridor kit stands where, the walls' linings the walker goes round, and
// the lamps. kitScene.js draws it; ../places/dockScene.js walks it.
//
// The kit (docs/assets/venator-corridor.md) came laid out as a set: a main
// passage 31 m long with three bulkheads across it, a spur off a junction,
// eight small doors. The deck is that set as it came, turned half round and
// stood on y = 0 (KIT_TO_DECK), with what the set has no room for built from
// copies of its own pieces: the turbolift's lobby across the junction from
// the spur, and a cabin behind each of the middle section's two small doors.
// A copy is a piece of the set moved and turned by quarter turns, never
// mirrored or stretched (COPIES).
//
//   KIT, KIT_TO_DECK, MODULE, H
//   DECK                         the station: rooms, doors, starts, spots, kinds
//   LEAVES: { [door id]: … }     how a door's leaves slide (kitScene.js moves the kit's own)
//   SEALED                       the set's doors that open on nothing: dressed shut, wall to the walker
//   COPIES, COPIED               the set's pieces stood again: a region of it, or a node by its name
//   FLOORS: [{ room, x0, x1, z0, z1 }]           the decks the set has no plane for
//   LININGS → [{ room, box }]    what the walls stand out from their rooms' lines, for the walker
//   LIGHTS(tools) → rows         ../places/homeLights.js's rows: the wall lights and the roof's bars
//   GRADE                        the three scene lights turned down to what the lamps leave
//   roomOfKit(x, z) → room id    which room a piece of the set at (x, z) on the deck belongs to
//   deckProblems() → [message]   the rooms library's validator, and this file's own checks

import { validateStation } from '../../../lib/rooms/layout';

export const KIT = '/models/galaxy/kits/venator-corridor.glb';
// the set → the deck: turned half round its own origin, then moved: x' = −x, z' = −z + 0.115, y' = y + 1.355
export const KIT_TO_DECK = Object.freeze({ yaw: Math.PI, x: 0, y: 1.355, z: 0.115 });
export const MODULE = 0.757; // a wall panel's width
export const H = 2.56; // the deck to the underside of the roof's bars
const HALF = 2.335; // the main passage's half width at its doors' line
const WALL = 2.095; // … and at its wall panels' faces: what stands between is the wall (LININGS)
const BULKHEADS = Object.freeze({ aft: -2.19, cross: 6.63, fore: 11.33 }); // the three frames across the main passage, by x
const ENDS = Object.freeze({ west: -10.74, east: 19.9 }); // the end walls' inner faces
const JUNCTION = Object.freeze({ x: 8.985, north: -2.355, south: 2.345, x0: 6.89, x1: 11.08 }); // the spur's and the lobby's frames
const SPUR_END = -10.915;
const LOBBY_DEPTH = 4 * MODULE + 0.24; // four panels, to the turbolift's door
const CABIN = Object.freeze({ x: 2.22, half: 4 * MODULE, shift: 2 * HALF }); // behind the middle section's doors: eight panels long, the passage's own width

const room = (id, kind, name, x0, x1, z0, z1) => ({ id, kind, name, section: 'deck', x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, y: 0, h: H });
const BIG = Object.freeze({ w: 3.2, h: 2.4, kind: 'slide' });
const SMALL = Object.freeze({ w: 1.4, h: 2.2, kind: 'slide' });

const rooms = [
  room('aft', 'passage', 'Aft passage', ENDS.west, BULKHEADS.aft, -HALF, HALF),
  room('mid', 'passage', 'Command passage', BULKHEADS.aft, BULKHEADS.cross, -HALF, HALF),
  room('cross', 'junction', 'Junction', BULKHEADS.cross, BULKHEADS.fore, JUNCTION.north, JUNCTION.south),
  room('fore', 'passage', 'Forward passage', BULKHEADS.fore, ENDS.east, -HALF, HALF),
  room('spur', 'passage', 'Hangar passage', JUNCTION.x0, JUNCTION.x1, SPUR_END, JUNCTION.north),
  room('lift', 'lift', 'Bridge turbolift', JUNCTION.x0, JUNCTION.x1, JUNCTION.south, JUNCTION.south + LOBBY_DEPTH),
  room('ready', 'cabin', 'Ready room', CABIN.x - CABIN.half, CABIN.x + CABIN.half, -HALF - CABIN.shift, -HALF),
  room('quarters', 'cabin', 'Officers’ quarters', CABIN.x - CABIN.half, CABIN.x + CABIN.half, HALF, HALF + CABIN.shift),
];

const doors = [
  { id: 'aft-mid', a: 'aft', b: 'mid', x: BULKHEADS.aft, z: 0, axis: 'z', ...BIG },
  { id: 'mid-cross', a: 'mid', b: 'cross', x: BULKHEADS.cross, z: 0, axis: 'z', ...BIG },
  { id: 'cross-fore', a: 'cross', b: 'fore', x: BULKHEADS.fore, z: 0, axis: 'z', ...BIG },
  { id: 'cross-spur', a: 'cross', b: 'spur', x: JUNCTION.x, z: JUNCTION.north, axis: 'x', ...BIG },
  { id: 'cross-lift', a: 'cross', b: 'lift', x: JUNCTION.x, z: JUNCTION.south, axis: 'x', ...BIG },
  { id: 'mid-ready', a: 'mid', b: 'ready', x: CABIN.x, z: -HALF, axis: 'x', ...SMALL },
  { id: 'mid-quarters', a: 'mid', b: 'quarters', x: CABIN.x, z: HALF, axis: 'x', ...SMALL },
];

// where you step out of the turbolift, and step back into it: before its door, facing the junction
const pad = Object.freeze({ room: 'lift', x: JUNCTION.x, z: JUNCTION.south + LOBBY_DEPTH - 1.1, yaw: 0 });

export const DECK = Object.freeze({
  id: 'aboard:destroyer',
  name: 'Star Destroyer',
  era: 'sw',
  family: 'sw',
  type: 'ship',
  size: 'small',
  levelHeight: 12,
  kinds: Object.freeze(['passage', 'junction', 'lift', 'cabin']),
  sections: { deck: 'Command deck' },
  rooms,
  doors,
  lifts: [],
  starts: { rebel: pad, imperial: pad },
  spots: Object.fromEntries([['pad', { room: pad.room, x: pad.x, z: pad.z }], ...rooms.filter((r) => r.id !== 'lift').map((r) => [r.id, { room: r.id, x: r.x, z: r.z }])]),
});

// How a door's leaves slide. A bulkhead's two leaves are the kit's own pair (named `leaves`, as the set
// has them: four pairs drawn back, one shut): each shut SHUT from the doorway's middle and drawn SLIDE
// further along the wall, the first toward −, the second toward +. A small door's one leaf goes along
// its wall into it, away from the junction's own leaves.
export const LEAF = Object.freeze({ shut: 0.385, slide: 2.485, small: 1.5 });
export const LEAVES = Object.freeze({
  'aft-mid': { leaves: ['L_Door_Part5', 'L_Door_Part6'], axis: 'z' },
  'mid-cross': { leaves: ['L_Door_Part7', 'L_Door_Part8'], axis: 'z' },
  'cross-fore': { leaves: ['L_Door_Part9', 'L_Door_Part10'], axis: 'z' },
  'cross-spur': { leaves: ['L_Door_Part11', 'L_Door_Part12'], axis: 'x' },
  'cross-lift': { leaves: ['L_Door_Part1', 'L_Door_Part2'], axis: 'x' },
  'mid-ready': { leaves: ['Venator_Door5'], axis: 'x', way: -1 },
  'mid-quarters': { leaves: ['Venator_Door1'], axis: 'x', way: -1 },
});
// (the set's other six small doors: nothing is behind them on this deck)
export const SEALED = Object.freeze(['Venator_Door', 'Venator_Door2', 'Venator_Door3', 'Venator_Door4', 'Venator_Door6', 'Venator_Door7']);

// The set's pieces stood again, never mirrored or stretched. Two ways:
//   { room, region: { x0, x1, z0, z1 }, turn, about: [x, z], move: [dx, dz] }
//     every wall panel, wall light, pipe and roof bar of the set whose middle is in `region` (on the deck),
//     turned `turn` quarter turns about `about` and then moved
//   { room, from, at: [x, z], turn }
//     one node of the kit by its name (as far as its first `_Venator`), its middle put at `at`, turned
//     `turn` quarter turns from how it stands in the set
const copies = [];
const span = { x0: CABIN.x - CABIN.half, x1: CABIN.x + CABIN.half, z0: -HALF, z1: HALF };
// (the deck's wall panels by the wall they are on: its north wall's face south, its south wall's north)
const FACES = Object.freeze({ south: ['WallPanel33', 'WallPanel34', 'WallPanel36'], north: ['WallPanel6', 'WallPanel8', 'WallPanel7'] });
for (const [id, side] of [['ready', -1], ['quarters', 1]]) {
  const dz = side * CABIN.shift;
  // a cabin is the passage's own section between its ends, moved over by the passage's width: both walls and the
  // roof. The wall it shares with the passage has its doorway where the passage's other door is, so the frame the
  // passage already has is the cabin's door, seen from behind
  copies.push({ room: id, region: span, turn: 0, about: [0, 0], move: [0, dz] });
  // (its far wall has that doorway too, with no door to fill it: three panels of the same wall)
  for (const [i, from] of FACES[side < 0 ? 'south' : 'north'].entries()) copies.push({ room: id, from, at: [CABIN.x + (i - 1) * MODULE, dz + side * WALL], turn: 0 });
  // (its ends: the set's end walls)
  copies.push({ room: id, from: 'LargeDoor_End', at: [span.x0 - 0.13, dz], turn: 0 });
  copies.push({ room: id, from: 'LargeDoor_End2', at: [span.x1 + 0.13, dz], turn: 0 });
}
// the turbolift's lobby: the spur's first four panels a side and its roof over them, turned half round across the
// junction, and the spur's end wall as the turbolift's door
copies.push({ room: 'lift', region: { x0: JUNCTION.x0 - 0.5, x1: JUNCTION.x1 + 0.5, z0: JUNCTION.north - LOBBY_DEPTH + 0.1, z1: JUNCTION.north - 0.1 }, turn: 2, about: [JUNCTION.x, (JUNCTION.north + JUNCTION.south) / 2], move: [0, 0] });
copies.push({ room: 'lift', from: 'LargeDoor_End1', at: [JUNCTION.x, JUNCTION.south + LOBBY_DEPTH + 0.13], turn: 2 });
export const COPIES = Object.freeze(copies);
// (what a region's copy takes: the walls and the roof, never a frame, a leaf or a deck)
export const COPIED = /^(WallPanel|VenatorLights?|VenatorPipe)\d*$/;

export const FLOORS = Object.freeze([
  { room: 'lift', x0: JUNCTION.x0 - 0.02, x1: JUNCTION.x1 + 0.02, z0: JUNCTION.south - 0.2, z1: JUNCTION.south + LOBBY_DEPTH + 0.2 },
  { room: 'ready', x0: CABIN.x - CABIN.half - 0.2, x1: CABIN.x + CABIN.half + 0.2, z0: -HALF - CABIN.shift, z1: -WALL },
  { room: 'quarters', x0: CABIN.x - CABIN.half - 0.2, x1: CABIN.x + CABIN.half + 0.2, z0: WALL, z1: HALF + CABIN.shift },
]);

// The walls stand out from their rooms' lines by what is between a room's box (on its doors' line) and its
// panels' faces: a box along each such wall, cut at the doorways in it.
const lining = (roomId, x0, x1, zLine, zFace, gaps = []) => {
  const out = [];
  let x = x0;
  for (const [g0, g1] of [...gaps].sort((a, b) => a[0] - b[0])) {
    if (g0 > x) out.push([x, Math.min(g0, x1)]);
    x = Math.max(x, g1);
  }
  if (x < x1) out.push([x, x1]);
  return out.map(([a, b]) => ({ room: roomId, box: { x0: a, x1: b, z0: Math.min(zLine, zFace), z1: Math.max(zLine, zFace), y0: 0, y1: H } }));
};
const gap = (d) => [d.x - d.w / 2 - 0.2, d.x + d.w / 2 + 0.2];
const cabinDoors = doors.filter((d) => d.a === 'mid' && d.axis === 'x');
export const LININGS = Object.freeze([
  ...['aft', 'fore'].flatMap((id) => {
    const r = rooms.find((x) => x.id === id);
    return [-1, 1].flatMap((s) => lining(id, r.x - r.w / 2, r.x + r.w / 2, s * HALF, s * WALL));
  }),
  ...lining('mid', BULKHEADS.aft, BULKHEADS.cross, -HALF, -WALL, cabinDoors.filter((d) => d.z < 0).map(gap)),
  ...lining('mid', BULKHEADS.aft, BULKHEADS.cross, HALF, WALL, cabinDoors.filter((d) => d.z > 0).map(gap)),
  ...lining('ready', CABIN.x - CABIN.half, CABIN.x + CABIN.half, -HALF, -HALF - (HALF - WALL), [gap(cabinDoors.find((d) => d.z < 0))]),
  ...lining('ready', CABIN.x - CABIN.half, CABIN.x + CABIN.half, -HALF - CABIN.shift, -HALF - CABIN.shift + (HALF - WALL)),
  ...lining('quarters', CABIN.x - CABIN.half, CABIN.x + CABIN.half, HALF, HALF + (HALF - WALL), [gap(cabinDoors.find((d) => d.z > 0))]),
  ...lining('quarters', CABIN.x - CABIN.half, CABIN.x + CABIN.half, HALF + CABIN.shift, HALF + CABIN.shift - (HALF - WALL)),
]);

// The lamps (../places/homeLights.js's rows; the pool's real lights are handed to the nearest). The
// kit's wall lights are tall panels of cold white let into the wall, and its roof is bars of the same
// light, one a panel: a wall light is a wide spot from the panel across the passage and down, the roof
// a point under every fourth bar. None draws a fitting, a cone or a pool of its own: the kit's own
// lit faces are the lamps, and what they throw is theirs.
const COLD = '#dfe9ff';
const WALL_LIGHTS = Object.freeze({ main: [17.26, 14.23, 3.73, 0.71, -5.09, -8.11], spur: [-5.245, -8.275], lobby: [5.235] });
const roomAtX = (x) => (x < BULKHEADS.aft ? 'aft' : x < BULKHEADS.cross ? 'mid' : x < BULKHEADS.fore ? 'cross' : 'fore');
const spot = (roomId, at, to) => ({ kind: 'spot', room: roomId, at, to, colour: COLD, strength: 26, reach: 9, angle: 1.05, soft: 1, cone: 0, pool: 0, fitting: false });
const roof = (roomId, x, z) => ({ kind: 'point', room: roomId, at: [x, H - 0.22, z], colour: COLD, strength: 7, reach: 7, glow: 0, pool: 0 });
export const LIGHTS = () => [
  ...WALL_LIGHTS.main.flatMap((x) => [-1, 1].map((s) => spot(roomAtX(x), [x, 1.7, s * (WALL - 0.05)], [x, 0.2, -s * 0.9]))),
  ...WALL_LIGHTS.spur.flatMap((z) => [JUNCTION.x0, JUNCTION.x1].map((x) => spot('spur', [x + Math.sign(JUNCTION.x - x) * 0.05, 1.7, z], [JUNCTION.x + Math.sign(JUNCTION.x - x) * 0.9, 0.2, z]))),
  ...WALL_LIGHTS.lobby.flatMap((z) => [JUNCTION.x0, JUNCTION.x1].map((x) => spot('lift', [x + Math.sign(JUNCTION.x - x) * 0.05, 1.7, z], [JUNCTION.x + Math.sign(JUNCTION.x - x) * 0.9, 0.2, z]))),
  ...['ready', 'quarters'].flatMap((id) => {
    const r = rooms.find((x) => x.id === id);
    return [3.73, 0.71].flatMap((x) => [-1, 1].map((s) => spot(id, [x, 1.7, r.z + s * (WALL - 0.05)], [x, 0.2, r.z - s * 0.9])));
  }),
  ...[-9, -6, -3.6, -0.6, 2.4, 5.2, 12.9, 15.9, 18.6].map((x) => roof(roomAtX(x), x, 0)),
  roof('cross', JUNCTION.x, 0),
  ...[-4.2, -6.8, -9.4].map((z) => roof('spur', JUNCTION.x, z)),
  roof('lift', JUNCTION.x, JUNCTION.south + 1.6),
  ...['ready', 'quarters'].flatMap((id) => {
    const r = rooms.find((x) => x.id === id);
    return [r.x - 1.5, r.x + 1.5].map((x) => roof(id, x, r.z));
  }),
];
// (a warship's passage: no roof key but what throws your shadow, and no fill; the lamps and what the
// walls give back, kitScene.js's own reflections, are the light)
export const GRADE = Object.freeze({ base: { key: 0.22, keyColour: COLD, fill: 0.05, fillColour: COLD, ambient: 0.1, ambientColour: '#aab6d0', haze: 0, exposure: 1, strips: 1, reflections: 1 } });

// which room a piece of the set belongs to, by where its middle is on the deck: the room whose box holds
// it, else the nearest (a frame stands on a line between two, a wall panel just outside its room's box)
export function roomOfKit(x, z) {
  let best = null;
  let near = Infinity;
  for (const r of rooms) {
    const dx = Math.max(0, Math.abs(x - r.x) - r.w / 2);
    const dz = Math.max(0, Math.abs(z - r.z) - r.d / 2);
    const d = Math.hypot(dx, dz);
    if (d < near) (near = d), (best = r.id);
  }
  return best;
}

export function deckProblems() {
  const out = [...validateStation(DECK)];
  const ids = new Set(rooms.map((r) => r.id));
  for (const c of COPIES) if (!ids.has(c.room)) out.push(`a copy of ${c.from ?? 'a region'} stands in no room (${c.room})`);
  for (const d of doors) if (!LEAVES[d.id]) out.push(`door ${d.id} has no leaves`);
  for (const id of Object.keys(LEAVES)) if (!doors.some((d) => d.id === id)) out.push(`leaves for a door that is not there (${id})`);
  for (const l of LININGS) if (!(l.box.x1 > l.box.x0 && l.box.z1 > l.box.z0)) out.push(`an empty lining in ${l.room}`);
  return out;
}

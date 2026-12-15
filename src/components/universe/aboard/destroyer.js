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
// stood on y = 0 (KIT_TO_DECK), with the turbolift's lobby and eight fitted rooms
// built from copies of its own. A copy is a piece of the set moved and
// turned by quarter turns, never mirrored or stretched (COPIES).
//
//   KIT, KIT_TO_DECK, MODULE, H
//   DECK                         the station: rooms, doors, starts, spots, kinds
//   LIFT_DOOR, HANGAR_DOOR       the ends of the deck, by the lifts
//   LEAVES: { [door id]: … }     how a door's leaves slide (kitScene.js moves the kit's own)
//   COMPARTMENTS                 the eight rooms behind the small doors
//   COPIES, COPIED               the set's pieces stood again: a region of it, or a node by its name
//   FLOORS: [{ room, x0, x1, z0, z1 }]           the deck the set has no plane for
//   SOLIDS → [{ room, box }]     the walker goes round the linings and each room’s furniture
//   FIXTURES                     the kit's lit faces as area lights: a panel a wall light, a strip a room's roof (deckLights.js)
//   LIGHTS(tools) → rows         ../places/homeLights.js's rows: the spots over you that throw your shadow
//   GRADE, POLISH                the three scene lights turned down to what the lamps leave; the deck's shine
//   LEVELS, levelOf(tier)        what a detail level spends: lit lamps at once, the shadow map, the reflection cube
//   roomOfKit(x, z) → room id    which room a piece of the set at (x, z) on the deck belongs to
//   deckProblems() → [message]   the rooms library's validator, and this file's own checks

import { validateStation } from '../../../lib/rooms/layout';
import { compartmentObstacles } from './compartmentPlan';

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
const LOBBY_RUN = 4 * MODULE; // the spur's four panels a side before its first door
const LOBBY_DEPTH = 2 * LOBBY_RUN + 0.24; // those four twice over, to the turbolift's door

const room = (id, kind, name, x0, x1, z0, z1) => ({ id, kind, name, section: 'deck', x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, y: 0, h: H });
const BIG = Object.freeze({ w: 3.2, h: 2.4, kind: 'slide' });

const passages = [
  room('aft', 'passage', 'Aft passage', ENDS.west, BULKHEADS.aft, -HALF, HALF),
  room('mid', 'passage', 'Command passage', BULKHEADS.aft, BULKHEADS.cross, -HALF, HALF),
  room('cross', 'junction', 'Junction', BULKHEADS.cross, BULKHEADS.fore, JUNCTION.north, JUNCTION.south),
  room('fore', 'passage', 'Forward passage', BULKHEADS.fore, ENDS.east, -HALF, HALF),
  room('spur', 'passage', 'Hangar passage', JUNCTION.x - HALF, JUNCTION.x + HALF, SPUR_END, JUNCTION.north),
  room('lift', 'lift', 'Bridge turbolift', JUNCTION.x0, JUNCTION.x1, JUNCTION.south, JUNCTION.south + LOBBY_DEPTH),
];

// The kit's small doors, in metres on the deck. The traveller faces local −Z
// entering a room, so its door is centred on +Z. The two rooms beside the spur
// sit between it and the flanking cabins. Their depth is three panels there.
const SMALL = { w: 1.42, h: 2.16, kind: 'slide' };
const passageDoors = [
  ['quarters', 'Captain’s quarters', 'aft', -6.601, -HALF, 0, 'Venator_Door4'],
  ['barracks', 'Crew quarters', 'aft', -6.601, HALF, 2, 'Venator_Door3'],
  ['medbay', 'Medical bay', 'mid', 2.219, -HALF, 0, 'Venator_Door5'],
  ['mess', 'Crew mess', 'mid', 2.219, HALF, 2, 'Venator_Door1'],
  ['navigation', 'Navigation', 'fore', 15.743, -HALF, 0, 'Venator_Door6'],
  ['briefing', 'Briefing room', 'fore', 15.743, HALF, 2, 'Venator_Door7'],
  ['comms', 'Communications', 'spur', JUNCTION.x - HALF, -6.761, 1, 'Venator_Door'],
  ['engineering', 'Engineering', 'spur', JUNCTION.x + HALF, -6.761, -1, 'Venator_Door2'],
];

const at = (r, x, z) => [r.x + r.cos * x + r.sin * z, r.z - r.sin * x + r.cos * z];
export const COMPARTMENTS = Object.freeze(passageDoors.map(([id, name, passage, x, z, turn, leaf]) => {
  const sin = Math.round(Math.sin(turn * Math.PI / 2));
  const cos = Math.round(Math.cos(turn * Math.PI / 2));
  const depth = (sin ? 3 : 7) * MODULE;
  const door = { id: passage + '-' + id, a: passage, b: id, x, z, axis: sin ? 'z' : 'x', ...SMALL };
  return {
    id, name, kind: 'compartment', section: 'deck', passage, door, leaf, turn, sin, cos, depth,
    x: x - sin * depth / 2, y: 0, z: z - cos * depth / 2,
    w: sin ? depth : 2 * WALL, d: sin ? 2 * WALL : depth, h: H,
  };
}));
const rooms = [...passages, ...COMPARTMENTS];

const doors = [
  { id: 'aft-mid', a: 'aft', b: 'mid', x: BULKHEADS.aft, z: 0, axis: 'z', ...BIG },
  { id: 'mid-cross', a: 'mid', b: 'cross', x: BULKHEADS.cross, z: 0, axis: 'z', ...BIG },
  { id: 'cross-fore', a: 'cross', b: 'fore', x: BULKHEADS.fore, z: 0, axis: 'z', ...BIG },
  { id: 'cross-spur', a: 'cross', b: 'spur', x: JUNCTION.x, z: JUNCTION.north, axis: 'x', ...BIG },
  { id: 'cross-lift', a: 'cross', b: 'lift', x: JUNCTION.x, z: JUNCTION.south, axis: 'x', ...BIG },
  ...COMPARTMENTS.map((r) => r.door),
];

// where you step out of the turbolift, facing the junction: far enough from its door for the camera behind you;
// and its door, where E takes it back up (LIFT_DOOR: within `reach` of it)
const pad = Object.freeze({ room: 'lift', x: JUNCTION.x, z: JUNCTION.south + LOBBY_DEPTH - 3.4, yaw: 0 });
export const LIFT_DOOR = Object.freeze({ x: JUNCTION.x, z: JUNCTION.south + LOBBY_DEPTH - 0.5, reach: 2 });

export const HANGAR_DOOR = Object.freeze({ x: JUNCTION.x, z: SPUR_END + 0.5, reach: 2 });

export const DECK = Object.freeze({
  id: 'aboard:destroyer',
  name: 'Star Destroyer',
  era: 'sw',
  family: 'sw',
  type: 'ship',
  size: 'small',
  levelHeight: 12,
  kinds: Object.freeze(['passage', 'junction', 'lift', 'compartment']),
  sections: { deck: 'Command deck' },
  rooms,
  doors,
  lifts: [],
  starts: { rebel: pad, imperial: pad },
  spots: Object.fromEntries([['pad', { room: pad.room, x: pad.x, z: pad.z }], ...rooms.filter((r) => r.id !== 'lift').map((r) => [r.id, { room: r.id, x: r.x, z: r.z }])]),
});

// How a door's leaves slide. A bulkhead's two leaves are the kit's own pair (named `leaves`, as the set
// has them: four pairs drawn back, one shut): each shut SHUT from the doorway's middle and drawn SLIDE
// further along the wall, the first toward −, the second toward +.
export const LEAF = Object.freeze({ shut: 0.385, slide: 2.485 });
export const LEAVES = Object.freeze({
  'aft-mid': { leaves: ['L_Door_Part5', 'L_Door_Part6'], axis: 'z' },
  'mid-cross': { leaves: ['L_Door_Part7', 'L_Door_Part8'], axis: 'z' },
  'cross-fore': { leaves: ['L_Door_Part9', 'L_Door_Part10'], axis: 'z' },
  'cross-spur': { leaves: ['L_Door_Part11', 'L_Door_Part12'], axis: 'x' },
  'cross-lift': { leaves: ['L_Door_Part1', 'L_Door_Part2'], axis: 'x' },
  // The single panels rise into pockets over their frames. At 80% open
  // (when the walker can cross), the bottom edge already clears a person.
  ...Object.fromEntries(COMPARTMENTS.map((r) => [r.door.id, { leaves: [r.leaf], axis: 'y' }])),
});

// The set's pieces stood again, never mirrored or stretched. Two ways:
//   { room, region: { x0, x1, z0, z1 }, turn, about: [x, z], move: [dx, dz] }
//     every wall panel, wall light, pipe and roof bar of the set whose middle is in `region` (on the deck),
//     turned `turn` quarter turns about `about` and then moved
//   { room, from, at: [x, z], turn }
//     one node of the kit by its name (as far as its first `_Venator`), its middle put at `at`, turned
//     `turn` quarter turns from how it stands in the set
const copies = [];
// the turbolift's lobby: the spur's first four panels a side and its roof over them, turned half round across the
// junction, twice over, and the spur's end wall as the turbolift's door
for (const k of [0, 1]) copies.push({ room: 'lift', region: { x0: JUNCTION.x0 - 0.5, x1: JUNCTION.x1 + 0.5, z0: JUNCTION.north - LOBBY_RUN - 0.1, z1: JUNCTION.north - 0.1 }, turn: 2, about: [JUNCTION.x, (JUNCTION.north + JUNCTION.south) / 2], move: [0, k * LOBBY_RUN] });
copies.push({ room: 'lift', from: 'LargeDoor_End1', at: [JUNCTION.x, JUNCTION.south + LOBBY_DEPTH + 0.13], turn: 2 });
// Reuse the straight panels at their original pitch, a wall light on either
// side and a matching roof bar across each pair. The door has its frame on
// both faces. The final short roof bar bridges the thickness of the passage.
for (const r of COMPARTMENTS) {
  const add = (from, x, z, turn = 0) => copies.push({ room: r.id, from, at: at(r, x, z), turn: r.turn + turn });
  const n = r.sin ? 1 : 3;
  const end = r.depth / 2;
  for (let i = -n; i <= n; i++) {
    const z = i * MODULE;
    add('VenatorLight28', 0, z);
    add(i ? 'WallPanel23' : 'VenatorLights7', -WALL, z);
    add(i ? 'WallPanel15' : 'VenatorLights19', WALL, z);
  }
  add('VenatorLight39', 0, end + 0.12, 1);
  add('Small_DoorFrame', 0, end - 0.13);
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 3; i++) add('WallPanel33', sign * (i + 0.5) * MODULE, -end);
    for (let i = 2; i <= 3; i++) add('WallPanel6', sign * i * MODULE, end - 0.24);
  }
}
export const COPIES = Object.freeze(copies);
// (what a region's copy takes: the walls and the roof, never a frame, a leaf or a deck)
export const COPIED = /^(WallPanel|VenatorLights?|VenatorPipe)\d*$/;

// The deck of each compartment reaches the deck of the passage through
// the sill, with the same seams. The main deck plane stops at ±2.107 m.
export const FLOORS = Object.freeze([
  { room: 'lift', x0: JUNCTION.x0 - 0.02, x1: JUNCTION.x1 + 0.02, z0: JUNCTION.south - 0.2, z1: JUNCTION.south + LOBBY_DEPTH + 0.2 },
  ...COMPARTMENTS.map((r) => ({
    room: r.id,
    x0: r.x - r.w / 2 + Math.min(0, r.sin * 0.23),
    x1: r.x + r.w / 2 + Math.max(0, r.sin * 0.23),
    z0: r.z - r.d / 2 + Math.min(0, r.cos * 0.23),
    z1: r.z + r.d / 2 + Math.max(0, r.cos * 0.23),
  })),
]);

// The passage walls stand proud of their door lines. Keep both runs of
// lining, cutting out the whole opening to the room between the jambs.
function line(r, door, face) {
  const side = door.axis === 'z' ? 'x' : 'z';
  const edge = r[door.axis];
  const span = (door.axis === 'z' ? r.d : r.w) / 2;
  const centre = door[door.axis];
  const runs = [[edge - span, centre - door.w / 2], [centre + door.w / 2, edge + span]];
  const thickness = [Math.min(face, door[side]), Math.max(face, door[side])];
  return runs.map((run) => {
    const [x0, x1] = side === 'x' ? thickness : run;
    const [z0, z1] = side === 'z' ? thickness : run;
    return { room: r.id, box: { x0, x1, z0, z1, y0: 0, y1: H } };
  });
}
export const LININGS = Object.freeze(COMPARTMENTS.flatMap((r) => {
  const passage = passages.find((p) => p.id === r.passage);
  const axis = r.sin ? 'x' : 'z';
  const offset = (r.sin || r.cos) * (HALF - WALL);
  return [...line(passage, r.door, r.door[axis] + offset), ...line(r, r.door, r.door[axis] - offset)];
}));
export const SOLIDS = Object.freeze([...LININGS, ...COMPARTMENTS.flatMap(compartmentObstacles)]);

// The lamps. The kit's wall lights are tall panels of cold white let into the wall, and its roof is bars of
// the same light, one a panel. Each is an area light the size of its own lit face (FIXTURES, deckLights.js):
// a panel of light, soft, that lies in the deck as a streak. They throw no shadow; your shadow is thrown by a
// spot straight down from the roof over you, one of ../places/homeLights.js's rows (LIGHTS), handed to the
// nearest by the lamps' pool. Neither draws a fitting, a cone or a pool of its own: the kit's own lit faces
// are the lamps.
const COLD = '#dfe9ff';
const WALL_LIGHTS = Object.freeze({ main: [17.26, 14.23, 3.73, 0.71, -5.09, -8.11], spur: [-5.245, -8.275], lobby: [5.235, 5.235 + LOBBY_RUN] });
const roomAtX = (x) => (x < BULKHEADS.aft ? 'aft' : x < BULKHEADS.cross ? 'mid' : x < BULKHEADS.fore ? 'cross' : 'fore');
const PANEL = Object.freeze({ w: 0.42, h: 1.9, y: 1.3, out: 0.06, strength: 13 }); // a wall light's lit face, and how bright (nits, as three counts them)
const STRIP = Object.freeze({ w: 0.5, y: H - 0.04, strength: 5 }); // the roof's bars as one strip a room, down its middle
const wall = (roomId, x, z, face) => ({ kind: 'wall', room: roomId, at: [x + face[0] * PANEL.out, PANEL.y, z + face[2] * PANEL.out], face, size: [PANEL.w, PANEL.h], colour: COLD, strength: PANEL.strength });
const strip = (r) => {
  const along = r.w >= r.d ? 'x' : 'z';
  const long = (along === 'x' ? r.w : r.d) - 0.6;
  // (its long side along the room: the light's own up is across it)
  return { kind: 'roof', room: r.id, at: [r.x, STRIP.y, r.z], face: [0, -1, 0], up: along === 'x' ? [0, 0, 1] : [1, 0, 0], along, long, size: [long, STRIP.w], colour: COLD, strength: STRIP.strength };
};
export const FIXTURES = Object.freeze([
  ...WALL_LIGHTS.main.flatMap((x) => [-1, 1].map((s) => wall(roomAtX(x), x, s * WALL, [0, 0, -s]))),
  ...WALL_LIGHTS.spur.flatMap((z) => [JUNCTION.x0, JUNCTION.x1].map((x) => wall('spur', x, z, [Math.sign(JUNCTION.x - x), 0, 0]))),
  ...WALL_LIGHTS.lobby.flatMap((z) => [JUNCTION.x0, JUNCTION.x1].map((x) => wall('lift', x, z, [Math.sign(JUNCTION.x - x), 0, 0]))),
  ...COMPARTMENTS.flatMap((r) => [-1, 1].flatMap((sign) => {
    const [x, z] = at(r, sign * WALL, 0);
    const panel = wall(r.id, x, z, [-sign * r.cos, 0, sign * r.sin]);
    if (r.sin) return [panel];
    // The two slotted columns on the back bulkhead, one lit face per column.
    const [a, b] = at(r, sign * 1.9, -r.depth / 2 + 0.21);
    return [panel, { ...panel, at: [a, 1.32, b], face: [0, 0, r.cos], size: [0.17, 1.9] }];
  })),
  ...rooms.map(strip),
]);
// (your shadow's: a wide spot straight down from the roof, weak beside the panels; the pool's first casts)
const roof = (roomId, x, z) => ({ kind: 'spot', room: roomId, at: [x, H - 0.1, z], to: [x, 0, z], colour: COLD, strength: 9, reach: 8, angle: 1.1, soft: 1, cone: 0, pool: 0, fitting: false });
export const LIGHTS = () => [
  ...[-9, -6, -3.6, -0.6, 2.4, 5.2, 12.9, 15.9, 18.6].map((x) => roof(roomAtX(x), x, 0)),
  roof('cross', JUNCTION.x, 0),
  ...COMPARTMENTS.map((r) => roof(r.id, r.x, r.z)),
  ...[-4.2, -6.8, -9.4].map((z) => roof('spur', JUNCTION.x, z)),
  ...[1.6, 4.6].map((z) => roof('lift', JUNCTION.x, JUNCTION.south + z)),
];
// (a warship's passage: no roof key but what throws your shadow, and no fill; the lamps and what the
// walls give back, kitScene.js's own reflections, are the light)
export const GRADE = Object.freeze({ base: { key: 0.22, keyColour: COLD, fill: 0.05, fillColour: COLD, ambient: 0.05, ambientColour: '#aab6d0', haze: 0, exposure: 1.25, strips: 1, reflections: 1 } });
// The deck on every level (the owner, 2026-12-14: “Give low everything too just make it work”): the same lamps,
// shadow, reflections and blade light, fewer and smaller. A level's row: how many shadow spots and how many panels
// of light are lit at once (the nearest), the shadow map's side, the reflection cube's side.
export const LEVELS = Object.freeze({
  low: Object.freeze({ spots: 1, panels: 2, shadow: 512, cube: 64 }),
  mid: Object.freeze({ spots: 1, panels: 4, shadow: 1024, cube: 128 }),
  high: Object.freeze({ spots: 2, panels: 6, shadow: 2048, cube: 256 }),
  ultra: Object.freeze({ spots: 2, panels: 10, shadow: 2048, cube: 256 }),
});
export const levelOf = (tier) => LEVELS[tier] ?? LEVELS.high;
// the deck is polished: the kit's floor at this share of its own roughness map, so the wall lights lie in it
export const POLISH = 0.42;

// which room a piece of the set belongs to, by where its middle is on the deck: the room whose box holds
// it, else the nearest (a frame stands on a line between two, a wall panel just outside its room's box)
export function roomOfKit(x, z) {
  let best = null;
  let near = Infinity;
  for (const r of passages) {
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

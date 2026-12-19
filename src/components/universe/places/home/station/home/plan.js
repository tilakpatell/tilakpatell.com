// The Home station, the concourse, where the dock stands it, and the plan
// every one of its rooms is built from: the owner’s (his runner’s
// stations/home_plan.js), its boxes kept but for the hangar, which is built
// for a ship its true size, as Projects’ is. His station is built in its own
// frame (the bay’s mouth to space at −z, the way from the ship to the screen
// one straight line along +z at x 0); the dock’s bay opens to space at +z
// with its back wall at z 0, so the station is turned half round the upright,
// and its rooms, doorways and solids are said here in the dock’s frame for
// the rooms library (src/lib/rooms): the walker, the doors, the paths. Pure.
//
//   ACC, ACCH: the station’s colour (a number, a CSS colour)
//   HB, LB, AB, CB, GB, SB, OB: the rooms’ inside boxes { x0, x1, z0, z1, h }, his frame: the hangar, the lift
//     lobby, the atrium, the cantina, the garden, the screen room, the observation gallery
//   HANGAR: the hangar’s ship volume: its box, its middle line, its door, its pads (largest first)
//   BAY: his record of where a visiting ship comes in (mouth, pad, padR, approach), over the larger hangar
//   DOME, ORR: the atrium’s dome and the orrery under it
//   door(a, b, y1, accent?), hole(a, b, y1): an opening, his
//   SHELLS: { [zone]: { box, open, roof? } } every room’s box and its openings (shell.js’s room() and hull())
//   TURN, AT; toDock([x, y, z]), fromDock, yawToDock(yaw): the turn and move that stand it in the dock
//   ROOMS, DOORS, KINDS: the rooms library’s, the dock’s frame (a room’s box reaches the far face of the wall
//     it shares with the one before it on the way in, so a doorway stands on both); every doorway an arch
//   ZONE_ROOM, roomOf(zone): a zone’s room (his zones by name, the plan’s rooms by the spine’s names)
//   PAD, BERTH, HULL: pad 01, where a ship comes in and how (places/hangarRun.js), and the hull as the map meets it
//   POCKETS: the walls’ own thickness inside the rooms’ boxes, as solids to the walker
//   solidsOf(blocks) → [{ room, circle }]: his blocks ([x, y, z, r], his frame) as the walker’s
//   CANTINA_TABLES, CANTINA_SEATS: the cantina's tables, and its seats ([x, z, yaw]) for the crowd, his frame
//   CONSOLE, BAR_AT, POSTCARD_AT, POSTCARD_STAND, SCOPE, BOARD, SCREEN: where the things to do, the board of them and the screen stand, his frame
//   PANELS: { [key]: { zone, side, a, y, w, h, slot } } his panels on the walls, each showing the site’s words
//     (`slot`, places/homeWords.js), his frame (shell.js’s panel(): `a` along its side, `y` its middle’s height)
//   readSpots() → [spot]: where you stand to read each panel, the dock’s spots (kind 'read'), the dock’s frame

export const ACC = 0xffd27a,
  ACCH = '#ffd27a';

// The hangar’s ship volume, his frame, metres. He drew this bay round a twelve-metre fighter (40 by 28 m under 14, a
// mouth 32 by 11, a pad of 7.5 m). The site’s ships are their true size (the owner, 2026-12-14: “Scale the ship
// correctly in the hangars”): a light freighter is 35 m long, so the bay is the size Projects’ is, 72 by 104 m under
// 24, its mouth 50 by 16, from the same panels, trusses and lamps, nothing in it scaled. Its back wall, where the
// lobby leaves, stands where his stood (z 0), so every room behind it is where he put it; the mouth goes out to
// z −104, and the bay grows east and west about the way in.
//   x0 … x1, z0 … z1, h: the room; cx: its middle line; door: half its width and its height;
//   pads: where ships stand, the largest first (r: the pad’s radius; a pad takes a hull its paint holds), each the
//   same way from the mouth as Projects’: pad 01 38 m in, the two a fighter’s size 82 m in, either side of the way
export const HANGAR = Object.freeze({
  x0: -36,
  x1: 36,
  z0: -104,
  z1: 0,
  h: 24,
  cx: 0,
  door: Object.freeze({ half: 25, h: 16 }),
  pads: Object.freeze([Object.freeze({ id: '01', x: 0, z: -66, r: 21 }), Object.freeze({ id: '02', x: 15, z: -22, r: 9 }), Object.freeze({ id: '03', x: -15, z: -22, r: 9 })]),
});

// His interior boxes. Rooms that share a door stand 1.2 m apart (two wall thicknesses). (Not frozen: the shell’s
// room() writes its openings and its group on the box it builds, as his did.)
const box = (x0, x1, z0, z1, h) => ({ x0, x1, z0, z1, h });
export const HB = box(HANGAR.x0, HANGAR.x1, HANGAR.z0, HANGAR.z1, HANGAR.h),
  LB = box(-6, 6, 1.2, 9.2, 5),
  AB = box(-24, 24, 10.4, 26.4, 8.5),
  CB = box(-43.2, -25.2, 8.4, 26.4, 5),
  GB = box(25.2, 43.2, 8.4, 26.4, 10),
  SB = box(-8, 8, 27.6, 39.6, 9),
  OB = box(9.2, 25.2, 27.6, 39.6, 7);

/** The bay: where a visiting ship comes in, sets down and leaves (his BAY, over the larger hangar; the dock lands the ship). */
export const BAY = Object.freeze({
  mouth: Object.freeze({ side: 'n', a: HANGAR.cx - HANGAR.door.half, b: HANGAR.cx + HANGAR.door.half, y1: HANGAR.door.h, kind: 'mouth' }), // the door field, in the plane z = z0
  pad: Object.freeze([HANGAR.pads[0].x, HANGAR.pads[0].z]),
  padR: HANGAR.pads[0].r,
  // (straight in along +z at x 0, level with the middle of the mouth: his, moved with it)
  approach: Object.freeze([
    [0, 7, HANGAR.z0 - 92],
    [0, 6, HANGAR.z0 - 32],
    [0, 5, HANGAR.z0 - 2],
    [0, 2.5, HANGAR.pads[0].z],
  ]),
});
export const DOME = Object.freeze({ x: 0, z: 18.4, a: 7.4, rise: 3.9 }),
  ORR = Object.freeze({ y: 5.5, ring: 3.3, sun: 0.62 });
export const door = (a, b, y1, accent = ACC) => ({ a, b, y1, kind: 'door', accent }),
  hole = (a, b, y1) => ({ a, b, y1, kind: 'hole' });

// Every room’s openings, his: a door is lined by the room it opens from, the room beyond says the same span a hole.
const win = (a, b, y0, y1, pitch) => ({ a, b, y0, y1, kind: 'window', pitch });
export const SHELLS = Object.freeze({
  hangar: { box: HB, open: { n: [BAY.mouth], s: [door(-2, 2, 3.6)] } },
  lobby: { box: LB, open: { n: [hole(-2, 2, 3.6)], s: [door(-2, 2, 3.6)] } },
  atrium: { box: AB, open: { n: [hole(-2, 2, 3.6)], w: [door(15.4, 19.4, 3.8, 0xffae5c)], e: [door(15.4, 19.4, 3.8, 0xb9e28a)], s: [door(-2.5, 2.5, 4.2), door(15, 19, 3.6, 0x9fd0ff)] }, roof: false },
  cantina: { box: CB, open: { e: [hole(15.4, 19.4, 3.8)] } },
  garden: { box: GB, open: { w: [hole(15.4, 19.4, 3.8)], e: [win(9.9, 15.4, 0.9, 8.2, 2.75), win(19.4, 24.9, 0.9, 8.2, 2.75)] }, roof: false },
  gallery: { box: OB, open: { n: [hole(15, 19, 3.6)], s: [win(10.2, 24.2, 0.55, 6.1, 3.5)], e: [win(28.6, 38.6, 0.55, 6.1, 3.33)] } },
  screen: { box: SB, open: { n: [hole(-2.5, 2.5, 4.2)] } },
});

export const TURN = Math.PI;
// (turned half round: the hangar’s middle line is the dock’s, its back wall at z 0 and its mouth at the far end)
export const AT = Object.freeze([HANGAR.cx, 0, HANGAR.z1]);
export const toDock = ([x, y, z]) => [-x + AT[0], y + AT[1], -z + AT[2]];
export const fromDock = toDock; // (a half turn and a move: its own inverse)
export const yawToDock = (yaw) => yaw + TURN;

// the rooms by the spine’s names where the spine has one (the bay, the lobby, the hall, the screen room), so who
// stands where and what is said there reads as it did; his zones by his
export const ZONE_ROOM = Object.freeze({ hangar: 'bay', lobby: 'lobby', atrium: 'hall', cantina: 'cantina', garden: 'garden', gallery: 'gallery', screen: 'screen' });
export const roomOf = (zone) => ZONE_ROOM[zone] ?? zone;
const NAMES = Object.freeze({ bay: 'Hangar bay', lobby: 'Lift lobby', hall: 'The atrium', cantina: 'The cantina', garden: 'The garden', gallery: 'The observation gallery', screen: 'The Home screen' });
const KIND = Object.freeze({ bay: 'bay', lobby: 'lobby', hall: 'atrium', cantina: 'cantina', garden: 'garden', gallery: 'observation', screen: 'screen' });
export const KINDS = Object.freeze(['atrium', 'cantina', 'garden', 'observation']);

// each room’s box for the rooms library, his frame: his, reaching back over the walls between it and the room before
// it on the way in (the lobby to the hangar’s back wall, the atrium to the lobby’s, a wing to the atrium’s)
const OWN = Object.freeze({
  bay: [HB.x0, HB.x1, HB.z0, HB.z1, HB.h],
  lobby: [LB.x0, LB.x1, HB.z1, LB.z1, LB.h],
  hall: [AB.x0, AB.x1, LB.z1, AB.z1, AB.h],
  cantina: [CB.x0, AB.x0, CB.z0, CB.z1, CB.h],
  garden: [AB.x1, GB.x1, GB.z0, GB.z1, GB.h],
  gallery: [OB.x0, OB.x1, AB.z1, OB.z1, OB.h],
  screen: [SB.x0, SB.x1, AB.z1, SB.z1, SB.h],
});
const boxToDock = ([x0, x1, z0, z1]) => {
  const [ax, , az] = toDock([x0, 0, z0]);
  const [bx, , bz] = toDock([x1, 0, z1]);
  return { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) };
};
export const ROOMS = Object.freeze(
  Object.entries(OWN).map(([id, own]) => {
    const b = boxToDock(own);
    return Object.freeze({ id, kind: KIND[id], name: NAMES[id], x0: b.x0, z0: b.z0, w: b.x1 - b.x0, d: b.z1 - b.z0, h: own[4] });
  }),
);

// the doorways, his frame: where the way crosses a wall ([x, z] its middle, the wall’s axis, its width, its height)
const WAYS = Object.freeze([
  ['bay-lobby', 'bay', 'lobby', 0, HB.z1, 'x', 4, 3.6],
  ['lobby-hall', 'lobby', 'hall', 0, LB.z1, 'x', 4, 3.6],
  ['hall-cantina', 'hall', 'cantina', AB.x0, 17.4, 'z', 4, 3.8],
  ['hall-garden', 'hall', 'garden', AB.x1, 17.4, 'z', 4, 3.8],
  ['hall-screen', 'hall', 'screen', 0, AB.z1, 'x', 5, 4.2],
  ['hall-gallery', 'hall', 'gallery', 17, AB.z1, 'x', 4, 3.6],
]);
export const DOORS = Object.freeze(
  WAYS.map(([id, a, b, x, z, axis, w, h]) => {
    const [dx, , dz] = toDock([x, 0, z]);
    return Object.freeze({ id, a, b, x: dx, z: dz, axis, w, h, kind: 'arch' });
  }),
);

// (pad 01, a ship on it as his visitor stood: where a station with no berth would stand one)
const PAD_AT = toDock([HANGAR.pads[0].x, 0, HANGAR.pads[0].z]);
export const PAD = Object.freeze({ room: 'bay', x: PAD_AT[0], z: PAD_AT[2], yaw: yawToDock(2.62) });
// Where a ship comes in, and how (places/hangarRun.js’s berth), the dock’s frame, metres and metres a second: as
// Projects’ (its plan.js), the bay being the same: through the mouth at half its height on the line of the pad its
// length takes; a hull no pad holds does not come in.
const DOOR_Z = toDock([0, 0, HANGAR.z0])[2] + 1;
export const BERTH = Object.freeze({
  door: Object.freeze({ x: toDock([HANGAR.cx, 0, 0])[0], y: HANGAR.door.h / 2, z: DOOR_Z }),
  yaw: 0,
  reach: 30,
  back: 0, // (the back wall, the dock’s z: nothing stops nearer it than half its length and four metres)
  pads: Object.freeze(HANGAR.pads.map((p) => Object.freeze({ id: p.id, x: toDock([p.x, 0, p.z])[0], z: toDock([p.x, 0, p.z])[2], r: p.r }))),
  speeds: Object.freeze({ slow: 25, fast: 60, hot: 110 }),
  launch: Object.freeze({
    slow: Object.freeze({ accel: 12, speed: 45, rise: 1.6 }),
    fast: Object.freeze({ accel: 60, speed: 150, rise: 0.7 }),
    burst: Object.freeze({ accel: 60, speed: 150, rise: 0.7 }),
  }),
});

// the walls’ thickness that the rooms’ boxes take in (so their doorways meet): solid, but for the doorways
const strip = (room, own, gaps) => {
  const along = own[1] - own[0] >= own[3] - own[2] ? 0 : 2;
  const out = [];
  let from = own[along];
  for (const [a, b] of [...gaps, [own[along + 1], own[along + 1]]]) {
    if (a > from) {
      const piece = [...own];
      piece[along] = from;
      piece[along + 1] = a;
      out.push({ room, box: { ...boxToDock(piece), y0: 0, y1: 8 } });
    }
    from = b;
  }
  return out;
};
export const POCKETS = Object.freeze([
  ...strip('lobby', [LB.x0, LB.x1, HB.z1, LB.z0], [[-2, 2]]),
  ...strip('hall', [AB.x0, AB.x1, LB.z1, AB.z0], [[-2, 2]]),
  ...strip('cantina', [CB.x1, AB.x0, CB.z0, CB.z1], [[15.4, 19.4]]),
  ...strip('garden', [AB.x1, GB.x0, GB.z0, GB.z1], [[15.4, 19.4]]),
  ...strip('gallery', [OB.x0, OB.x1, AB.z1, OB.z0], [[15, 19]]),
  ...strip('screen', [SB.x0, SB.x1, AB.z1, SB.z0], [[-2.5, 2.5]]),
]);

const inRoom = (x, z) => ROOMS.find((r) => x >= r.x0 && x <= r.x0 + r.w && z >= r.z0 && z <= r.z0 + r.d)?.id ?? 'bay';
export function solidsOf(blocks) {
  // (a block stands on its own floor, y: it stops a walker there, his runner’s walkable())
  return blocks.map(([x, y = 0, z, r]) => {
    const [dx, , dz] = toDock([x, 0, z]);
    return { room: inRoom(dx, dz), circle: { x: dx, z: dz, r, y0: y, y1: y + 8 } };
  });
}

// The hull round the rooms as the map meets it (places/homeBays.js’s bayMeets), the dock’s frame, metres: a box a
// room, out by its wall and plating (shell.js’s T and CLAD) and over by its roof’s, its floor’s underside at −1.6;
// and what is open in it, the hangar’s own room and the slot through its mouth’s wall
const O = 0.95;
const bayRoom = ROOMS.find((r) => r.id === 'bay');
export const HULL = Object.freeze({
  solid: Object.freeze(ROOMS.map((r) => Object.freeze({ x0: r.x0 - O, x1: r.x0 + r.w + O, y0: -1.6, y1: r.h + O, z0: r.z0 - O, z1: r.z0 + r.d + O }))),
  open: Object.freeze([
    Object.freeze({ x0: bayRoom.x0, x1: bayRoom.x0 + bayRoom.w, y0: 0, y1: bayRoom.h, z0: bayRoom.z0, z1: bayRoom.z0 + bayRoom.d }),
    Object.freeze({ x0: BERTH.door.x - HANGAR.door.half, x1: BERTH.door.x + HANGAR.door.half, y0: 0, y1: HANGAR.door.h, z0: bayRoom.z0 + bayRoom.d - 0.1, z1: bayRoom.z0 + bayRoom.d + O + 0.1 }),
  ]),
});

// Where the things to do stand, his frame: the course console by the orrery ([x, z, its turn]), the bar along the
// cantina’s west wall (its counter’s middle, a stool’s width out), the six postcards where he laid them ([x, y, z,
// its turn], y the table’s top), and the board of things to do on the lobby’s east wall (his panel’s place)
export const CONSOLE = Object.freeze([5.4, 13.9, 2.3]);
export const BAR_AT = Object.freeze([CB.x0 + 2.35, 17.4]);
// the cantina's seats, his frame ([x, z, yaw], facing (sin yaw, cos yaw)), as cantina.js lays the stools and sofas:
// the five at the counter (its W(-2 + k, 3.25)), two or three round each of its five tables at 0.86 m, two on each
// sofa. The crowd sits on them (places/crowdPlace.js); kept in step with cantina.js by plan.test.js
export const CANTINA_TABLES = Object.freeze([
  [-31.8, 10.6, 0],
  [-36.4, 12.2, 1],
  [-31.8, 24.2, 0],
  [-36.4, 22.6, 1],
  [-28.2, 21.4, 1],
]);
export const CANTINA_SEATS = Object.freeze([
  ...[0, 1, 2, 3, 4].map((k) => Object.freeze([CB.x0 + 3.25, 17.4 - (-2 + k), -Math.PI / 2])),
  ...CANTINA_TABLES.flatMap(([x, z, free], i) =>
    Array.from({ length: free ? 3 : 2 }, (_, k) => {
      const a = free ? (k * 2 * Math.PI) / 3 + i : z < 17 ? 0.5 + k * 2.14 : -0.5 - k * 2.14;
      const sx = x + Math.cos(a) * 0.86;
      const sz = z + Math.sin(a) * 0.86;
      return Object.freeze([sx, sz, Math.atan2(x - sx, z - sz)]);
    }),
  ),
  ...[-0.7, 0.7].flatMap((dx) => [Object.freeze([-31.8 + dx, 9.02, 0]), Object.freeze([-31.8 + dx, 25.78, Math.PI])]),
]);
export const POSTCARD_AT = Object.freeze([
  Object.freeze([10.9, 0.462, 18.2, 0.4]),
  Object.freeze([-36.5, 0.742, 12.4, 0.7]),
  Object.freeze([-31.6, 0.742, 24.35, -0.4]),
  Object.freeze([-28.3, 0.742, 21.2, 2.2]),
  // (the gallery’s two on the side tables between its pairs of chairs: his pair()’s table, 0.2 m toward the glass)
  Object.freeze([13.4, 0.522, 37.4, 0.5]),
  Object.freeze([23.2, 0.522, 31.4, Math.PI / 2 + 0.5]),
]);
// where you stand to read each, his frame: a step and a half off its table, between the chairs and stools round it
export const POSTCARD_STAND = Object.freeze([
  Object.freeze([9.85, 17.1]),
  Object.freeze([-37.1, 13.8]),
  Object.freeze([-31.7, 22.7]),
  Object.freeze([-27.31, 22.33]),
  Object.freeze([13.4, 35.9]),
  Object.freeze([21.7, 31.4]),
]);
// (the gallery’s telescope, his, and where you stand to look through it: behind its eyepiece, the way his camera flew)
export const SCOPE = Object.freeze({ at: Object.freeze([23.3, 37.6]), stand: Object.freeze([22.35, 36.25]) });
export const BOARD = Object.freeze({ x: LB.x1, y: 2.55, z: 5.2, w: 3.1, h: 3.33 });
// his screen in the screen room, on its far wall facing the way in: its size, its middle’s height, its plane
export const SCREEN = Object.freeze({ w: 10, h: 6.25, y: 4.45, z: SB.z1 - 0.13 });

// His panels on the walls, his frame: which room, which wall, how far along it, how high its middle, its size, and the
// site’s words it shows (the dock opens their card: places/homeWords.js’s slots)
const panelAt = (zone, side, a, y, w, h, slot) => Object.freeze({ zone, side, a, y, w, h, slot });
export const PANELS = Object.freeze({
  departures: panelAt('hangar', 'w', -10.5, 5.6, 6.6, 6.6 * 0.5625, 'directory'),
  directory: panelAt('lobby', 'w', 5.2, 2.55, 3.1, 3.33, 'directory'),
  portrait: panelAt('atrium', 'n', -16.5, 3.3, 3.4, 4.58, 'portrait'),
  about: panelAt('atrium', 'n', -8.7, 2.9, 3.2, 3.5, 'about'),
  orrery: panelAt('atrium', 'n', 8.7, 2.9, 3.2, 3.5, 'orrery'),
  chart: panelAt('atrium', 'n', 16.5, 3.3, 3.4, 4.58, 'orrery'),
  study: panelAt('atrium', 's', -8.7, 2.9, 3.2, 3.5, 'study'),
  focus: panelAt('atrium', 's', 8.7, 2.9, 3.2, 3.5, 'focus'),
  clock: panelAt('cantina', 'n', -39.2, 2.6, 2.7, 2.7, 'clock'),
  skill0: panelAt('garden', 'n', (GB.x0 + GB.x1) / 2, 3.1, 2.9, 2.5, 'skill0'),
  skill1: panelAt('garden', 'e', (GB.z0 + GB.z1) / 2, 3.1, 2.9, 2.5, 'skill1'),
  skill2: panelAt('garden', 's', (GB.x0 + GB.x1) / 2, 3.1, 2.9, 2.5, 'skill2'),
  worlds: panelAt('gallery', 'w', 34.2, 2.85, 3.1, 3.42, 'worlds'),
});
const STAND = 2.3; // metres out from a panel where you stand to read it (homePlan.js’s)
const READ = 1.9; // how far from there it opens (homePlan.js’s)
// (a point `a` along a side of a box, `d` out of the room through its face: shell.js’s at())
const along = (side, B, a, d) => (side === 'n' ? [a, B.z0 - d] : side === 's' ? [a, B.z1 + d] : side === 'w' ? [B.x0 - d, a] : [B.x1 + d, a]);
export function readSpots() {
  return Object.entries(PANELS).map(([key, p]) => {
    const B = SHELLS[p.zone].box;
    const [ax, az] = along(p.side, B, p.a, -0.05);
    const [sx, sz] = along(p.side, B, p.a, -0.05 - STAND);
    const [px, , pz] = toDock([ax, 0, az]);
    const [x, , z] = toDock([sx, 0, sz]);
    return { id: `${roomOf(p.zone)}-${key}`, kind: 'read', room: roomOf(p.zone), x, z, px, pz, reach: READ, slot: p.slot };
  });
}

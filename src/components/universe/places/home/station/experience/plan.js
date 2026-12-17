// The Experience station, the hall of roles, where the dock stands it, and the
// plan every one of its rooms is built from: the owner’s (his runner’s
// stations/experience_plan.js), its boxes kept but for the hangar, which is
// built for a ship its true size, as Home’s and Projects’ are. His station is
// built in its own frame (the bay’s mouth to space at −z, the way from the ship
// to the screen one straight line along +z at x 0: the bay, the lobby, 32 m up
// the nave between six alcoves, the crossing with the rotunda east and the
// instrument room west, the screen straight on); the dock’s bay opens to space
// at +z with its back wall at z 0, so the station is turned half round the
// upright, and its rooms, doorways and solids are said here in the dock’s frame
// for the rooms library (src/lib/rooms). Pure.
//
//   ACC, ACCH, WARM, CASE, DAIS: his colours (numbers; ACCH a CSS colour)
//   HB, LB, NB, RB, IB, SB: the rooms’ inside boxes { x0, x1, z0, z1, h }, his frame: the hangar, the lobby, the
//     nave, the rotunda, the instrument room, the screen room
//   HANGAR, BAY: the hangar’s ship volume (Home’s) and his record of where a visiting ship comes in, over it
//   MU, VAULT, RDOME, ICEN, CROSS: the museum’s measures, the nave’s barrel, the rotunda’s dome, the instrument
//     room’s middle, the crossing’s middle (his C)
//   alcove(i) → { i, s, row, z0, z1, zc, cx, side }: alcove i, west (−x) when i is even, the oldest by the lobby
//   door(a, b, y1, accent?), hole(a, b, y1): an opening, his;  SHELLS: { [zone]: { box, open, roof? } }
//   TURN, AT; toDock([x, y, z]), fromDock, yawToDock(yaw): the turn and move that stand it in the dock
//   ROOMS, DOORS, KINDS, ZONE_ROOM, roomOf(zone): the rooms library’s, the dock’s frame; every doorway an arch
//   PAD, BERTH, HULL: pad 01, where a ship comes in and how (places/hangarRun.js), the hull as the map meets it
//   POCKETS: the walls’ own thickness inside the rooms’ boxes, as solids to the walker
//   solidsOf(blocks) → [{ room, circle }]: his blocks ([x, y, z, r], his frame) as the walker’s
//   walkMask(x, z) → false inside the rotunda’s plinth (his frame): the column of light stands on it
//   RING, SCREEN, BOARD, LECTERN: his ring colours, his screen, the lobby’s board, the crossing’s lectern
//   READS: { [key]: { zone, at: [x, z], stand: [x, z], slot } } what is read with E (a case, a plaque, a mark, a
//     panel of tools), his frame;  readSpots() → [spot]: where you stand to read each, the dock’s (kind 'read')

export const ACC = 0xffa94d,
  ACCH = '#ffa94d',
  WARM = 0xffd9a0,
  CASE = 0xffd2a0,
  DAIS = 0xffe2bd;

// The hangar’s ship volume, his frame, metres: Home’s (its plan.js says why), so the two bays take the same ships on
// the same pads. He drew this bay round a twelve-metre fighter (40 by 28 m under 14, a mouth 32 by 11, a pad of
// 7.5 m); its back wall, where the lobby leaves, stands where his stood (z 0), so every room behind it is where he put it.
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
  NB = box(-16, 16, 10.4, 42.4, 10),
  RB = box(17.2, 37.2, 28.4, 48.4, 9),
  IB = box(-31.2, -17.2, 32.4, 44.4, 6),
  SB = box(-8, 8, 43.6, 55.6, 9);

/** The bay: where a visiting ship comes in, sets down and leaves (his BAY, over the larger hangar; the dock lands the ship). */
export const BAY = Object.freeze({
  mouth: Object.freeze({ side: 'n', a: HANGAR.cx - HANGAR.door.half, b: HANGAR.cx + HANGAR.door.half, y1: HANGAR.door.h, kind: 'mouth' }),
  pad: Object.freeze([HANGAR.pads[0].x, HANGAR.pads[0].z]),
  padR: HANGAR.pads[0].r,
  approach: Object.freeze([
    [0, 7, HANGAR.z0 - 92],
    [0, 6, HANGAR.z0 - 32],
    [0, 5, HANGAR.z0 - 2],
    [0, 2.5, HANGAR.pads[0].z],
  ]),
});

/** The museum’s measures, his. */
export const MU = Object.freeze({ col: 6, colR: 0.55, len: 8, part: 0.5, partH: 7, dais: 11, daisR: 2.4, daisH: 0.32, cross: 34.4, beam: 8.3 });
export const VAULT = Object.freeze({ half: 6, rise: 3, R: 7.5, cy: 5.5, th: Math.asin(6 / 7.5) }); // the barrel over the nave’s middle
export const RDOME = Object.freeze({ x: 27.2, z: 38.4, a: 8, rise: 5, ring: 8.4, plinth: 1.5 });
export const ICEN = Object.freeze([-24.2, 38.4]);
// the instrument room’s ring colours, a role each (his RING); his screen in the screen room, on its far wall facing
// the way in (Home’s size: its middle’s height and its plane); the board of things to do on the lobby’s east wall
export const RING = Object.freeze(['#58f29a', '#ffd9a0', '#ff5a4f', '#ffb347', '#6fe3ff', '#b79cff']);
export const SCREEN = Object.freeze({ w: 10, h: 6.25, y: 4.45, z: 55.6 - 0.13 });
export const BOARD = Object.freeze({ x: 6, y: 2.55, z: 5.2, w: 3.1, h: 3.33 });
// the lectern of three questions in the crossing (his, turned to the way), and where you stand at it
export const LECTERN = Object.freeze({ at: Object.freeze([4.9, 41]), stand: Object.freeze([4.9, 39.6]) });
export const CROSS = Object.freeze([0, 38.4]);

/** Alcove i: west (−x) if i is even; its row from the lobby end. */
export function alcove(i) {
  const s = i % 2 === 0 ? -1 : 1,
    row = Math.floor(i / 2),
    z0 = NB.z0 + row * MU.len;
  return { i, s, row, z0, z1: z0 + MU.len, zc: z0 + MU.len / 2, cx: s * MU.dais, side: s < 0 ? 'west' : 'east' };
}

export const door = (a, b, y1, accent = ACC) => ({ a, b, y1, kind: 'door', accent }),
  hole = (a, b, y1) => ({ a, b, y1, kind: 'hole' });

// Every room’s openings, his: a door is lined by the room it opens from, the room beyond says the same span a hole.
export const SHELLS = Object.freeze({
  hangar: { box: HB, open: { n: [BAY.mouth], s: [door(-2, 2, 3.6)] } },
  lobby: { box: LB, open: { n: [hole(-2, 2, 3.6)], s: [door(-2, 2, 3.6)] } },
  nave: { box: NB, open: { n: [hole(-2, 2, 3.6)], e: [door(36.4, 40.4, 3.8, 0x9fc4ff)], w: [door(36.4, 40.4, 3.8, 0x6fe3ff)], s: [door(-2.5, 2.5, 4.2)] }, roof: false },
  rotunda: { box: RB, open: { w: [hole(36.4, 40.4, 3.8)] }, roof: false },
  instr: { box: IB, open: { e: [hole(36.4, 40.4, 3.8)] } },
  screen: { box: SB, open: { n: [hole(-2.5, 2.5, 4.2)] } },
});

export const TURN = Math.PI;
// (turned half round: the hangar’s middle line is the dock’s, its back wall at z 0 and its mouth at the far end)
export const AT = Object.freeze([HANGAR.cx, 0, HANGAR.z1]);
export const toDock = ([x, y, z]) => [-x + AT[0], y + AT[1], -z + AT[2]];
export const fromDock = toDock; // (a half turn and a move: its own inverse)
export const yawToDock = (yaw) => yaw + TURN;

// the rooms by the spine’s names where the spine has one (the bay, the lobby, the hall, the screen room), and the
// wings by the names the station’s rows already use (the rotunda, the instruments)
export const ZONE_ROOM = Object.freeze({ hangar: 'bay', lobby: 'lobby', nave: 'hall', rotunda: 'rotunda', instr: 'instruments', screen: 'screen' });
export const roomOf = (zone) => ZONE_ROOM[zone] ?? zone;
const NAMES = Object.freeze({ bay: 'Hangar bay', lobby: 'Lobby', hall: 'The hall of roles', rotunda: 'The rotunda', instruments: 'The instrument room', screen: 'The Experience screen' });
const KIND = Object.freeze({ bay: 'bay', lobby: 'lobby', hall: 'gallery', rotunda: 'rotunda', instruments: 'study', screen: 'screen' });
export const KINDS = Object.freeze(['rotunda', 'study']);

// each room’s box for the rooms library, his frame: his, reaching back over the walls between it and the room before
// it on the way in; the nave and the rotunda as tall as his zones (his barrel’s crown, his dome’s)
const OWN = Object.freeze({
  bay: [HB.x0, HB.x1, HB.z0, HB.z1, HB.h],
  lobby: [LB.x0, LB.x1, HB.z1, LB.z1, LB.h],
  hall: [NB.x0, NB.x1, LB.z1, NB.z1, VAULT.cy + VAULT.R],
  rotunda: [NB.x1, RB.x1, RB.z0, RB.z1, RB.h + RDOME.rise],
  instruments: [IB.x0, NB.x0, IB.z0, IB.z1, IB.h],
  screen: [SB.x0, SB.x1, NB.z1, SB.z1, SB.h],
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
  ['hall-rotunda', 'hall', 'rotunda', NB.x1, CROSS[1], 'z', 4, 3.8],
  ['hall-instruments', 'hall', 'instruments', NB.x0, CROSS[1], 'z', 4, 3.8],
  ['hall-screen', 'hall', 'screen', 0, NB.z1, 'x', 5, 4.2],
]);
export const DOORS = Object.freeze(
  WAYS.map(([id, a, b, x, z, axis, w, h]) => {
    const [dx, , dz] = toDock([x, 0, z]);
    return Object.freeze({ id, a, b, x: dx, z: dz, axis, w, h, kind: 'arch' });
  }),
);

const PAD_AT = toDock([HANGAR.pads[0].x, 0, HANGAR.pads[0].z]);
export const PAD = Object.freeze({ room: 'bay', x: PAD_AT[0], z: PAD_AT[2], yaw: yawToDock(2.62) });
// Where a ship comes in, and how (places/hangarRun.js’s berth), the dock’s frame: Home’s, the bay being the same.
const DOOR_Z = toDock([0, 0, HANGAR.z0])[2] + 1;
export const BERTH = Object.freeze({
  door: Object.freeze({ x: toDock([HANGAR.cx, 0, 0])[0], y: HANGAR.door.h / 2, z: DOOR_Z }),
  yaw: 0,
  reach: 30,
  back: 0,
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
  ...strip('hall', [NB.x0, NB.x1, LB.z1, NB.z0], [[-2, 2]]),
  ...strip('rotunda', [NB.x1, RB.x0, RB.z0, RB.z1], [[36.4, 40.4]]),
  ...strip('instruments', [IB.x1, NB.x0, IB.z0, IB.z1], [[36.4, 40.4]]),
  ...strip('screen', [SB.x0, SB.x1, NB.z1, SB.z0], [[-2.5, 2.5]]),
]);

const inRoom = (x, z) => ROOMS.find((r) => x >= r.x0 && x <= r.x0 + r.w && z >= r.z0 && z <= r.z0 + r.d)?.id ?? 'bay';
export function solidsOf(blocks) {
  // (a block stands on its own floor, y: it stops a walker there, his runner’s walkable())
  return blocks.map(([x, y = 0, z, r]) => {
    const [dx, , dz] = toDock([x, 0, z]);
    return { room: inRoom(dx, dz), circle: { x: dx, z: dz, r, y0: y, y1: y + 8 } };
  });
}

// (the rotunda’s plinth, his frame: the column of light stands on it, so no one walks into it; the stage’s walkable
// and the dock’s walker read this, home/station/scene.js’s groundOf)
export const walkMask = (x, z) => Math.hypot(x - RDOME.x, z - RDOME.z) > RDOME.plinth + 0.35;

// The hull round the rooms as the map meets it (places/homeBays.js’s bayMeets), the dock’s frame: as Home’s
const O = 0.95;
const bayRoom = ROOMS.find((r) => r.id === 'bay');
export const HULL = Object.freeze({
  solid: Object.freeze(ROOMS.map((r) => Object.freeze({ x0: r.x0 - O, x1: r.x0 + r.w + O, y0: -1.6, y1: r.h + O, z0: r.z0 - O, z1: r.z0 + r.d + O }))),
  open: Object.freeze([
    Object.freeze({ x0: bayRoom.x0, x1: bayRoom.x0 + bayRoom.w, y0: 0, y1: bayRoom.h, z0: bayRoom.z0, z1: bayRoom.z0 + bayRoom.d }),
    Object.freeze({ x0: BERTH.door.x - HANGAR.door.half, x1: BERTH.door.x + HANGAR.door.half, y0: 0, y1: HANGAR.door.h, z0: bayRoom.z0 + bayRoom.d - 0.1, z1: bayRoom.z0 + bayRoom.d + O + 0.1 }),
  ]),
});

// What is read with E, his frame: where it is and where you stand to read it, and the site’s words it opens
// (places/homeWords.js’s slots). An alcove’s case (its role’s card, which stamps the passport) is read from the
// nave’s side, its plaque from inside the alcove between the dais and the partition; the rotunda’s marks are their
// role’s card (his roleCard), the instrument room’s panels each role’s tools.
const MARKS = [
  ['n', 22.7],
  ['n', 31.7],
  ['e', 33.9],
  ['e', 42.9],
  ['s', 31.7],
  ['s', 22.7],
];
const onWall = (B, side, a, d) => (side === 'n' ? [a, B.z0 + d] : side === 's' ? [a, B.z1 - d] : side === 'w' ? [B.x0 + d, a] : [B.x1 - d, a]);
const READS_ = {};
for (let i = 0; i < 6; i++) {
  const a = alcove(i);
  READS_[`case${i}`] = { zone: 'nave', at: [a.s * 7.5, a.z0 + 1.9], stand: [a.s * 5.2, a.z0 + 1.9], slot: `role${i}` };
  const pz = a.z1 - MU.part / 2 - 0.05;
  READS_[`plaque${i}`] = { zone: 'nave', at: [a.cx + a.s * 0.4, pz], stand: [a.cx + a.s * 0.4, pz - 0.7], slot: `role${i}` };
  const [side, along] = MARKS[i];
  READS_[`mark${i}`] = { zone: 'rotunda', at: onWall(RB, side, along, 0.05), stand: onWall(RB, side, along, 2.3), slot: `role${i}` };
  const tside = i < 3 ? 'n' : 's';
  const ta = [-28.5, -24.2, -19.9][i % 3];
  READS_[`tools${i}`] = { zone: 'instr', at: onWall(IB, tside, ta, 0.05), stand: onWall(IB, tside, ta, 2.3), slot: `tools${i}` };
}
export const READS = Object.freeze(READS_);
const READ = 1.9; // how far from where you stand it opens (homePlan.js’s)
export function readSpots() {
  return Object.entries(READS).map(([key, r]) => {
    const [px, , pz] = toDock([r.at[0], 0, r.at[1]]);
    const [x, , z] = toDock([r.stand[0], 0, r.stand[1]]);
    return { id: `${roomOf(r.zone)}-${key}`, kind: 'read', room: roomOf(r.zone), x, z, px, pz, reach: READ, slot: r.slot };
  });
}

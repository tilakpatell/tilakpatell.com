// The Projects station where the dock stands it. The station is built in its
// own frame (the owner’s reference station’s: its hangar about the origin,
// its door to space at −z); the dock’s bay opens to space at +z with its back
// wall at z = 0, so the station is turned half round the upright and moved 30
// m, and its rooms, doorways and solids are said here in the dock’s frame for
// the rooms library (src/lib/rooms): the walker, the doors, the paths. Pure.
//
//   TURN, AT: the turn about the upright (radians) and the move (metres) that stand the station in the dock
//   toDock([x, y, z]) → the dock’s point for one of the station’s own; fromDock: its inverse
//   yawToDock(yaw) → a heading turned with it
//   ROOMS: [{ id, kind, name, x0, z0, w, d, h }] the seven rooms, the dock’s frame; a room’s box reaches the
//     middle of the wall it shares with the next, so a doorway stands on both
//   DOORS: [{ id, a, b, x, z, axis, w, h }] the six doorways, open arches
//   KINDS: the rooms’ kinds beyond the spine’s
//   HANGAR: the hangar’s ship volume, the reference’s frame (its room, its door, its pads)
//   PAD: { room, x, z, yaw } pad 01’s middle; BERTH: where a ship comes in, and how (places/hangarRun.js), its
//     door { x, y, z } the mouth’s middle; HULL: { solid, open } boxes { x0, x1, y0, y1, z0, z1 }, the hull as the map meets it
//   POCKETS: [{ room, box }] the walls’ own thickness inside those boxes, as solids to the walker
//   solidsOf(blocks) → [{ room, circle }] the reference’s own blocks ([x, y, z, r], its frame) as the walker’s

// The hangar’s ship volume, the reference’s own frame, metres. The reference drew its bay round a twelve-metre
// fighter (44 by 60 m under 16, a door 32 by 12, a pad of 7.5 m). The site’s ships are their true size (the owner,
// 2026-12-14: “Scale the ship correctly in the hangars”), and a light freighter is 35 m long: so the bay is built
// longer, wider and taller from the same panels, ribs and lamps, nothing in it scaled. Its east wall, where the
// promenade leaves, and its door’s wall stand where the reference’s stood; it grows west and back.
//   x0 … x1, z0 … z1, h: the room; cx: its middle line; door: half its width and its height;
//   board: the name board’s middle, on the back wall; pads: where ships stand, the largest first (r: the pad’s radius; a pad takes a hull whose length its paint holds)
export const HANGAR = Object.freeze({
  x0: -50,
  x1: 22,
  z0: -30,
  z1: 74,
  h: 24,
  cx: -14,
  door: Object.freeze({ half: 25, h: 16 }),
  board: Object.freeze([-14, 8.6, 73.9]), // (the name board on the back wall, its middle)
  pads: Object.freeze([Object.freeze({ id: '01', x: -14, z: 8, r: 21 }), Object.freeze({ id: '02', x: 1, z: 52, r: 9 }), Object.freeze({ id: '03', x: -29, z: 52, r: 9 })]),
});

export const TURN = Math.PI;
// (turned half round and moved so the hangar’s middle line is the dock’s, its back wall at z 0 and its door the mouth)
export const AT = Object.freeze([HANGAR.cx, 0, HANGAR.z1]);

export const toDock = ([x, y, z]) => [-x + AT[0], y + AT[1], -z + AT[2]];
export const fromDock = toDock; // (a half turn and a move: its own inverse)
export const yawToDock = (yaw) => yaw + TURN;

// the reference’s boxes, its own frame: [x0, x1, z0, z1, height]
const OWN = Object.freeze({
  bay: [HANGAR.x0, HANGAR.x1, HANGAR.z0, HANGAR.z1, HANGAR.h],
  prom: [22, 74, 8, 16, 5], // (its own from x 23: the metre of wall at the hangar’s end is the doorway’s)
  bayA: [28, 44, -6, 8, 6.5], // (its own to z 7.4: the wall to the promenade is 0.6 thick)
  bayB: [50, 66, -6, 8, 6.5],
  bayC: [28, 44, 16, 30, 6.5], // (its own from z 16.6)
  bayD: [50, 66, 16, 30, 6.5],
  deck: [74, 100, -2, 26, 8],
});
const NAMES = Object.freeze({
  bay: 'Hangar bay 01',
  prom: 'Promenade',
  bayA: 'Bay A · Game Boy emulator',
  bayB: 'Bay B · Open source',
  bayC: 'Bay C · GPU checkpoint-restart',
  bayD: 'Bay D · Devspace',
  deck: 'Observation deck',
});
const KIND = Object.freeze({ bay: 'bay', prom: 'promenade', bayA: 'projectbay', bayB: 'projectbay', bayC: 'projectbay', bayD: 'projectbay', deck: 'observation' });
export const KINDS = Object.freeze(['promenade', 'projectbay', 'observation']);

// a box of the station’s own, in the dock’s frame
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

// the doorways, the reference’s own frame: where its walk crosses a wall ([x, z] its middle, the wall’s axis, its width)
const WAYS = Object.freeze([
  ['bay-prom', 'bay', 'prom', 22, 12, 'z', 5.8, 4.4],
  ['prom-bayA', 'prom', 'bayA', 36, 8, 'x', 8.6, 4.1],
  ['prom-bayB', 'prom', 'bayB', 58, 8, 'x', 8.6, 4.1],
  ['prom-bayC', 'prom', 'bayC', 36, 16, 'x', 8.6, 4.1],
  ['prom-bayD', 'prom', 'bayD', 58, 16, 'x', 8.6, 4.1],
  ['prom-deck', 'prom', 'deck', 74, 12, 'z', 5.8, 4.3],
]);
export const DOORS = Object.freeze(
  WAYS.map(([id, a, b, x, z, axis, w, h]) => {
    const [dx, , dz] = toDock([x, 0, z]);
    return Object.freeze({ id, a, b, x: dx, z: dz, axis, w, h, kind: 'arch' });
  }),
);

// (a ship on pad 01, its nose as the reference’s ship stood: where a station with no berth would stand one)
const PAD_AT = toDock([HANGAR.pads[0].x, 0, HANGAR.pads[0].z]);
export const PAD = Object.freeze({ room: 'bay', x: PAD_AT[0], z: PAD_AT[2], yaw: yawToDock(2.5) });
// Where a ship comes in, and how (places/hangarRun.js’s berth), the dock’s frame, metres and metres a second:
// through the door at half its height, on the line of the pad its length takes (the smallest that holds it: pad 01
// the largest the bay admits, 02 and 03 a fighter’s); a gentle landing stops on the pad, a fast one skids on past
// it, a crash slides on toward the back wall, each by the hull’s own length (hangarRun.js’s landsOf). A hull no
// pad holds does not come in.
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
  // own: [x0, x1, z0, z1] a strip of wall, the reference’s frame; gaps: [[a, b]] along its long side, left open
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
  ...strip('prom', [22, 23, 8, 16], [[9.1, 14.9]]),
  ...strip('bayA', [28, 44, 7.4, 8], [[31.7, 40.3]]),
  ...strip('bayB', [50, 66, 7.4, 8], [[53.7, 62.3]]),
  ...strip('bayC', [28, 44, 16, 16.6], [[31.7, 40.3]]),
  ...strip('bayD', [50, 66, 16, 16.6], [[53.7, 62.3]]),
]);

const roomOf = (x, z) => ROOMS.find((r) => x >= r.x0 && x <= r.x0 + r.w && z >= r.z0 && z <= r.z0 + r.d)?.id ?? 'bay';
export function solidsOf(blocks) {
  // (a block stands on its own floor, y: it stops a walker there, his runner’s walkable())
  return blocks.map(([x, y = 0, z, r]) => {
    const [dx, , dz] = toDock([x, 0, z]);
    return { room: roomOf(dx, dz), circle: { x: dx, z: dz, r, y0: y, y1: y + 8 } };
  });
}

// The hull round the rooms as the map meets it (places/homeBays.js’s bayMeets), the dock’s frame, metres: a box a
// room, out by its walls’ thickness and over by its roof’s (exterior.js’s 1.8 and 1.35), its floor’s underside at
// −1.6; and what is open in it, the hangar’s own room and the slot through its door’s wall
const WALL = 1.8;
const bayRoom = ROOMS.find((r) => r.id === 'bay');
export const HULL = Object.freeze({
  solid: Object.freeze(ROOMS.map((r) => Object.freeze({ x0: r.x0 - WALL, x1: r.x0 + r.w + WALL, y0: -1.6, y1: r.h + 1.35, z0: r.z0 - WALL, z1: r.z0 + r.d + WALL }))),
  open: Object.freeze([
    Object.freeze({ x0: bayRoom.x0, x1: bayRoom.x0 + bayRoom.w, y0: 0, y1: bayRoom.h, z0: bayRoom.z0, z1: bayRoom.z0 + bayRoom.d }),
    Object.freeze({ x0: BERTH.door.x - HANGAR.door.half, x1: BERTH.door.x + HANGAR.door.half, y0: 0, y1: HANGAR.door.h, z0: bayRoom.z0 + bayRoom.d - 0.1, z1: bayRoom.z0 + bayRoom.d + WALL + 0.1 }),
  ]),
});

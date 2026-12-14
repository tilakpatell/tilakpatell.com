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
//   PAD: { room, x, z, yaw } where the ship stands (the reference’s pad 01)
//   POCKETS: [{ room, box }] the walls’ own thickness inside those boxes, as solids to the walker
//   solidsOf(blocks) → [{ room, circle }] the reference’s own blocks ([x, y, z, r], its frame) as the walker’s

export const TURN = Math.PI;
export const AT = Object.freeze([0, 0, 30]);

export const toDock = ([x, y, z]) => [-x + AT[0], y + AT[1], -z + AT[2]];
export const fromDock = toDock; // (a half turn and a move: its own inverse)
export const yawToDock = (yaw) => yaw + TURN;

// the reference’s boxes, its own frame: [x0, x1, z0, z1, height]
const OWN = Object.freeze({
  bay: [-22, 22, -30, 30, 16],
  prom: [22, 74, 8, 16, 5], // (its own from x 23: the metre of wall at the hangar’s end is the doorway’s)
  bayA: [28, 44, -6, 8, 6.5], // (its own to z 7.4: the wall to the promenade is 0.6 thick)
  bayB: [50, 66, -6, 8, 6.5],
  bayC: [28, 44, 16, 30, 6.5], // (its own from z 16.6)
  bayD: [50, 66, 16, 30, 6.5],
  deck: [74, 100, -2, 26, 8],
});
const NAMES = Object.freeze({ bay: 'Hangar bay 01', prom: 'Promenade', bayA: 'Bay A · Game Boy emulator', bayB: 'Bay B · Open source', bayC: 'Bay C · GPU checkpoint-restart', bayD: 'Bay D · Devspace', deck: 'Observation deck' });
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

// (the ship on the reference’s pad 01, its nose as the reference’s ship stands)
const PAD_AT = toDock([-2, 0, -3]); // (pad 01’s middle)
export const PAD = Object.freeze({ room: 'bay', x: PAD_AT[0], z: PAD_AT[2], yaw: yawToDock(2.5) });
// Where a ship comes in, and how (places/hangarRun.js's berth): through the hangar's door on pad 01's line, the
// middle of the door's twelve metres; a gentle landing stops on the pad, a fast one skids on past it, a crash
// slides most of the way to the back wall. Metres, and metres a second.
export const BERTH = Object.freeze({
  door: Object.freeze([PAD_AT[0], 6, 61]),
  yaw: 0,
  reach: 30,
  room: 48,
  pad: Object.freeze({ x: PAD_AT[0], z: PAD_AT[2] }),
  speeds: Object.freeze({ slow: 25, fast: 60, hot: 110 }),
  lands: Object.freeze({ slow: Object.freeze({ stop: 61 - PAD_AT[2] }), fast: Object.freeze({ stop: 37, bounce: 0.5, drift: 2 }), hot: Object.freeze({ stop: 45, bounce: 1.6, drift: 4 }) }),
  launch: Object.freeze({ slow: Object.freeze({ accel: 12, speed: 45, rise: 1.6 }), fast: Object.freeze({ accel: 60, speed: 150, rise: 0.7 }), burst: Object.freeze({ accel: 60, speed: 150, rise: 0.7 }) }),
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
  return blocks.map(([x, , z, r]) => {
    const [dx, , dz] = toDock([x, 0, z]);
    return { room: roomOf(dx, dz), circle: { x: dx, z: dz, r, y0: 0, y1: 8 } };
  });
}

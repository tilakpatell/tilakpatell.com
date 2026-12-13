// Experience’s inside: the hall of roles, a museum. A nave straight from the
// lobby to the screen, an aisle of alcoves either side of it behind a
// colonnade, an alcove a role (src/data/roles), left and right in turn, the
// oldest by the lobby: each a diorama of that work on a dais (drawn by
// home/experienceScene.js), its plaque on the wall you walk towards and its
// badge in a case at its mouth. The timeline runs down the nave’s floor to
// the crossing under the screen’s door, and turns east into the rotunda,
// where it winds up round the column in the middle; west of the crossing is
// the instrument room, a wall of each role’s tools. Its words are
// homeWords.js’s, by slot. Pure: the shape is home/index.js’s, the tools are
// homePlan.js’s. Its light is still the light’s lane’s first showing (F3,
// places/homeLights.js says the rows’ shape, places/homeLamps.test.js holds
// them): the nave dark, a warm spot on each role’s case, the timeline’s glow
// along the floor; part two makes it the museum’s own.
//
//   MUSEUM: the nave’s measures, metres (the colonnade’s line out from the spine, an alcove’s length
//     along the nave, the crossing’s depth, a partition’s thickness and height, the dais)
//   museumOf(boxes) → what stands where, from the plan’s boxes ({ hall, rotunda, instruments }:
//     { x0, x1, z0, z1, h }), for this file’s things and the scene’s drawing:
//     { alcoves: [{ i, slot, sx, row, zc, x, z, r }], partitions: [{ x0, x1, z, sx }],
//       columns: [{ x, z }], crossing: { z0, z1, z }, rotunda: { x, z, ring, columns: [{ x, z }] },
//       instruments: { x, z, plinths: [{ x, z, piece }] } }
//     an alcove’s x, z, r its dais; sx −1 west, +1 east; zc its middle along the nave

export const ROLES = 6;
export const MUSEUM = Object.freeze({
  aisle: 6, // the colonnade’s line, out from the spine
  bay: 8, // an alcove along the nave
  cross: 8, // the crossing, across the hall’s north end
  wall: 0.5, // a partition’s thickness
  top: 7, // a partition’s and the colonnade’s height
  column: 0.55, // a column’s radius
  dais: Object.freeze({ out: 11, r: 2.4, h: 0.32 }),
  ring: 8.4, // the rotunda’s colonnade, its radius
  plinth: 1.5, // the rotunda’s middle, its radius
});

export function museumOf({ hall, rotunda = null, instruments = null }) {
  const M = MUSEUM;
  const alcoves = [];
  for (let i = 0; i < ROLES; i++) {
    const sx = i % 2 ? 1 : -1;
    const row = Math.floor(i / 2);
    const zc = hall.z1 - M.bay / 2 - row * M.bay;
    alcoves.push({ i, slot: `role${i}`, sx, row, zc, x: sx * M.dais.out, z: zc, r: M.dais.r });
  }
  const partitions = [];
  const columns = [];
  for (const sx of [-1, 1]) {
    for (let k = 0; k <= ROLES / 2; k++) {
      // (the first stands just inside the south wall: a column, no partition)
      const z = k ? hall.z1 - k * M.bay : hall.z1 - 0.9;
      columns.push({ x: sx * M.aisle, z });
      if (k) partitions.push({ x0: sx > 0 ? M.aisle + 0.4 : hall.x0, x1: sx > 0 ? hall.x1 : -M.aisle - 0.4, z, sx });
    }
  }
  const crossing = { z0: hall.z0, z1: hall.z0 + M.cross, z: hall.z0 + M.cross / 2 };
  const round = rotunda && {
    x: (rotunda.x0 + rotunda.x1) / 2,
    z: (rotunda.z0 + rotunda.z1) / 2,
    ring: M.ring,
    // (twelve round it, none in the doorway’s line: the first half a step round from west)
    columns: Array.from({ length: 12 }, (_, k) => {
      const a = ((k + 0.5) / 12) * Math.PI * 2;
      return { x: (rotunda.x0 + rotunda.x1) / 2 + Math.cos(a) * M.ring, z: (rotunda.z0 + rotunda.z1) / 2 + Math.sin(a) * M.ring };
    }),
  };
  const tools = instruments && {
    x: (instruments.x0 + instruments.x1) / 2,
    z: (instruments.z0 + instruments.z1) / 2,
    // (three on plinths along the west wall)
    plinths: ['instrument', 'toolchest', 'microscope'].map((piece, k) => ({ piece, x: instruments.x0 + 2.2, z: instruments.z0 + 2.6 + k * 3.4 })),
  };
  return { alcoves, partitions, columns, crossing, rotunda: round, instruments: tools };
}

export default Object.freeze({
  id: 'experience',
  hall: Object.freeze({ kind: 'gallery', w: 32, d: 32, h: 10 }),
  kinds: Object.freeze(['rotunda', 'study']),
  wings({ room, door, at }) {
    // the rotunda east of the crossing, the instrument room west of it, each through the crossing’s end wall
    const z = at.hall.z0 + MUSEUM.cross / 2;
    room('rotunda', 'rotunda', 'The rotunda', at.hall.x1, z - 10, 20, 20, 14);
    door('hall-rotunda', 'hall', 'rotunda', at.hall.x1, z, { axis: 'z', w: 4 });
    room('instruments', 'study', 'The instrument room', at.hall.x0 - 14, z - 6, 14, 12, 6);
    door('hall-instruments', 'hall', 'instruments', at.hall.x0, z, { axis: 'z', w: 4 });
  },
  things({ H, B, panel, prop, panels, solids, YAW }) {
    const M = MUSEUM;
    const plan = museumOf({ hall: H, rotunda: B.rotunda, instruments: B.instruments });
    const solid = (room, x0, x1, z0, z1, y1) => solids.push({ room, box: { x0, x1, z0, z1, y0: 0, y1 } });
    const post = (room, x, z, r, y1) => solids.push({ room, circle: { x, z, r, y0: 0, y1 } });

    // ── the nave: an alcove a role ──
    for (const a of plan.alcoves) {
      const side = a.sx < 0 ? 'w' : 'e';
      // its badge in a case at its mouth, by the column nearer the lobby, facing the nave: E there reads the role
      const c = prop('case', 'hall', [a.sx * (M.aisle + 0.95), a.zc + 2.5], YAW[side], 1.7, [1.3, 1.1], { free: true, slot: a.slot, h: 1.8 });
      panels.push({ id: `hall-${a.slot}-badge`, style: 'badge', room: 'hall', x: c.x, y: 1.45, z: c.z, yaw: c.yaw, w: 0.7, h: 0.7, slot: a.slot });
      // its plaque on the partition beyond it, facing you as you come up the nave
      panels.push({ id: `hall-${a.slot}`, style: 'plaque', room: 'hall', x: a.sx * 11, y: 4.5, z: a.zc - M.bay / 2 + M.wall / 2 + 0.03, yaw: 0, w: 4.8, h: 2.5, slot: a.slot });
      // (its dais, and the diorama on it)
      post('hall', a.x, a.z, a.r, 2.4);
    }
    for (const p of plan.partitions) solid('hall', p.x0, p.x1, p.z - M.wall / 2, p.z + M.wall / 2, M.top);
    for (const c of plan.columns) post('hall', c.x, c.z, M.column + 0.1, M.top);
    // the timeline down the floor, oldest by the lobby
    panels.push({ id: 'hall-timeline', style: 'floor', room: 'hall', x: 0, y: 0.02, z: (H.z0 + H.z1) / 2, yaw: 0, w: 1.4, h: H.z1 - H.z0 - 3, slot: 'timeline' });
    // the crossing: a seat either side of the screen’s door
    for (const sx of [-1, 1]) prop('sofa', 'hall', [sx * 10.5, H.z0 + 2.1], 0, 3.2, [3.2, 1.6], { free: true, h: 1 });

    // ── the rotunda: the timeline wound up round its middle, each role’s mark on its walls ──
    const R = plan.rotunda;
    if (R) {
      post('rotunda', R.x, R.z, M.plinth + 0.2, 6);
      for (const c of R.columns) post('rotunda', c.x, c.z, M.column + 0.1, 9);
      prop('lectern', 'rotunda', [R.x - 4.4, R.z + 2.6], YAW.e, 1.3, [0.75, 0.65], { free: true, slot: 'rotunda', h: 1.3 });
      const walls = [
        ['n', R.x - 5.2],
        ['n', R.x + 5.2],
        ['e', R.z - 5.2],
        ['e', R.z + 5.2],
        ['s', R.x + 5.2],
        ['s', R.x - 5.2],
      ];
      walls.forEach(([side, t], i) => panel(`mark${i}`, 'rotunda', side, t, { y: 3.4, w: 4.2, h: 2.6, read: false }));
    }

    // ── the instrument room: a wall of each role’s tools, three instruments on plinths ──
    const T = plan.instruments;
    if (T) {
      const I = B.instruments;
      for (let i = 0; i < ROLES; i++) panel(`tools${i}`, 'instruments', i < 3 ? 's' : 'n', I.x0 + 4.6 + (i % 3) * 3.6, { y: 2.5, w: 3.2, h: 2.4 });
      for (const p of T.plinths) post('instruments', p.x, p.z, 0.7, 2);
      post('instruments', T.x + 1.2, T.z, 1.5, 4);
    }
  },
  // ── its light (lane F3): the last properties here, the hall of roles’ own lane’s to make its own ──
  lights({ H, things, glow }) {
    const rows = [];
    // a warm spot on each case, from a track under the roof a third of the way in from its wall
    for (const c of things.props.filter((p) => p.piece === 'case' && p.room === 'hall')) {
      const out = Math.sign(c.x) || 1;
      rows.push({ kind: 'spot', room: 'hall', at: [c.x - out * 2.6, H.h - 0.55, c.z], to: [c.x, 1.25, c.z], colour: '#ffd2a0', strength: 260, reach: 13, angle: 0.34, soft: 0.7, cone: 0.9 });
    }
    // the timeline’s glow, a strip either side of it down the floor
    const line = things.panels.find((p) => p.id === 'hall-timeline');
    if (line) for (const side of [-1, 1]) rows.push({ kind: 'strip', room: 'hall', from: [line.x + side * (line.w / 2 + 0.14), line.z - line.h / 2], to: [line.x + side * (line.w / 2 + 0.14), line.z + line.h / 2], colour: glow, strength: 3.5, reach: 6, spill: 1.1 });
    return rows;
  },
  grade: Object.freeze({
    rooms: Object.freeze({ hall: Object.freeze({ key: 0.22, fill: 0.14, ambient: 0.07, ambientColour: '#b9a48c', haze: 0.7, hazeColour: '#ffe0b8', strips: 0.02, reflections: 0.16 }) }),
    reflect: Object.freeze({ walls: '#0b0907', deck: '#080706', strips: '#ffd9a8' }),
  }),
});

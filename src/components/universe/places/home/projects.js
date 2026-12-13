// Projects’ inside: the workshop, a working foundry. The floor (the hall,
// 48 by 20 m under a 12 m roof): a bench a project along its walls, each
// with a model of its own on it; a conveyor of prototypes along the north
// wall with three robot arms at it; a build cell where two more weld a rover
// on a turntable; a gantry crane overhead carrying crates from the
// conveyor’s end to the stack; a machining centre and a press; a catwalk
// above. Three wings off it: the
// test range (west), the arcade round the Game Boy emulator’s cabinet
// (east) and the fabricator (north-east, beside the screen room). The way
// from the lobby to the screen stays straight down the middle, clear.
// Its words are homeWords.js’s, by slot. Pure: the contract is home/index.js’s,
// the tools are homePlan.js’s. What moves (the crane, the arms, the belt,
// the targets, the printer) is drawn by projectsScene.js from SET below, so
// the walker’s solids and the drawing never disagree.
//
//   SET: where the set pieces stand, metres, the station’s own frame (x east, z south, the hall’s
//     north wall at z = −28): { conveyor, arms, cell, crane, stack, mill, press, pallet, catwalk, range,
//     fab, arcade }

const M = 'projects/'; // this station’s own models (scripts/home-projects-cc0.mjs), under the home pieces’ folder
const HALL = Object.freeze({ w: 48, d: 20, h: 12 });
const Z0 = -8 - HALL.d; // the hall’s north wall (the lobby is 8 m deep: homePlan.js)

export const SET = Object.freeze({
  // the belt runs east, from the hood by the west wall to the chute by the screen’s door
  conveyor: Object.freeze({ x0: -20, x1: -4.4, z: Z0 + 3.6, w: 1.3, y: 0.95 }),
  // an arm: its foot, the reach of its two long links, where its tool works (yaw: the way it faces at rest)
  arms: Object.freeze([
    { x: -17, z: Z0 + 5.9, yaw: 0, job: 'belt' },
    { x: -12, z: Z0 + 5.9, yaw: 0, job: 'belt' },
    { x: -7, z: Z0 + 5.9, yaw: 0, job: 'belt' },
    { x: 6.9, z: Z0 + 5.5, yaw: -Math.PI / 2, job: 'weld' },
    { x: 13.1, z: Z0 + 5.5, yaw: Math.PI / 2, job: 'weld' },
  ]),
  cell: Object.freeze({ x: 10, z: Z0 + 5.5, r: 2.1 }), // the turntable
  // the gantry: its rails along the long walls, its bridge across, the trolley’s run along it
  crane: Object.freeze({ y: 9.4, x0: -21, x1: 21, z0: Z0 + 1.1, z1: -8 - 1.1, pick: [-3.7, Z0 + 3.6], drop: [5.6, -14.6] }),
  stack: Object.freeze({ x: 5.6, z: -14.6, w: 3, d: 3 }),
  mill: Object.freeze({ x: -14, z: -16.6, w: 3.6, d: 2.2, h: 2.5 }), // the machining centre, its window to the south
  press: Object.freeze({ x: 15.6, z: -14.6, w: 2.4, d: 1.8, h: 3.6 }), // the press, its ram going
  pallet: Object.freeze({ x: -9.4, z: -16.4, w: 2.2, d: 2.2 }),
  catwalk: Object.freeze({ y: 6, x0: -23, x1: 23, z0: Z0 + 0.95, z1: Z0 + 2.35, ladder: 3.3 }),
  // the range: three lanes running north from the firing line to the targets’ rail
  range: Object.freeze({ lanes: [-36, -32, -28], line: -14.5, rail: Z0 + 1.6 }),
  fab: Object.freeze({ x: 14, z: Z0 - 6.4, w: 4.4, d: 4.4, h: 5.2 }), // the printer’s frame
  arcade: Object.freeze({
    cabinets: [
      [27, Z0 + 1.4, 0],
      [30, Z0 + 1.4, 0],
      [33, Z0 + 1.4, 0],
      [36, Z0 + 1.4, 0],
      [27.5, -9.4, Math.PI],
      [36.5, -9.4, Math.PI],
      [38.5, Z0 + 3.2, -Math.PI / 2],
      [38.5, Z0 + 5.6, -Math.PI / 2],
      [38.5, -13.6, -Math.PI / 2],
      [38.5, -11.2, -Math.PI / 2],
    ],
  }),
});

// the benches, a project each: [slot, wall, along it, the model on it, its turn on the desk]
const BENCHES = [
  ['project0', 's', -8, 'books', 0],
  ['project1', 's', 8, 'laptop', 0],
  ['project2', 's', -14, 'instrument', 0],
  ['other0', 's', 14, 'drawers', 0],
  ['other1', 's', 20, 'multimeter', 0],
  ['other2', 'w', Z0 + 11, 'register', 0],
  ['other3', 'e', Z0 + 15, 'stapler', 0],
  ['other4', 'n', 6, 'board', 0],
];
const DESK = Object.freeze({ w: 2.4, d: 1.14, h: 0.95 });

export default Object.freeze({
  id: 'projects',
  hall: Object.freeze({ kind: 'shopfloor', ...HALL }),
  kinds: Object.freeze(['shopfloor', 'range', 'arcade', 'fabricator']),
  wings({ room, door, at }) {
    const h = at.hall;
    room('range', 'range', 'The test range', h.x0 - 16, h.z0, 16, 20, 7);
    door('hall-range', 'hall', 'range', h.x0, h.z1 - 3, { axis: 'z', w: 4 });
    room('arcade', 'arcade', 'The arcade', h.x1, h.z0, 16, 20, 6);
    door('hall-arcade', 'hall', 'arcade', h.x1, h.z0 + 10, { axis: 'z', w: 4 });
    room('fab', 'fabricator', 'The fabricator', 8, h.z0 - 12, 16, 12, 8);
    door('hall-fab', 'hall', 'fab', 18, h.z0, { w: 4 });
  },
  things({ H, B, panel, prop, panels, props, solids }) {
    const box = (rid, x0, x1, z0, z1, h) => solids.push({ room: rid, box: { x0, x1, z0, z1, y0: 0, y1: h } });
    const post = (rid, x, z, r, h) => solids.push({ room: rid, circle: { x, z, r, y0: 0, y1: h } });
    // a thing set on something else (a model on its desk): drawn, the walker’s box its stand’s
    const on = (piece, rid, x, y, z, yaw, size) => props.push({ piece: M + piece, room: rid, x, y, z, yaw, size });

    // ── the floor: a bench a project ──
    for (const [slot, side, t, model, turn] of BENCHES) {
      const d = prop(`${M}desk`, 'hall', [side, t], 0, DESK.w, [DESK.w, DESK.d], { slot, h: 1.9 });
      on(model, 'hall', d.x, DESK.h, d.z, d.yaw + turn, 1);
      const wide = side === 'n' || side === 's';
      panel(slot, 'hall', side, t, { y: 3.9, w: wide ? 4.2 : 3.6, h: 2.3, read: false });
    }
    // the old workbench, what else is on the go listed over it
    prop('bench', 'hall', ['w', H.z0 + 6], 0, 2.6, [2.6, 1.2], { slot: 'bench', h: 2.6 });
    panel('bench', 'hall', 'w', H.z0 + 6, { y: 4.4, w: 3.6, h: 2.2, read: false });
    // the shop’s own kit, round the build cell and the stack
    prop(`${M}compressor`, 'hall', ['n', 12.6], 0, 1.3, [0.9, 1.9], { h: 1.3 });
    prop(`${M}weldcart`, 'hall', [14.9, H.z0 + 2.3], -2.2, 1.3, [0.8, 0.8], { free: true, h: 1.3 });
    prop(`${M}toolcart`, 'hall', [-9.6, H.z0 + 7.3], 0.5, 1, [1.3, 0.9], { free: true, h: 1 });
    prop(`${M}toolchest`, 'hall', ['e', H.z0 + 3.2], 0, 1.5, [1.6, 0.95], { h: 1.5 });
    prop(`${M}shelves`, 'hall', ['e', H.z0 + 5.6], 0, 2.2, [1.15, 0.55], { h: 2.2 });
    prop(`${M}generator`, 'hall', [-4.8, H.z0 + 7.6], 0.3, 0.9, [1.3, 0.9], { free: true, h: 0.9 });
    prop(`${M}handtruck`, 'hall', [8.1, -15.9], -0.6, 1.3, [0.6, 0.7], { free: true, h: 1.3 });
    prop(`${M}powerbox`, 'hall', ['w', H.z0 + 2.6], 0, 1.4, [1.3, 1.1], { h: 1.4 });
    // the set pieces’ own ground (projectsScene.js draws them)
    const c = SET.conveyor;
    box('hall', c.x0 - 1.3, c.x1 + 1.2, c.z - c.w / 2 - 0.25, c.z + c.w / 2 + 0.25, 1.4);
    for (const a of SET.arms) post('hall', a.x, a.z, 0.75, 2.4);
    post('hall', SET.cell.x, SET.cell.z, SET.cell.r, 2.6);
    const s = SET.stack;
    box('hall', s.x - s.w / 2, s.x + s.w / 2, s.z - s.d / 2, s.z + s.d / 2, 2);
    for (const m of [SET.mill, SET.press, SET.pallet]) box('hall', m.x - m.w / 2, m.x + m.w / 2, m.z - m.d / 2, m.z + m.d / 2, m.h ?? 1.5);
    post('hall', SET.catwalk.ladder, SET.catwalk.z1 + 0.45, 0.5, 6); // the caged ladder

    // ── the test range: the firing line, the lanes, the targets’ rail (the Game Boy’s test suite) ──
    const R = B.range;
    for (const x of SET.range.lanes) prop(`${M}barrier`, 'range', [x, SET.range.line], 0, 2.4, [2.4, 1], { free: true, h: 1.3 });
    box('range', R.x0 + 1, R.x1 - 1, SET.range.rail - 0.7, SET.range.rail + 0.5, 3.4);
    panel('range', 'range', 's', (R.x0 + R.x1) / 2, { y: 3.1, w: 5.6, h: 2.8 });
    prop(`${M}dartboard`, 'range', ['e', R.z0 + 9.5], 0, 1.4, [1.4, 0.14], { h: 0.1 });
    props.at(-1).y = 1.6;

    // ── the arcade: the emulator’s console in the middle, its words on its plinth’s face, the cabinets round the walls ──
    const A = B.arcade;
    const ax = (A.x0 + A.x1) / 2;
    const az = (A.z0 + A.z1) / 2;
    const g = prop('handheld', 'arcade', [ax, az], -Math.PI / 2, 2.6, [2.2, 2.2], { free: true, h: 2.6, slot: 'console' });
    panels.push({ id: 'arcade-console-plaque', style: 'plaque', room: 'arcade', x: g.x - 1.25, y: 0.75, z: g.z, yaw: -Math.PI / 2, w: 2.6, h: 1.1, slot: 'console' });
    for (const [x, z] of SET.arcade.cabinets) box('arcade', x - 0.55, x + 0.55, z - 0.55, z + 0.55, 2.1);
    panel('world', 'arcade', 's', ax, { y: 2.9, w: 4.6, h: 2.4 });
    // a corner to play in: the set on its desk, a sofa before it
    const t = prop(`${M}desk`, 'arcade', ['e', az], 0, DESK.w, [DESK.w, DESK.d], { h: 1.9 });
    on('television', 'arcade', t.x + 0.1, DESK.h, t.z, t.yaw, 1.1);
    prop('sofa', 'arcade', [A.x1 - 4.4, az], Math.PI / 2, 3.2, [3.2, 1.6], { free: true, h: 1 });

    // ── the fabricator: the printer in the middle, what it prints from along the walls ──
    const F = B.fab;
    const f = SET.fab;
    box('fab', f.x - f.w / 2, f.x + f.w / 2, f.z - f.d / 2, f.z + f.d / 2, f.h);
    box('fab', F.x0 + 1.6, F.x0 + 3.9, F.z1 - 2.8, F.z1 - 1.4, 1.5); // its crates
    panel('fab', 'fab', 'n', 19.6, { y: 3.2, w: 5.2, h: 2.8 });
    prop(`${M}microscope`, 'fab', ['e', F.z0 + 4.2], 0, 1.2, [1.3, 0.6], { h: 1.2 });
    prop(`${M}container`, 'fab', ['e', F.z0 + 7.6], 0, 1.2, [1.85, 1.35], { h: 1.2 });
    prop(`${M}shelves`, 'fab', ['w', F.z0 + 9.6], 0, 2.2, [1.15, 0.55], { h: 2.2 });
    prop(`${M}drillpress`, 'fab', ['w', F.z0 + 5.2], 0, 1.9, [0.75, 1.25], { h: 1.9 });
  },
});

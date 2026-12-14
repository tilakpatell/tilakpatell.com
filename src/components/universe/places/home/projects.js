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

import { DEMOS, MEND } from './projectsDo';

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
  // the things to do (projectsDo.js): a demo console beside each featured project’s bench (its x on the south
  // wall), the belt’s panel by the chute, the printer’s front and the cabinet that plays (the arcade’s first)
  demos: Object.freeze([-6.1, 6.1, -12.1]),
  // the mend’s three steps along the belt (projectsDo.js’s MEND): where you stand, and what you face
  mend: Object.freeze({
    'mend-clear': Object.freeze({ x: -4.9, z: Z0 + 5.8, px: -3.9, pz: Z0 + 3.9 }),
    'mend-reset': Object.freeze({ x: -20.65, z: Z0 + 5.8, px: -20.65, pz: Z0 + 3.6 }),
    'mend-start': Object.freeze({ x: -2.9, z: Z0 + 6.1, px: -2.75, pz: Z0 + 4.6 }),
  }),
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
  // (each the station’s own, made with Meshy for its project: scripts/meshy-home-projects.mjs)
  ['project0', 's', -8, 'translator', 0],
  ['project1', 's', 8, 'devspace', 0],
  ['project2', 's', -14, 'copilot', 0],
  ['other0', 's', 14, 'fusefs', 0],
  ['other1', 's', 20, 'shell', 0],
  ['other2', 'w', Z0 + 11, 'finance', 0],
  ['other3', 'e', Z0 + 15, 'summarizer', 0],
  ['other4', 'n', 6, 'gpu', 0],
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
    post('hall', SET.mend['mend-start'].px, SET.mend['mend-start'].pz, 0.4, 1.45); // the belt’s panel on its post (projectsUse.js draws it)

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
  // ── its light (homeLights.js): cold from the roof on every bench and machine, cyan in the machines, the
  // welders’ orange at the build cell; the arcade dark under its console’s green, the range lit down its lanes ──
  lights({ B, H, things }) {
    const rows = [];
    const COLD = '#dbe8ff';
    const CYAN = '#5fe6ff';
    const top = (b) => b.h - 0.55;
    const spot = (room, x, z, to, more = {}) => rows.push({ kind: 'spot', room, at: [x, top(B[room]), z], to, colour: COLD, strength: 900, reach: 17, angle: 0.3, soft: 0.7, cone: 0.7, ...more });
    // a spot on each project’s bench, from over the floor before it
    for (const d of things.props.filter((p) => p.piece === `${M}desk` && p.room === 'hall')) {
      const cx = (H.x0 + H.x1) / 2;
      const cz = (H.z0 + H.z1) / 2;
      const [ox, oz] = [Math.abs(d.x - cx) > 21 ? Math.sign(cx - d.x) : 0, Math.abs(d.x - cx) > 21 ? 0 : Math.sign(cz - d.z)];
      spot('hall', d.x + ox * 2.4, d.z + oz * 2.4, [d.x, 1.3, d.z]);
    }
    // the build cell, the stack, the mill and the press, each under its own
    spot('hall', SET.cell.x, SET.cell.z + 1.5, [SET.cell.x, 1.2, SET.cell.z], { strength: 1300, angle: 0.36 });
    spot('hall', SET.stack.x, SET.stack.z, [SET.stack.x, 1.4, SET.stack.z], { angle: 0.26 });
    spot('hall', SET.mill.x, SET.mill.z + 2.2, [SET.mill.x, 1.4, SET.mill.z + 0.8]);
    spot('hall', SET.press.x, SET.press.z + 2, [SET.press.x, 1.2, SET.press.z]);
    // the crane’s lamp, going where the trolley goes (projectsScene.js’s `lit()` says where its lens is: the
    // scene draws its lens, its cone and its pool, so the row draws none)
    const cr = SET.crane;
    const lens = [cr.drop[0] + 0.55, cr.y - 0.7, cr.drop[1] + 0.5];
    rows.push({ kind: 'spot', room: 'hall', at: lens, to: [lens[0], 0, lens[2]], colour: COLD, strength: 1100, reach: 13, angle: 0.24, soft: 0.5, fitting: false, cone: 0, pool: 0, path: (_t, said) => (said.crane ? { at: said.crane } : {}) });
    // the welders’ orange, at each arc’s tip while it is struck, flickering (the scene’s `arcs`: where and how
    // strong; its bead and its wash on the floor are the scene’s), and cyan where a machine is lit from inside
    SET.arms
      .filter((x) => x.job === 'weld')
      .forEach((a, j) => rows.push({ kind: 'point', room: 'hall', at: [(a.x + SET.cell.x) / 2, 1.9, a.z], colour: '#ff9a3c', strength: 30, reach: 7, glow: 0, pool: 0, pulse: { period: 0.45, depth: 0.5, shape: 'flicker', phase: j * 0.37 }, path: (_t, said) => said.arcs?.[j] ?? {} }));
    rows.push({ kind: 'point', room: 'hall', at: [SET.mill.x - 0.5, 1.6, SET.mill.z + SET.mill.d / 2 + 0.5], colour: CYAN, strength: 9, reach: 5, glow: 0.04, pool: 0.6 });
    rows.push({ kind: 'point', room: 'hall', at: [SET.conveyor.x0 + 0.6, 1.7, SET.conveyor.z], colour: CYAN, strength: 9, reach: 5, glow: 0.04, pool: 0 });
    // a line of light along the belt’s foot
    rows.push({ kind: 'strip', room: 'hall', from: [SET.conveyor.x0, SET.conveyor.z + 1.05], to: [SET.conveyor.x1, SET.conveyor.z + 1.05], colour: CYAN, strength: 3, reach: 5, spill: 0.9 });
    // the range: a spot down each lane on its target, the firing line lit along the floor
    const R = B.range;
    for (const x of SET.range.lanes) rows.push({ kind: 'spot', room: 'range', at: [x, top(R), SET.range.rail + 4.5], to: [x, 1.95, SET.range.rail + 0.3], colour: COLD, strength: 420, reach: 11, angle: 0.3, soft: 0.6, cone: 0.9 });
    rows.push({ kind: 'strip', room: 'range', from: [R.x0 + 1.5, SET.range.line + 0.9], to: [R.x1 - 1.5, SET.range.line + 0.9], colour: CYAN, strength: 3, reach: 5, spill: 1 });
    // the arcade: the console under its own green, a warm lamp over the sofa, the rest left to the neon
    const A = B.arcade;
    const [ax, az] = [(A.x0 + A.x1) / 2, (A.z0 + A.z1) / 2];
    rows.push({ kind: 'spot', room: 'arcade', at: [ax - 2.2, top(A), az], to: [ax, 1.5, az], colour: '#b8ffc4', strength: 300, reach: 9, angle: 0.4, soft: 0.8, cone: 1 });
    rows.push({ kind: 'point', room: 'arcade', at: [A.x1 - 4.4, 3.2, az], colour: '#ffc98a', strength: 14, reach: 6, pool: 0.8 });
    rows.push({ kind: 'point', room: 'arcade', at: [ax, 3.6, A.z0 + 3.2], colour: '#ff5fd0', strength: 16, reach: 7, glow: 0.05, pool: 0.5 });
    // the fabricator: the print under a spot through its frame, the bed’s cyan
    const f = SET.fab;
    rows.push({ kind: 'spot', room: 'fab', at: [f.x + 0.9, top(B.fab), f.z + 0.9], to: [f.x, 1.6, f.z], colour: COLD, strength: 420, reach: 10, angle: 0.3, soft: 0.6, cone: 1 });
    rows.push({ kind: 'point', room: 'fab', at: [f.x, 1.5, f.z + f.d / 2 + 0.5], colour: CYAN, strength: 10, reach: 5, glow: 0.04, pool: 0.6 });
    return rows;
  },
  grade: Object.freeze({
    base: Object.freeze({ key: 1.25, keyColour: '#dfe9ff', fill: 0.4, ambient: 0.27, ambientColour: '#8fa3bd', haze: 0.45, hazeColour: '#dbe8ff', strips: 0.6, reflections: 0.6 }),
    rooms: Object.freeze({
      range: Object.freeze({ key: 0.7, fill: 0.28, ambient: 0.2, haze: 0.6, strips: 0.35, reflections: 0.4 }),
      arcade: Object.freeze({ key: 0.34, fill: 0.26, ambient: 0.2, ambientColour: '#8a78c4', haze: 0.7, hazeColour: '#c9ffd2', strips: 0.06, reflections: 0.25 }),
      fab: Object.freeze({ key: 0.8, fill: 0.28, ambient: 0.18, haze: 0.55, strips: 0.5, reflections: 0.5 }),
    }),
    reflect: Object.freeze({ walls: '#10141a', deck: '#0c0f13', strips: '#dbe8ff' }),
  }),
  // ── who works here (places/homeCast.js): Cybertron’s bots, astromechs and engineers of every world; each
  // line true of the place it stands in, from src/data/ through what the walls say ──
  cast: Object.freeze([
    { who: 'ratchet', at: [19.4, Z0 + 7.4], yaw: -Math.PI / 2, core: true, line: ['Two arms weld the rover on the turntable. I check every seam.', 'Each bench along the walls is a project. The console beside a featured one runs its demo.'] },
    { who: 'rae', at: [-18.6, -12.6], yaw: Math.PI / 4, line: ['The range is the Game Boy emulator’s test suite. Through the door to the west.', 'All eleven of Blargg’s cpu_instrs groups pass. I watched.'] },
    { who: 'ugnaught', does: 'work', core: true, line: ['The belt jams at the chute now and then. Its panel is at the east end: clear it, reset the drive, start it.', 'Every prototype on the belt is a handheld. The arcade’s console is the big one.'] },
    { who: 'tikk', does: 'walk', to: ['hall', 'fab', 'hall', 'range'], line: 'The fabricator prints keepsakes. Stand at the printer’s front and ask.' },
    { who: 'gearhead', room: 'arcade', core: true, line: ['The console in the middle is the Game Boy emulator: all 500-odd LR35902 opcodes.', 'The cabinet on the north wall plays its game. Press E there.'] },
    { who: 'finn', room: 'range', line: 'Three lanes, a probe on each. The panel at the back says what the emulator passes.' },
    { who: 'mustafarian', room: 'fab', line: 'Every project’s stack is on that wall: what each one is made of.' },
    { who: 'astromech', room: 'fab' },
    { who: 'brakk', room: 'arcade', does: 'sit', line: 'Best seat in the foundry. The set plays whatever the cabinet does.' },
  ]),
  // ── things to do (places/homeDo.js): each featured project’s demo at its bench, a keepsake printed at the
  // fabricator, the conveyor mended (three steps at its panel), the cabinet played ──
  todo({ H, usable, onWall, wallOut }) {
    DEMOS.forEach((d, i) => {
      const t = SET.demos[i];
      usable(d.spot, 'hall', onWall(H, 's', t, wallOut(H) + 1.7), onWall(H, 's', t, wallOut(H) + 0.35), { verb: 'Run', sign: `${d.title}’s demo`, sheet: d.sheet });
    });
    for (const step of MEND) {
      const m = SET.mend[step.id];
      usable(step.id, 'hall', [m.x, m.z], [m.px, m.pz], { verb: step.verb, sign: step.sign });
    }
    const f = SET.fab;
    usable('print', 'fab', [f.x, f.z + f.d / 2 + 1.2], [f.x, f.z], { verb: 'Print', sign: 'A keepsake', reach: 2.2 });
    const [cx, cz] = SET.arcade.cabinets[0];
    usable('cabinet', 'arcade', [cx, cz + 1.6], [cx, cz], { verb: 'Play', sign: 'The cabinet', sheet: 'cabinet' });
    return [
      { id: 'demos', name: 'Run the projects’ demos', where: 'The foundry floor’s benches', blurb: 'The console beside each featured project', by: 'use', of: DEMOS.map((d) => d.spot), prize: 2 },
      { id: 'mend', name: 'Mend the conveyor', where: 'Along the belt, the chute to the hood', blurb: 'Clear the jam, reset the drive, start it', by: 'use', of: MEND.map((s) => s.id) },
      { id: 'keepsake', name: 'Print a keepsake', where: 'The fabricator', blurb: 'At the printer’s front', by: 'use', of: ['print'] },
      { id: 'cabinet', name: 'Play the cabinet', where: 'The arcade', blurb: 'The Game Boy emulator’s game', by: 'use', of: ['cabinet'] },
    ];
  },
});

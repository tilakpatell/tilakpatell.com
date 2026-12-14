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
// homePlan.js’s. Its light is a museum’s (`lights`, `grade`: the shape is
// places/homeLights.js’s): the nave dark, a warm spot on each role’s case
// and another down on each dais from its drawn lamp, the timeline’s glow
// along the floor; the rotunda lit from its dome’s eye and by the column of
// light, the instrument room by a lamp over its armillary. Who is in it
// (`cast`, places/homeCast.js’s shape): museum-goers from the worlds, a
// school party from Hogwarts at an alcove, the Office’s people, Star Wars’
// species and droids; the docent (experience/docent.js) is the scene’s own,
// the tour’s guide. What there is to do (`todo`, places/homeDo.js’s shape):
// the passport stamped at each alcove’s case (its card read), the docent’s
// tour followed (home/experienceScene.js reports each alcove it shows you,
// experience/tour.js’s shownTo), and three questions at the crossing’s
// lectern (home/experienceSheets.jsx, experience/quiz.js).
//
//   MUSEUM: the nave’s measures, metres (the colonnade’s line out from the spine, an alcove’s length
//     along the nave, the crossing’s depth, a partition’s thickness and height, the dais)
//   museumOf(boxes) → what stands where, from the plan’s boxes ({ hall, rotunda, instruments }:
//     { x0, x1, z0, z1, h }), for this file’s things and the scene’s drawing:
//     { alcoves: [{ i, slot, sx, row, zc, x, z, r }], partitions: [{ x0, x1, z, sx }],
//       columns: [{ x, z }], crossing: { z0, z1, z }, rotunda: { x, z, ring, columns: [{ x, z }] },
//       instruments: { x, z, plinths: [{ x, z, piece }] } }
//     an alcove’s x, z, r its dais; sx −1 west, +1 east; zc its middle along the nave

import { roles } from '../../../../data/roles';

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

// where the three questions are asked: the crossing’s lectern, east of the way to the screen, clear of the
// last partition (its north face 8.25 m from the hall’s north wall) and of the seat by the screen’s door
export const QUESTIONS = (H) => [7.2, H.z0 + 5.6];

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
    // the questions’ lectern, in the crossing east of the way, turned to it (a thing to do: `todo`)
    prop('lectern', 'hall', QUESTIONS(H), YAW.e, 1.3, [0.75, 0.65], { free: true, h: 1.3 });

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
  // ── its light: a museum’s. Still rows (places/homeLights.js); the scene’s own lamps are their fittings ──
  lights({ H, B, things, glow }) {
    const rows = [];
    const M = museumOf({ hall: H, rotunda: B.rotunda, instruments: B.instruments });
    // a warm spot on each case, from a track under the roof a third of the way in from its wall
    for (const c of things.props.filter((p) => p.piece === 'case' && p.room === 'hall')) {
      const out = Math.sign(c.x) || 1;
      rows.push({ kind: 'spot', room: 'hall', at: [c.x - out * 2.6, H.h - 0.55, c.z], to: [c.x, 1.25, c.z], colour: '#ffd2a0', strength: 260, reach: 13, angle: 0.34, soft: 0.7, cone: 0.9 });
    }
    // and one down on each dais, from the lamp drawn over it (experience/nave.js): its cone and pool are the
    // scene’s, so this adds the light alone
    for (const a of M.alcoves) rows.push({ kind: 'spot', room: 'hall', at: [a.x, H.h - 0.6, a.z], to: [a.x, MUSEUM.dais.h, a.z], colour: '#ffe2bd', strength: 420, reach: 14, angle: 0.3, soft: 0.6, cone: 0, pool: false, fitting: false });
    // the timeline’s glow, a strip either side of it down the floor
    const line = things.panels.find((p) => p.id === 'hall-timeline');
    if (line) for (const side of [-1, 1]) rows.push({ kind: 'strip', room: 'hall', from: [line.x + side * (line.w / 2 + 0.14), line.z - line.h / 2], to: [line.x + side * (line.w / 2 + 0.14), line.z + line.h / 2], colour: glow, strength: 3.5, reach: 6, spill: 1.1 });
    // the questions’ lectern
    const [qx, qz] = QUESTIONS(H);
    rows.push({ kind: 'spot', room: 'hall', at: [qx - 1, H.h - 0.6, qz], to: [qx, 1.1, qz], colour: '#ffd2a0', strength: 160, reach: 11, angle: 0.28, soft: 0.6, cone: 0.6 });
    const R = M.rotunda;
    if (R) {
      // the dome’s eye straight down on the timeline wound up, and the column of light in it lighting the ring
      rows.push({ kind: 'spot', room: 'rotunda', at: [R.x, B.rotunda.h - 0.5, R.z], to: [R.x, 0, R.z], colour: '#fff0d8', strength: 900, reach: 18, angle: 0.36, soft: 0.8, cone: 0, pool: false, fitting: false });
      rows.push({ kind: 'point', room: 'rotunda', at: [R.x, 3.2, R.z], colour: glow, strength: 30, reach: 11, glow: false, pool: false });
    }
    const T = M.instruments;
    if (T) {
      // a lamp over the armillary, and one along the wall of tools
      rows.push({ kind: 'spot', room: 'instruments', at: [T.x + 1.2, B.instruments.h - 0.4, T.z], to: [T.x + 1.2, 1, T.z], colour: '#ffe2bd', strength: 140, reach: 8, angle: 0.5, soft: 0.7, cone: 0.5 });
      rows.push({ kind: 'point', room: 'instruments', at: [T.x - 2, 4.4, T.z], colour: '#ffd6a8', strength: 12, reach: 9 });
    }
    return rows;
  },
  grade: Object.freeze({
    rooms: Object.freeze({
      hall: Object.freeze({ key: 0.22, fill: 0.14, ambient: 0.07, ambientColour: '#b9a48c', haze: 0.7, hazeColour: '#ffe0b8', strips: 0.02, reflections: 0.16 }),
      rotunda: Object.freeze({ key: 0.28, fill: 0.16, ambient: 0.08, ambientColour: '#b6a690', haze: 0.85, hazeColour: '#fff0d8', strips: 0.03, reflections: 0.2 }),
      instruments: Object.freeze({ key: 0.34, fill: 0.2, ambient: 0.1, ambientColour: '#b9a48c', haze: 0.5, hazeColour: '#ffe0b8', strips: 0.04, reflections: 0.22 }),
    }),
    reflect: Object.freeze({ walls: '#0b0907', deck: '#080706', strips: '#ffd9a8' }),
  }),
  // ── who is in it (places/homeCast.js): museum-goers; every line about the work is the roles’ data’s ──
  cast({ H }) {
    const old = [...roles].reverse();
    const python = roles.filter((r) => r.stack.includes('Python')).length;
    const party = H.z1 - MUSEUM.bay * 1.5; // (before the third alcove, on the west side)
    return [
      { who: 'mcgonagall', at: [-2.4, party - 0.4], yaw: -1.9, core: true, line: [`Stay together, please. ${roles.length} roles, the oldest by the lobby.`, 'Read each plaque before you move on. There are questions at the lectern by the screen’s door.'] },
      { who: 'harry', at: [-3.6, party + 0.9], yaw: -Math.PI / 2, line: `The first one is ${old[0].company}’s. The radar on its dais goes round.` },
      { who: 'hermione', at: [-4.2, party - 0.9], yaw: -Math.PI / 2, core: true, line: ['Every plaque here says what the Experience page says. I checked.', 'Press E at the case by an alcove’s mouth: it stamps your passport.'] },
      { who: 'ackbar', line: `The newest role is nearest the screen: ${roles[0].company}.` },
      { who: 'twilek', line: [`${old[0].company} was the first: ${old[0].summary}`, 'Follow the droid. It stops at each alcove, oldest first.'] },
      { who: 'dwight', core: true, line: `The rotunda has the whole timeline, ${roles.length} roles, wound up round a column of light.` },
      { who: 'michael', does: 'sit', line: 'Best seat in the museum. Right by the screen.' },
      { who: 'stanley', does: 'sit', line: 'Three questions at the lectern. Answered them. Eventually.' },
      { who: 'pam', does: 'walk', to: ['hall', 'rotunda', 'hall', 'instruments'], line: 'The medallions in the rotunda go up in order. The newest is at the top.' },
      { who: 'jim', room: 'instruments', line: `Each role’s tools are on these walls. ${python} of the ${roles.length} list Python.` },
      { who: 'bith', room: 'rotunda', line: 'The light comes straight down through the dome’s eye onto the timeline.' },
      { who: 'lobot', room: 'instruments', does: 'work' },
      { who: 'rodian', room: 'lobby', line: 'The hall of roles is straight ahead. The screen is at its far end.' },
      { who: 'gonk', room: 'lobby' },
      { who: 'mousedroid', room: 'bay' },
    ];
  },
  // ── what there is to do (places/homeDo.js) ──
  todo({ H, usable }) {
    const [qx, qz] = QUESTIONS(H);
    usable('questions', 'hall', [qx - 1.5, qz], [qx, qz], { verb: 'Answer', sign: 'Three questions', sheet: 'questions' });
    return [
      { id: 'passport', name: 'Stamp your passport', where: 'The nave', blurb: 'Press E at the case by each alcove’s mouth', by: 'read', of: Array.from({ length: ROLES }, (_, i) => `role${i}`), prize: 2 },
      { id: 'tour', name: 'Follow the docent', where: 'The nave', blurb: 'Keep a few steps behind the droid while it shows you three alcoves', by: 'find', of: Array.from({ length: ROLES }, (_, i) => `tour-${i}`), need: 3 },
      { id: 'questions', name: 'Answer three questions', where: 'The lectern in the crossing, by the screen’s door', blurb: 'Each is on the hall’s walls', by: 'win', of: 'questions', via: 'questions' },
    ];
  },
});

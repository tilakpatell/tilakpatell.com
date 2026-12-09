// Szechuan Palace, inside: the town's Chinese restaurant on the shop row
// (./plan.js's SHOPS), gone into by its door beside the window. Six round
// tables in two rows, the counter across the back with the kitchen's hatch
// and the sauce in its locked case at the east end, a tired guard behind it
// (./words.js's line for the shop); visitors from all over at the tables,
// each one calling for Szechuan sauce once the guard opens the case and the
// rush starts (./sauce.js). The room, the game and every line are the
// site's own. Pure data, spread into ../rules.js's lists as the town's are;
// ../interiors/szechuan.js draws it.
//
// The room stands in the rooms' column (../rules.js's AREAS), its door in the
// middle of its south wall as every room's is (`exit`), the counter along
// its north wall.

import { SHOPS } from './plan';

export const SZECHUAN_AREA = Object.freeze({ x0: -308, x1: -292, z0: 994, z1: 1006 });
const MID_X = (SZECHUAN_AREA.x0 + SZECHUAN_AREA.x1) / 2;

// its door on the street: on the shopfront beside the window, as ./scene.js
// draws it (the window `w - 7` wide, 1.5 m west of the middle, the door 0.6 m past it)
const SHOP = SHOPS.find((s) => s.id === 'szechuan');
export const SZECHUAN_DOOR = Object.freeze({ x: SHOP.x + (SHOP.w - 7) / 2 + 0.6, z: SHOP.front - 0.6 });

// the tables: two rows of three across the room, a lazy Susan on each, a
// chair north and south of it; the diner sits on the north chair, facing in
export const TABLE_R = 0.62;
export const TABLES = Object.freeze(
  [
    [-305.2, 998.2],
    [-300, 998.2],
    [-294.8, 998.2],
    [-305.2, 1001.9],
    [-300, 1001.9],
    [-294.8, 1001.9],
  ].map(([x, z], i) => Object.freeze({ id: `sz-t${i + 1}`, x, z })),
);
export const CHAIR_OUT = 0.95; // a chair's middle from its table's

// the counter along the back wall, the guard behind it, and where the sauce
// is picked up: its east end, in front of the case of packets
export const COUNTER = Object.freeze({ x: MID_X, z: 995.5, w: 9, d: 0.7, h: 1.05 });
export const SAUCE_SHELF = Object.freeze({ x: MID_X + 3.2, z: COUNTER.z + COUNTER.d / 2 + 0.75 });
export const GUARD = Object.freeze({ x: MID_X - 1.6, z: 994.6 });

// who sits where, a table each: visitors of the cast's kinds who can sit
// (../../portal/meshyCast.js's rigged figures), none of them a named
// character, so none is given lines the show didn't; and all of them kinds
// C-137 loads already (the town's walkers, the President's people), so the
// room adds nothing to the world's download. Their heights are the cast's.
export const DINERS = Object.freeze(['gromflomite', 'cop', 'general', 'gromflomite', 'secretservice', 'cop']);
export const DINER_H = Object.freeze({ gromflomite: 2.3, cop: 2.35, general: 1.82, secretservice: 1.84 });
const NAMES = ['A Gromflomite on leave', 'A police officer', 'A general', 'Another Gromflomite', 'A Secret Service agent', 'Another police officer'];

const S = -Math.PI / 2; // (a person's heading: facing south)
const N_TURN = Math.PI; // (a thing's turn: its front to the north)

// ../rules.js's item(), as plain rows: [id, kind, x, z, w, d, h, turn]
export const SZECHUAN_ITEMS = [
  // (the shelf of sauce stands on the counter's east end: the counter's, not a piece of its own)
  ['sz-counter', 'sz-counter', COUNTER.x, COUNTER.z, COUNTER.w, COUNTER.d, COUNTER.h, 0],
  ...TABLES.flatMap((t) => [
    [t.id, 'sz-table', t.x, t.z, TABLE_R * 2, TABLE_R * 2, 0.76, 0],
    [`${t.id}n`, 'sz-chair', t.x, t.z - CHAIR_OUT, 0.5, 0.5, 0.95, 0],
    [`${t.id}s`, 'sz-chair', t.x, t.z + CHAIR_OUT, 0.5, 0.5, 0.95, N_TURN],
  ]),
  // two tall vases either side of the door, and the fish tank by the west wall
  ['sz-vase1', 'sz-vase', MID_X - 2.4, SZECHUAN_AREA.z1 - 0.5, 0.6, 0.6, 1.2, 0],
  ['sz-vase2', 'sz-vase', MID_X + 2.4, SZECHUAN_AREA.z1 - 0.5, 0.6, 0.6, 1.2, 0],
  ['sz-tank', 'sz-tank', SZECHUAN_AREA.x0 + 0.4, 1000, 0.6, 2.2, 1.6, 0],
];

// the people: the guard behind the counter (an agent, as the town's are), and a diner on each table's north chair, facing it
export const SZECHUAN_PEOPLE = [
  { id: 'sz-guard', who: 'fedagent', area: 'szechuan', x: GUARD.x, z: GUARD.z, face: S },
  ...TABLES.map((t, i) => ({ id: `sz-diner${i + 1}`, who: DINERS[i], area: 'szechuan', x: t.x, z: t.z - CHAIR_OUT, face: S, sits: true, table: t.id })),
];

// the spots: the guard's across the counter from him (as the teacher's is
// across her desk), and each diner's on them, reached from the aisle by their chair
export const SZECHUAN_SPOTS = [
  ['sz-guard', GUARD.x, COUNTER.z + COUNTER.d / 2 + 0.7, 'The guard', 'Talk'],
  ...TABLES.map((t, i) => [`sz-diner${i + 1}`, t.x, t.z - CHAIR_OUT, NAMES[i], 'Talk']),
];

export const SZECHUAN_TASKS = [{ id: 'sauce', name: 'Run the Szechuan sauce', hint: 'Go into Szechuan Palace on the shop row south of the Smiths’ street, talk to the guard at the counter and run the sauce out to every table that calls for it.' }];

// what they say (../say.js spreads it): the guard, and the diners between rushes
export const SZECHUAN_SAY = {
  'sz-guard': { who: 'The guard', text: 'I guard the sauce. All of them came in for it. Say the word and I open the case: take three packets, run one to each table that calls, and if three tables riot, I lock it up again.' },
  'sz-diner1': { who: NAMES[0], text: 'I’m on leave. Three jumps across the galaxy for one packet of sauce, and I’d do it again.' },
  'sz-diner2': { who: NAMES[1], text: 'I’m not here about the sauce, son. I’m here for the sauce. It’s a different thing.' },
  'sz-diner3': { who: NAMES[2], text: 'The President thinks I’m at a briefing. This is the briefing.' },
  'sz-diner4': { who: NAMES[3], text: 'He said the sauce was worth the jump. He was right. Where is it?' },
  'sz-diner5': { who: NAMES[4], text: 'I’m watching the door. And the case. Mostly the case.' },
  'sz-diner6': { who: NAMES[5], text: 'My partner says one packet each. My partner is wrong.' },
};

export const SZECHUAN_NAME = 'Szechuan Palace';

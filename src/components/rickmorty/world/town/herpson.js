// The Herpson, inside: the town's cinema on the shop row (./plan.js's SHOPS),
// gone into by its glass door beside the box office. One screen at the north
// end, four rows of red seats either side of an aisle, two of the town's
// people sat in them already; a seat on the aisle in row C for Morty, where
// pressing E sits him and runs the reel on the screen: a film leader, the
// house's own titles and a short of the site's own, the plumbus that got
// away. The main feature is sold out, as it always is (./words.js). Pure
// data, spread into ../rules.js's lists as the town's are; ../interiors/
// herpson.js draws it and runs the reel.
//
// The room stands in the rooms' column (../rules.js's AREAS), its door in the
// middle of its south wall as every room's is (`exit`), the screen on its
// north wall.
//
// HERPSON_AREA, HERPSON_DOOR: the room, and its door on the cinema's front
// ROWS: the rows' z, front to back; SEAT_X: each block's seats' x, aisle outwards
// SEAT: Morty's seat (row C, west block, on the aisle): drawn, not solid, so he can sit in it
// SCREEN: { x, z, w, h, y }: the screen's middle, size and the height of its foot
// REEL: [{ id, s }]: the reel's shots and how long each runs, in seconds
// reelAt(t) → { id, i, k, done }: the shot `t` s into the reel, how far through it (0…1), and whether it's over

import { SHOPS } from './plan';

export const HERPSON_AREA = Object.freeze({ x0: -310, x1: -290, z0: 1092, z1: 1108 });
const MID_X = (HERPSON_AREA.x0 + HERPSON_AREA.x1) / 2;

// its door on the street: the cinema's glass door, beside the box office's
// window, as ./scene.js draws it (the window 6 m wide, 1.5 m west of the
// middle, the door 0.6 m past its east end)
const SHOP = SHOPS.find((s) => s.id === 'cinema');
export const HERPSON_DOOR = Object.freeze({ x: SHOP.x + 6 / 2 + 0.6, z: SHOP.front - 0.6 });

// the screen: across the north wall, its foot over the heads of the front row
export const SCREEN = Object.freeze({ x: MID_X, z: HERPSON_AREA.z0 + 0.12, w: 11, h: 4.6, y: 1.2 });

// the seats: four rows, A at the front; nine a block, the aisle down the middle
export const ROWS = Object.freeze([1098, 1100, 1102, 1104]);
export const SEAT_W = 0.75;
export const AISLE = 2.2; // (from the aisle's middle to each block's first seat's)
export const SEAT_X = Object.freeze({
  west: Object.freeze(Array.from({ length: 9 }, (_, i) => MID_X - AISLE - i * SEAT_W)),
  east: Object.freeze(Array.from({ length: 9 }, (_, i) => MID_X + AISLE + i * SEAT_W)),
});
export const SEAT = Object.freeze({ x: SEAT_X.west[0], z: ROWS[2], row: 'C' });

const N = Math.PI / 2; // (a person's heading: facing north, at the screen)

// ../rules.js's item(), as plain rows: [id, kind, x, z, w, d, h, turn]: each
// block of a row one solid, but Morty's seat, left out of its block
const block = (xs) => [Math.min(...xs) - SEAT_W / 2, Math.max(...xs) + SEAT_W / 2];
export const HERPSON_ITEMS = ROWS.flatMap((z, r) =>
  ['west', 'east'].map((side) => {
    const xs = side === 'west' && z === SEAT.z ? SEAT_X.west.slice(1) : SEAT_X[side];
    const [x0, x1] = block(xs);
    return [`hp-${'ABCD'[r]}-${side}`, 'hp-seats', (x0 + x1) / 2, z, x1 - x0, 0.7, 0.95, 0];
  }),
);

// two of the town's people, sat to watch (kinds C-137 loads already, so the
// room adds nothing to the world's download); nameless, a line each
export const MOVIEGOERS = Object.freeze({ cop: 2.35, gromflomite: 2.3 });
export const HERPSON_PEOPLE = [
  { id: 'hp-goer1', who: 'cop', area: 'herpson', x: SEAT_X.west[4], z: ROWS[1], face: N, sits: true },
  { id: 'hp-goer2', who: 'gromflomite', area: 'herpson', x: SEAT_X.east[3], z: ROWS[3], face: N, sits: true },
];

const GOER_NAMES = { 'hp-goer1': 'An off-duty police officer', 'hp-goer2': 'A Gromflomite' };

// the spots: Morty's seat, sat in (the world's own `sit` clip) with the reel
// run; and each moviegoer's on them, reached from the row behind
export const HERPSON_SPOTS = [
  ['hp-seat', SEAT.x, SEAT.z, `Row ${SEAT.row}, on the aisle`, 'Sit and watch', { anim: 'sit' }],
  ...HERPSON_PEOPLE.map((p) => [p.id, p.x, p.z, GOER_NAMES[p.id], 'Talk']),
];

// what's said (../say.js spreads it): what Morty sees as he sits, and the moviegoers
export const HERPSON_SAY = {
  'hp-seat': { who: null, text: 'Row C, on the aisle. The lights go down, the projector starts to clatter, and screen two runs a reel nobody bought a ticket for.' },
  'hp-goer1': { who: GOER_NAMES['hp-goer1'], text: 'Shh. I’m off duty, and this is the good part. It’s all the good part.' },
  'hp-goer2': { who: GOER_NAMES['hp-goer2'], text: 'We came for Ball Fondlers. Nobody’s ever seen it, they said. Now I see why.' },
};

export const HERPSON_NAME = 'The Herpson';

// the reel: a leader counting down, the house's titles, the short in three
// shots, its end card; about twenty seconds, then the lights come back up
export const REEL = Object.freeze(
  [
    ['leader5', 0.8],
    ['leader4', 0.8],
    ['leader3', 0.8],
    ['leader2', 0.8],
    ['presents', 2.6],
    ['title', 2.8],
    ['field', 3.4],
    ['chase', 4.2],
    ['away', 3.2],
    ['end', 2.2],
  ].map(([id, s]) => Object.freeze({ id, s })),
);
export const REEL_LENGTH = REEL.reduce((n, shot) => n + shot.s, 0);

export function reelAt(t) {
  if (!(t >= 0)) return { id: REEL[0].id, i: 0, k: 0, done: false };
  let from = 0;
  for (const [i, shot] of REEL.entries()) {
    if (t < from + shot.s) return { id: shot.id, i, k: (t - from) / shot.s, done: false };
    from += shot.s;
  }
  return { id: REEL.at(-1).id, i: REEL.length - 1, k: 1, done: true };
}

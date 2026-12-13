// The jatara at the end of Granby Ct’s street, as plain data (no three.js,
// so it’s tested in Node): the street runs on past the last of the
// neighbours’ houses, under a lit arch, into a fair on the open ground either
// side of it, and the walkable world runs on with it to the mela’s far wall.
// The giant wheel (రంగుల రాట్నం) to the west, its face to the street; the
// merry-go-round to the east; two rows of stalls along the pavements, a
// string of bulbs zigzagging over the street between them; and the fireworks
// pad at the far end, where the rockets go up from. ./granbymela.js draws it
// from these numbers and ./partywalk.js walks it, so what’s drawn is what’s
// walked. (The site owner’s own fair: nowhere real is drawn from, and the
// stalls’ names are invented.)
//
// MELA: { z0, z1, x, arch, wheel, round, stalls, pad, strings, start, sky }
//   z0, z1: where the fair’s ground starts and ends along the street; x: how
//     far it reaches either side of it
//   arch: { z, x, h } the arch over the street (its pillars at ±x)
//   wheel: { x, z, r, hub, cars, turn, hang, deck } (r: the rim’s radius;
//     hub: its height; cars: how many; turn: radians a second; hang: how far a
//     car’s floor hangs under its pivot on the rim; deck: the boarding deck’s
//     height; feet: [[x, z]] where its A-frames' four legs stand)
//   round: { x, z, r, horses, turn } the merry-go-round
//   stalls: [{ x, z, w, d, face, kind, hue }] (w along z, d along x; face: the
//     way its counter looks, '+x' or '-x', toward the street)
//   pad: { x, z } the fireworks’ pad; sky: [x, y, z] where they burst round
//   strings: [[x0, z0, x1, z1]] the bulbs’ strings over the street
//   start: { x, z, yaw } where a walk at the mela starts (under the arch,
//     facing in)
//   games: [{ id, x, z, r, face }] the games' stands on the maidan behind the
//     stalls and by the arch (r: how far round it a walker is kept off;
//     face: the way its board looks, toward the street): ./melagames/games.js
//     names them, ./melagames/stands.js draws them
// MELA_SOLIDS: the walk’s solids, in ./granbyplan.js’s shape
// inMela(x, z) → whether that’s the fair’s ground (the street through it too)
// wheelCar(i, t) → [y, z] the i-th car’s seat on the wheel at time t (it
//   hangs level, so only where it is turns)

export const MELA = {
  z0: 172,
  z1: 246,
  x: 62,
  arch: { z: 176, x: 8.4, h: 9 },
  wheel: { x: -26, z: 210, r: 11, hub: 14, cars: 16, turn: 0.12, hang: 1.85, deck: 0.8, feet: [] },
  round: { x: 26, z: 210, r: 6, horses: 12, turn: 0.55 },
  pad: { x: 0, z: 241 },
  sky: [0, 34, 214],
  start: { x: 0, z: 179, yaw: Math.PI },
  stalls: [],
  strings: [],
  games: [
    { id: 'josyam', x: 10.8, z: 181, r: 1.1, face: '-x' },
    { id: 'coffee', x: 31, z: 190, r: 1.8, face: '-x' },
    { id: 'utti', x: -31, z: 190, r: 0.5, face: '+x' },
    { id: 'guntalu', x: 31, z: 230, r: 1.8, face: '-x' },
    { id: 'auto', x: -31, z: 230, r: 1.9, face: '+x' },
  ],
};

MELA.wheel.feet = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => [MELA.wheel.x + sx * 2.4, MELA.wheel.z + sz * 8]));

// the stalls: a row each side of the street, every one a kind of its own in
// turn, with a gap in each row where the wheel and the merry-go-round stand
// behind it, so the way to them is straight off the street
export const GAP = 210;
export const STALL_KINDS = ['bangles', 'balloons', 'pani puri', 'cotton candy', 'jalebi', 'toys', 'mirchi bajji', 'ring toss', 'jasmine', 'tender coconut', 'sugarcane juice', 'goli soda'];
const HUES = [0.95, 0.08, 0.14, 0.55, 0.78, 0.33, 0.02, 0.62, 0.88, 0.4, 0.24, 0.5];
for (let i = 0, z = 186; z <= 234; z += 8)
  for (const s of [-1, 1]) {
    if (z === GAP) continue;
    const k = i++ % STALL_KINDS.length;
    MELA.stalls.push({ x: s * 14.5, z, w: 5, d: 3.2, face: s > 0 ? '-x' : '+x', kind: STALL_KINDS[k], hue: HUES[k] });
  }
// the bulbs: from the arch, across and across the street to the far end
for (let z = MELA.arch.z, s = 1; z < 236; z += 10, s = -s) MELA.strings.push([s * 12.5, z, -s * 12.5, z + 10]);

const round = (x, z, r, y1 = 3) => ({ round: [x, z, r], y0: 0, y1 });
const box = (x0, x1, z0, z1, y1 = 3) => ({ box: [x0, x1, z0, z1], y0: 0, y1 });

const W = MELA.wheel;
const R = MELA.round;
export const MELA_SOLIDS = [
  // the arch’s pillars, either side of the street
  round(-MELA.arch.x, MELA.arch.z, 0.7, MELA.arch.h),
  round(MELA.arch.x, MELA.arch.z, 0.7, MELA.arch.h),
  // the wheel’s boarding deck and its legs (the cars hang over the deck, clear of the head)
  box(W.x - 3, W.x + 3, W.z - 4, W.z + 4, 1.1),
  ...W.feet.map(([x, z]) => round(x, z, 0.5, W.hub)),
  // the merry-go-round, turning: kept off
  round(R.x, R.z, R.r + 0.4, 4),
  // the bulbs' poles, at either end of each string
  ...MELA.strings.flatMap(([x0, z0, x1, z1]) => [round(x0, z0, 0.2, 7.2), round(x1, z1, 0.2, 7.2)]),
  // the stalls, and the fireworks’ pad behind its rope
  ...MELA.stalls.map((s) => box(s.x - s.d / 2, s.x + s.d / 2, s.z - s.w / 2, s.z + s.w / 2, 3)),
  round(MELA.pad.x, MELA.pad.z, 2.5, 1.2),
  // the games' stands
  ...MELA.games.map((g) => round(g.x, g.z, g.r, 2.4)),
];

export const inMela = (x, z) => z >= MELA.z0 && z <= MELA.z1 && Math.abs(x) <= MELA.x;

export function wheelCar(i, t, w = W) {
  const a = (i / w.cars) * Math.PI * 2 + t * w.turn;
  return [w.hub + Math.sin(a) * w.r, w.z + Math.cos(a) * w.r];
}

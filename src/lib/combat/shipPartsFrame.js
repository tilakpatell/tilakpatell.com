// The few helpers every row of lib/combat/shipParts.js is written with, in
// the hull's unit frame (nose +z, up +y, port +x, the ship 1 long). Pure.
//   r3(v) → v to four places; box(middle, size) → [x0, y0, z0, x1, y1, z1]
//   AFT, FWD: the unit axes astern and ahead; BY_HAND: a part's `from` when no node of the file is it

export const r3 = (v) => Math.round(v * 1e4) / 1e4;
export const box = ([x, y, z], [sx, sy, sz]) => [x - sx / 2, y - sy / 2, z - sz / 2, x + sx / 2, y + sy / 2, z + sz / 2].map(r3);
export const AFT = Object.freeze([0, 0, -1]);
export const FWD = Object.freeze([0, 0, 1]);
export const BY_HAND = 'placed by hand on the drawn model';

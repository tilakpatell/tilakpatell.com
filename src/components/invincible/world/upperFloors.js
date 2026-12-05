// The storeys above the street as the Downtown City MegaKit builds them, as
// plain data from ./map.js's buildings (./upperKit.js draws the nearest few):
// on each of a building's four faces, a storey at a time, the kit's 2 m
// window modules end to end on the painted bays' grid (./facade.js: whole
// 4 m bays, two modules each; whole 3 m storeys, stretched to the tower's
// height), and the set's cornice along the top when the top is reached, so
// that a building modelled to some storey goes on, painted, on the same
// lines above it. Brick for brick, the stone trim for stone and concrete,
// the metal curtain wall for glass. The street's storey on a face that has
// a shopfront is ./groundFloors.js's; any other face starts at the street.
//
//   UPPER                           the sets' modules
//   facesOf(b) → [{ n, len, yaw }]  its four faces
//   storeysOf(b, { most, from }) → [{ model, x, y, z, yaw, sx, sy, id }]
//     the modules up to `most` storeys (the cornice too if that is all of them), on the
//     faces turned toward `from` ([x, z]: the camera) if it is given
//   facingFrom(b, from) → a bit a face of facesOf, set for those turned toward it

import { MODULE, frontsOf } from './groundFloors';

const BAY = 4;
const STOREY = 3;
const OUT = 0.03; // (proud of the wall, over the painted bay)
const CORNICE = 1; // the kit's cornice, metres high
export const UPPER = {
  brick: { window: 'Brick_Window_Trim', cornice: 'Cornice_Brick_Center' },
  trim: { window: 'Trim_Window', cornice: 'Cornice_Trim_Center' },
  metal: { window: 'Metal_FullWindow', cornice: 'Cornice_Metal_Center' },
};
const setOf = (b) => (b.kind === 'glass' ? UPPER.metal : b.kind === 'brick' ? UPPER.brick : UPPER.trim);

export const facesOf = (b) => [
  { n: [0, 1], len: b.w, yaw: 0 },
  { n: [0, -1], len: b.w, yaw: Math.PI },
  { n: [1, 0], len: b.d, yaw: Math.PI / 2 },
  { n: [-1, 0], len: b.d, yaw: -Math.PI / 2 },
];

export const facingFrom = (b, [x, z]) => facesOf(b).reduce((bits, f, i) => ((x - b.x) * f.n[0] + (z - b.z) * f.n[1] > (f.n[0] ? b.w : b.d) / 2 ? bits | (1 << i) : bits), 0);

export function storeysOf(b, { most = Infinity, from = null } = {}) {
  const mask = from ? facingFrom(b, from) : 15;
  const set = setOf(b);
  const storeys = Math.max(1, Math.round(b.h / STOREY));
  const fh = b.h / storeys;
  const top = Math.min(storeys, most);
  const fronts = new Set(frontsOf(b).map((w) => w.yaw));
  const out = [];
  facesOf(b).forEach((f, i) => {
    if (!(mask & (1 << i))) return;
    const n = Math.max(1, Math.round(f.len / BAY)) * 2;
    const step = f.len / n;
    const sx = step / MODULE;
    const at = (along, out_) => [b.x + f.n[0] * (b.w / 2 + out_) + (f.n[0] ? 0 : along), b.z + f.n[1] * (b.d / 2 + out_) + (f.n[1] ? 0 : along)];
    for (let s = fronts.has(f.yaw) ? 1 : 0; s < top; s++)
      for (let k = 0; k < n; k++) {
        const [x, z] = at(-f.len / 2 + step * (k + 0.5), OUT);
        out.push({ model: set.window, x, y: s * fh, z, yaw: f.yaw, sx, sy: fh / STOREY, id: b.id });
      }
    // (the top reached: its cornice along the face, its metre over the roof's edge)
    if (top === storeys)
      for (let k = 0; k < n; k++) {
        const [x, z] = at(-f.len / 2 + step * (k + 0.5), OUT * 2);
        out.push({ model: set.cornice, x, y: b.h - CORNICE * 0.6, z, yaw: f.yaw, sx, sy: 1, id: b.id });
      }
  });
  return out;
}

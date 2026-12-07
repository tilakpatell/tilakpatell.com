// Where on a station's worktop a step's work is, for what's dragged there
// (./worktop.js): the tawa, the idli tray, the kadai's oil, the stove's pot
// or its chopping board, the katori being ladled or the plate being laid,
// the tumbler. In the station's frame (./house.js anchors: its top's middle,
// y up), as ./closeups.js draws them. Pure, and tested.
//
// BURNER: the burner stand's top over the worktop (the pans sit on it).
// place(base, i, n, top) → [x, y, z]: the i-th of n katoris on a base
//   ('plate', 'leaf' or 'tumbler'), top(base) its top's height.
// boardAt() → { x, z, yaw }: the stove's chopping board, toward the cook.
// spotOf(kind, view, step, { top }) → { x, y, z, r }: where it goes, and
//   how near it counts as there.

import { STATIONS } from './plan';

export const BURNER = 0.07; // (the top of the house's burner stand over the worktop: the flames stay under it)

export function place(base, i, n, top) {
  if (base === 'leaf') return i < 5 ? [-0.19 + i * 0.093, top('leaf'), -0.115] : [0.215, top('leaf'), -0.02 + (i - 5) * 0.09];
  if (base === 'tumbler') return [0.1 + i * 0.09, 0, 0];
  if (i < 2 && n <= 2) {
    const a = n === 1 ? -Math.PI / 2 : -Math.PI / 2 + (i ? 0.62 : -0.62);
    return [Math.cos(a) * 0.088, top('plate'), Math.sin(a) * 0.088];
  }
  return [0.19, 0, -0.092 + (i - (n <= 2 ? 2 : 0)) * 0.092];
}

export function boardAt() {
  const S = STATIONS.stove;
  const [ux, uz] = [S.stand[0] - (S.box[0] + S.box[1]) / 2, S.stand[1] - (S.box[2] + S.box[3]) / 2];
  const d = Math.hypot(ux, uz) || 1;
  return { x: (ux / d) * 0.32, z: (uz / d) * 0.32, yaw: Math.atan2(ux / d, uz / d) };
}

const PREP = new Set(['cut', 'stuff', 'clean']);
const AT = {
  tawa: { x: 0, y: BURNER + 0.013, z: 0, r: 0.22 },
  steamer: { x: 0, y: BURNER + 0.12, z: 0, r: 0.12 },
  fryer: { x: 0, y: BURNER + 0.1, z: 0, r: 0.2 },
  stove: { x: 0, y: BURNER + 0.1, z: 0, r: 0.17 },
  plating: { x: 0, y: 0.01, z: 0, r: 0.2 },
  coffee: { x: 0, y: 0.11, z: 0, r: 0.09 },
};

export function spotOf(kind, view = {}, step = '', { top = () => 0.01 } = {}) {
  if (kind === 'stove' && PREP.has(step)) {
    const b = boardAt();
    return { x: b.x, y: 0.03, z: b.z, r: 0.15 };
  }
  if (kind === 'plating' && step.startsWith('side:') && view.base) {
    const ids = Object.keys(view.sides ?? {});
    const [x, y, z] = place(view.base, Math.max(0, ids.indexOf(step.slice(5))), ids.length, top);
    return { x, y: y + 0.035, z, r: 0.07 };
  }
  return { ...(AT[kind] ?? AT.tawa) };
}

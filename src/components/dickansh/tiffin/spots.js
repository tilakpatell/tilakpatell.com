// Where things are on a station's worktop, now that everything it cooks
// with is out on it at once: the work in the middle (the tawa, the idli
// pot, the kadai's oil, the stove's pot, the serving tray, the tumbler),
// the bins in their rail to the cook's left, the tools in rows to the
// cook's right, and your tray in front, a little to the right. And where
// what's dragged acts: the work, the stove's board, one of the idli moulds,
// one of the plates on the serving tray, the serving tray itself. In the
// station's frame (./house.js anchors: its top's middle, y up, the world's
// axes), as ./closeups.js draws them. Pure, and tested.
//
// BURNER: the burner stand's top over the worktop (the pans sit on it).
// frameOf(kind) → { u: [x, z] (toward the cook), l: [x, z] (to their right), yaw
//   (a thing's turn to face the cook) }; at(kind, u, l) → [x, z].
// place(base, i, n, top) → [x, y, z]: the i-th of n katoris on a base
//   ('plate', 'leaf' or 'tumbler'), top(base) its top's height.
// boardAt() → { x, z, yaw }: the stove's chopping board, toward the cook.
// handsAt(kind) → [x, y, z]: where your tray is set down.
// toolAt(kind, i, n) → [x, z]: the i-th of n tools in their rows.
// binsAt(kind) → { u, l }: the middle of the bins' rail's front row.
// plateAt(i) → [x, y, z]: the i-th plate on the plating table's serving tray.
// counterAt(i, n) → [x, y, z]: the i-th food set down on its counter.
// sideAt(i, n) → [x, z]: the i-th side's pot on it; BELL, BASES: theirs.
// targets(kind, to, view, { top }) → [{ x, y, z, r }]: where it acts, by
//   what it's for ('work', 'board', 'mould', 'plate', 'tray'), each with how
//   near counts as there; the index is the act's value.

import { STATIONS } from './plan';

export const BURNER = 0.07; // (the top of the house's burner stand over the worktop: the flames stay under it)

export function frameOf(kind) {
  const S = STATIONS[kind] ?? STATIONS.tawa;
  const [dx, dz] = [S.stand[0] - (S.box[0] + S.box[1]) / 2, S.stand[1] - (S.box[2] + S.box[3]) / 2];
  const d = Math.hypot(dx, dz) || 1;
  const u = [dx / d, dz / d];
  const l = [u[1], -u[0]];
  return { u, l, yaw: Math.atan2(-l[1], l[0]) };
}
export function at(kind, u, l) {
  const f = frameOf(kind);
  return [f.u[0] * u + f.l[0] * l, f.u[1] * u + f.l[1] * l];
}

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
  const [x, z] = at('stove', 0.32, 0);
  const { u } = frameOf('stove');
  return { x, z, yaw: Math.atan2(u[0], u[1]) };
}

// your tray, in front and a little to the cook's right (the stove's board is in front)
const HANDS = { u: 0.36, l: 0.4 };
export const handsAt = (kind) => {
  const [x, z] = at(kind, HANDS.u, kind === 'plating' ? 1.05 : HANDS.l);
  return [x, 0, z];
};

// the tools: rows of three to the cook's right, from the front
const TOOLS = { l: 0.72, du: 0.24, dl: 0.2, u: 0.38 };
export function toolAt(kind, i) {
  const row = Math.floor(i / 3);
  const col = i % 3;
  return at(kind, TOOLS.u - row * TOOLS.du, TOOLS.l + col * TOOLS.dl);
}
// the bins' rail: to the cook's left, the front row's middle
export const binsAt = () => ({ u: 0.4, l: -0.62 });

// ── the plating table ──
const PLATE_L = [-0.51, -0.17, 0.17, 0.51];
export const plateAt = (i) => {
  const [x, z] = at('plating', 0.05, PLATE_L[i] ?? 0);
  return [x, 0.004, z];
};
export function counterAt(i, n) {
  const span = Math.min(1.1, 0.26 * Math.max(1, n - 1));
  const [x, z] = at('plating', -0.32, n > 1 ? -span / 2 + (span * i) / (n - 1) : 0);
  return [x, 0, z];
}
export function sideAt(i, n) {
  const cols = Math.ceil(n / 2);
  const row = i % 2;
  const col = Math.floor(i / 2);
  return at('plating', 0.32 - row * 0.26, -0.95 - (cols - 1 - col) * 0.2 + (cols - 1) * 0.1);
}
export const BELL = { u: 0.36, l: 0.7 };
export const BASES = { u: 0.05, l: 0.95 };

const WORK = {
  tawa: { y: BURNER + 0.013, r: 0.24 },
  steamer: { y: BURNER + 0.12, r: 0.14 },
  fryer: { y: BURNER + 0.1, r: 0.2 },
  stove: { y: BURNER + 0.1, r: 0.18 },
  plating: { y: 0.01, r: 0.7 },
  coffee: { y: 0.11, r: 0.1 },
};
// the idli tray's four moulds, round its middle (./closeups.js steamer)
const MOULD = [0, 1, 2, 3].map((i) => [Math.cos((i / 4) * Math.PI * 2 + Math.PI / 4) * 0.058, Math.sin((i / 4) * Math.PI * 2 + Math.PI / 4) * 0.058]);

export function targets(kind, to, view = {}, { top = () => 0.01 } = {}) {
  const w = WORK[kind] ?? WORK.tawa;
  if (to === 'board') {
    const b = boardAt();
    return [{ x: b.x, y: 0.03, z: b.z, r: 0.16 }];
  }
  if (to === 'mould') return MOULD.map(([x, z]) => ({ x, y: w.y + 0.03, z, r: 0.04 }));
  if (to === 'plate') return (view.plates ?? []).map((p, i) => ({ ...xyz(plateAt(i)), y: top(p.base) + 0.04, r: p.base === 'leaf' ? 0.2 : 0.15 }));
  if (to === 'tray') {
    if (kind !== 'plating') return [];
    const [x, , z] = plateAt(Math.min(3, view.plates?.length ?? 0));
    return [{ x, y: 0.03, z, r: 0.5 }];
  }
  return [{ x: 0, y: w.y, z: 0, r: w.r }];
}
const xyz = ([x, y, z]) => ({ x, y, z });
// what's taken off: over your tray
export function handsTarget(kind) {
  const [x, y, z] = handsAt(kind);
  return { x, y: y + 0.03, z, r: 0.16 };
}

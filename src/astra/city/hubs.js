// A hub's own ground and what joins hubs, round a visitor: each hub's round
// basin and its megatower, and the trenches between hubs, in the visitor's flat
// frame, for the walk (glsl.js's ctTowers and ctHit) and the floor (shade.js).
// The frame is the plane touching the planet under the visitor, its x and y
// along the nearest district's axes, and a direction is put on it from the
// planet's middle (a gnomonic projection), so a trench, which runs on a great
// circle between two hubs, is a straight line on it.
import { TOWER_TIERS, hubAt, trenchOf } from './districts.js';
import { cellOf, cornersOf } from './lattice.js';

// How many hubs and trenches the shader holds round a visitor: the corners of
// the visitor's sector and the edges between them.
export const HUB_SLOTS = 4;
export const TRENCH_SLOTS = 4;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// The visitor's frame at direction `eye` with the axes `t1`, `t2` (made square
// to `eye`): a direction's place on it in metres.
export function frameAt(eye, t1, t2, radius) {
  const a = t1.map((x, k) => x - dot(t1, eye) * eye[k]), la = Math.hypot(...a), e1 = a.map((x) => x / la);
  const b = t2.map((x, k) => x - dot(t2, eye) * eye[k] - dot(t2, e1) * e1[k]), lb = Math.hypot(...b), e2 = b.map((x) => x / lb);
  return { e1, e2, place: (d) => { const q = dot(d, eye); return [dot(d, e1) / q * radius, dot(d, e2) / q * radius]; } };
}

// The tiers of a megatower as cylinders round its axis: `[radius, top]`, the
// same steps as districts.js's `towerRoof` (tier k reaches out to a share
// 1 - k / (TIERS + 1) of the foot and up to (k + 1 / TIERS)^0.8 of the tower).
export const towerTiers = (hub) => Array.from({ length: TOWER_TIERS }, (_, k) => [hub.foot * (1 - k / (TOWER_TIERS + 1)), hub.tower * ((k + 1) / TOWER_TIERS) ** 0.8]);

// A ray (o, d) in the visitor's frame against the megatower standing at (cx,
// cy): `{ t, normal, tier, top }` of the first tier met, or null.
export function castTower(hub, cx, cy, o, d) {
  let best = null;
  towerTiers(hub).forEach(([r, top], tier) => {
    const ox = o[0] - cx, oy = o[1] - cy, A = d[0] * d[0] + d[1] * d[1], B = ox * d[0] + oy * d[1], C = ox * ox + oy * oy - r * r;
    // The span of t inside the round, and inside 0 <= z <= top.
    let r0 = -Infinity, r1 = Infinity;
    if (A < 1e-12) { if (C >= 0) return; } else { const disc = B * B - A * C; if (disc < 0) return; const s = Math.sqrt(disc); r0 = (-B - s) / A; r1 = (-B + s) / A; }
    let z0 = -Infinity, z1 = Infinity;
    if (Math.abs(d[2]) < 1e-12) { if (o[2] < 0 || o[2] > top) return; } else { const a = -o[2] / d[2], b = (top - o[2]) / d[2]; z0 = Math.min(a, b); z1 = Math.max(a, b); }
    const enter = Math.max(r0, z0, 0), leave = Math.min(r1, z1);
    if (enter > leave) return;
    if (best && enter >= best.t) return;
    const side = r0 >= z0;
    const px = ox + d[0] * enter, py = oy + d[1] * enter;
    best = { t: enter, normal: side ? [px / r, py / r, 0] : [0, 0, d[2] < 0 ? 1 : -1], tier, top };
  });
  return best;
}

// The hubs and trenches round a visitor at direction `eye`, in the frame
// `frameAt(eye, t1, t2)`, as the shader's uniforms: `uCtHub` (x, y, foot,
// tower height or 0), `uCtHubB` (basin radius, the hub's id as 0..1),
// `uCtTrench` (the two hubs it joins, x0 y0 x1 y1) and `uCtTrenchW` (half its
// width, its depth, its id as 0..1). An empty slot has a foot and a half of 0.
export function packHubs(g, eye, t1, t2) {
  const frame = frameAt(eye, t1, t2, g.radius), s = cellOf(eye, g.ns), corners = cornersOf(s.f, s.i, s.j, g.ns);
  const perCorner = corners.map((p) => hubAt(p, g)), hubs = perCorner.filter(Boolean).slice(0, HUB_SLOTS);
  const uCtHub = [], uCtHubB = [], uCtTrench = [], uCtTrenchW = [];
  for (let k = 0; k < HUB_SLOTS; k++) {
    const h = hubs[k];
    if (!h) { uCtHub.push(0, 0, 0, 0); uCtHubB.push(0, 0, 0, 0); continue; }
    const [x, y] = frame.place(h.direction);
    uCtHub.push(x, y, h.megatower ? h.foot : 0, h.megatower ? h.tower : 0); uCtHubB.push(h.basin, (h.id >>> 8) / 16777216, 0, 0);
  }
  // The trenches along the sector's edges, where a hub stands at each end (districts.js's trenchAt).
  const trenches = [];
  for (let k = 0; k < 4; k++) {
    const a = perCorner[k], b = perCorner[(k + 1) % 4];
    if (!a || !b) continue;
    const t = trenchOf(corners[k], corners[(k + 1) % 4], g);
    trenches.push({ a: frame.place(a.direction), b: frame.place(b.direction), ...t });
  }
  for (let k = 0; k < TRENCH_SLOTS; k++) {
    const t = trenches[k];
    if (!t) { uCtTrench.push(0, 0, 0, 0); uCtTrenchW.push(0, 0, 0, 0); continue; }
    uCtTrench.push(...t.a, ...t.b); uCtTrenchW.push(t.half, t.depth, (t.id >>> 8) / 16777216, 0);
  }
  return { hubs, trenches, frame, uniforms: { uCtHub, uCtHubB, uCtTrench, uCtTrenchW } };
}

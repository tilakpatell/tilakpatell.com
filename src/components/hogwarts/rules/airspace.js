// What a broom meets in the air (the owner’s “fly throughout the grounds”):
// the castle’s parts as solids with heights, so you go round a tower or
// over it, between two of them, along a curtain wall and down onto its walk;
// the grounds’ landmarks stood up to a height each (the Willow, the hut, the
// pitch’s stands); the edge’s wind; and where on a flat top a figure can
// stand once off the broom. Pure: the castle’s plan (world/castle/plan.js’s
// PLAN) and the landmarks’ outlines come in as data, the ground as a
// function; rules/flight.js flies through what comes out.
//
//   EDGE: { soft, hard } (rules/flight.js’s edge: the wind from soft, never past hard)
//   TALL: a landmark’s height over its ground, by its collider’s id
//   castleSolids(plan, { floor, ground }) → [solid] (rules/flight.js’s shape)
//   landmarkSolids(colliders, ground) → [solid]
//   roofAt(solids, x, z, y) → the flat top under a point near height y (a
//     wall walk, a battlemented roof), or null: what a figure off the broom stands on
//   clearOf(solids, p, r) → whether a sphere of r round p touches none of them

import { HALF } from './places';

export const EDGE = { soft: HALF + 100, hard: HALF + 300 };

// (hand: what the grounds’ landmarks stand to, metres over their ground)
export const TALL = { willow: 14, hut: 8, stand: 19, 'changing-rooms': 5, stone: 4.5, pumpkin: 1, paddock: 1.5, bench: 1, tentacula: 2.5 };
const TALL_ELSE = 6;
const PARAPET = 1.1; // m: a battlement’s parapet over the roof it guards
const WALK = 1.8; // m: the narrowest top a figure stands on

const box = (id, at, w, d, turn, y1, extra = {}) => ({ id, x: at[0], z: at[1], w, d, turn: turn ?? 0, y0: -Infinity, y1, ...extra });
const circle = (id, at, r, y1, extra = {}) => ({ id, x: at[0], z: at[1], r, y0: -Infinity, y1, ...extra });

export function castleSolids(plan, { floor = 44, ground = () => 0 } = {}) {
  const out = [];
  for (const p of plan) {
    const base = p.base ?? floor;
    if (p.kind === 'tower') {
      const r = p.r + (p.stage?.out ?? 0) + 0.3;
      const roof = p.roof ?? 'cone';
      // (a battlement alone is a flat lead roof inside its parapet; a cone over it or alone is a spire)
      if (roof === 'battlement') out.push(circle(p.id, p.at, r, base + p.h, { flat: true }));
      else out.push(circle(p.id, p.at, r, base + p.h, { cone: p.cone?.h ?? p.r * (roof === 'both' ? 2.4 : 2.6) }));
    } else if (p.kind === 'square') {
      const d = p.d ?? p.w;
      const roof = p.roof ?? 'pyramid';
      const top = base + p.h;
      if (roof === 'battlement') out.push(box(p.id, p.at, p.w, d, p.turn, top, { flat: true }));
      else if (roof === 'gable') out.push(box(p.id, p.at, p.w, d, p.turn, top, { cone: p.ridge ?? d * 0.55 }));
      else out.push(box(p.id, p.at, p.w, d, p.turn, top, { cone: p.spire ?? p.w * (roof === 'both' ? 0.8 : 1.1) }));
      if (p.turrets) {
        const c = Math.cos(p.turn ?? 0);
        const s = Math.sin(p.turn ?? 0);
        for (const [u, v] of [
          [1, 1],
          [-1, 1],
          [1, -1],
          [-1, -1],
        ])
          out.push(circle(`${p.id}:turret`, [p.at[0] + ((u * p.w) / 2) * c + ((v * d) / 2) * s, p.at[1] - ((u * p.w) / 2) * s + ((v * d) / 2) * c], (p.turrets.r ?? 2.4) + 0.3, base + (p.turrets.h ?? p.h + 6), { cone: p.turrets.cone ?? 8 }));
      }
    } else if (p.kind === 'hall') out.push(box(p.id, p.at, p.len + 3, p.w + 3, p.turn, base + p.h, { cone: p.roof?.h ?? p.w }));
    else if (p.kind === 'wall') {
      const L = Math.hypot(p.to[0] - p.from[0], p.to[1] - p.from[1]);
      const thick = p.thick ?? 2.2;
      const turn = Math.atan2(p.to[0] - p.from[0], p.to[1] - p.from[1]) - Math.PI / 2;
      // (a curtain wall’s top is its wall walk, behind its merlons; a terrace’s low wall is only a wall)
      out.push(box(p.id, [(p.from[0] + p.to[0]) / 2, (p.from[1] + p.to[1]) / 2], L, thick, turn, base + p.h, thick >= WALK ? { flat: true } : {}));
    } else if (p.kind === 'porch') out.push(box(p.id, p.at, 3, p.w + 6, p.turn, base + p.h, { cone: 3 }));
    else if (p.kind === 'gatehouse') {
      const c = Math.cos(p.turn ?? 0);
      const s = Math.sin(p.turn ?? 0);
      for (const side of [1, -1]) {
        const u = side * ((p.gap ?? 5) / 2 + 2.6);
        out.push(circle(`${p.id}:tower`, [p.at[0] + u * c, p.at[1] - u * s], 3.1, base + p.h + 2, { cone: 5 }));
      }
      // (over the arch: the gate itself is a way through, low and slow)
      out.push({ ...box(`${p.id}:arch`, p.at, (p.gap ?? 5) + 1, 4, p.turn, base + p.h, { flat: true }), y0: base + (p.arch ?? 8) });
    } else if (p.kind === 'boathouse') out.push(box(p.id, p.at, p.len, p.w, p.turn, base + p.h, { cone: 4 }));
    else if (p.kind === 'glasshouse') out.push(box(p.id, p.at, p.len, p.w, p.turn, ground(p.at[0], p.at[1]) + 4, { cone: 2.5 }));
    else if (p.kind === 'fountain') out.push(circle(p.id, p.at, (p.r ?? 4) + 0.2, base + 2));
  }
  return out;
}

export function landmarkSolids(colliders = [], ground = () => 0) {
  return colliders.map((c) => {
    const top = ground(c.at[0], c.at[1]) + (TALL[c.id] ?? TALL_ELSE);
    return c.kind === 'box' ? box(c.id, c.at, c.w, c.d, c.turn, top) : circle(c.id, c.at, c.r, top);
  });
}

// (whether x, z is inside a solid’s outline, `inset` metres in from its edge, the outline
// narrowed by `k` up a cone)
function inside(s, x, z, inset = 0, k = 1) {
  if (s.r != null) return Math.hypot(x - s.x, z - s.z) <= s.r * k - inset;
  const c = Math.cos(s.turn ?? 0);
  const sn = Math.sin(s.turn ?? 0);
  const dx = x - s.x;
  const dz = z - s.z;
  return Math.abs(dx * c - dz * sn) <= (s.w / 2) * k - inset && Math.abs(dx * sn + dz * c) <= (s.d / 2) * k - inset;
}

export function roofAt(solids, x, z, y, { above = 1.2, below = 2 } = {}) {
  let best = null;
  for (const s of solids) {
    if (!s.flat || s.y1 > y + above || s.y1 < y - below) continue;
    // (a step in from the parapet, so you never stand in it)
    if (!inside(s, x, z, s.r != null ? PARAPET * 0.5 : 0.3)) continue;
    if (best == null || s.y1 > best) best = s.y1;
  }
  return best;
}

export function clearOf(solids, [x, y, z], r = 0) {
  for (const s of solids) {
    const top = (s.y1 ?? Infinity) + (s.cone ?? 0);
    if (y + r < (s.y0 ?? -Infinity) || y - r > top) continue;
    // (up a cone, its outline where the sphere’s foot is)
    const k = s.cone && y - r > s.y1 ? Math.max(0, 1 - (y - r - s.y1) / s.cone) : 1;
    if (inside(s, x, z, -r, k)) return false;
  }
  return true;
}

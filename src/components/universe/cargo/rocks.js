// Where ore breaks off: the rocks of a field (things/layout.js's fieldRocks, the
// ones drawers.js draws, at the size it draws them) and a lone rock or ice
// shard of the lattice (its solid, solidOf's), each a sphere the ship can
// mine at with E, and chip with its guns where it's drawn (a narrow test, rockShape.js's). Pure (no three.js).
//
// ROCKS: { reach: how near a rock's skin the ship must be to mine it with E (map units),
//   hits: bolts that break a piece off, cool: seconds a broken rock rests before it can be
//   chipped again, range: how far round the ship rocks are looked at for a shot, shown: a
//   field's rocks looked at when the tier's count isn't given (the low tier's: the first n are the
//   same on every tier) }
// fieldRocksAt(row, n) → [{ k, at, r, drawn, turn }]: a field's rocks in the world (cached by the row's id): r the
//   ball E mines at, drawn the radius drawers.js draws it at, turn its own row (x, y, z, shape: rockShape.js's fieldTurn)
// nearestRock(rocks, ship) → { k, at, r, gap } | null: the rock whose skin is nearest
// rayHit(rocks, from, to, narrow?) → { k, at, r, point, normal, t } | null: the first rock a shot's way meets. Given
//   `narrow` (rock, from, u, far) → { t, normal } | null, a rock's ball is its `out` (its lumps' furthest), and a shot
//   through it hits only where `narrow` meets its drawn face (rockShape.js's shapeHit)
// faceOf(rock, toward) → { at, out }: the point on a rock's skin facing `toward` and the way out of it

import { fieldRocks } from '../things/layout';

export const ROCKS = Object.freeze({ reach: 22, hits: 3, cool: 1.2, range: 600, shown: 48 });
const SCALE = 1 / 60; // (drawers.js: a rock's radius is r × size / 60)
const BODY = 0.9; // (the rock's mesh is lumpy: a shot that grazes its outline still meets rock)

const cache = new Map();
export function fieldRocksAt(row, n = ROCKS.shown) {
  n = Number.isFinite(n) && n > 0 ? Math.floor(n) : ROCKS.shown;
  const key = `${row.id}|${n}|${row.at.join(',')}`;
  let out = cache.get(key);
  if (!out) {
    const k = row.size * SCALE;
    out = fieldRocks(row, n).map((r, i) => ({ k: i, at: [row.at[0] + r.x, row.at[1] + r.y, row.at[2] + r.z], r: r.r * k * BODY, drawn: r.r * k, turn: { x: r.x, y: r.y, z: r.z, shape: r.shape } }));
    if (cache.size > 32) cache.delete(cache.keys().next().value);
    cache.set(key, out);
  }
  return out;
}

export function nearestRock(rocks, ship) {
  let best = null;
  for (const r of rocks) {
    const gap = Math.hypot(r.at[0] - ship[0], r.at[1] - ship[1], r.at[2] - ship[2]) - r.r;
    if (!best || gap < best.gap) best = { ...r, gap };
  }
  return best;
}

export function rayHit(rocks, from, to, narrow = null) {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const L = Math.hypot(d[0], d[1], d[2]);
  if (!(L > 0)) return null;
  const u = [d[0] / L, d[1] / L, d[2] / L];
  let best = null;
  for (const r of rocks) {
    const R = narrow ? (r.out ?? r.r) : r.r;
    const m = [from[0] - r.at[0], from[1] - r.at[1], from[2] - r.at[2]];
    const b = m[0] * u[0] + m[1] * u[1] + m[2] * u[2];
    const c = m[0] * m[0] + m[1] * m[1] + m[2] * m[2] - R * R;
    if (c > 0 && b > 0) continue;
    const disc = b * b - c;
    if (disc < 0) continue;
    const t = Math.max(0, -b - Math.sqrt(disc));
    if (t > L || (best && t >= best.t)) continue;
    if (narrow) {
      // (through its outer ball: where the shot meets the rock as it's drawn, if it does, short of the one met first)
      const h = narrow(r, from, u, best ? Math.min(L, best.t) : L);
      if (!h) continue;
      best = { ...r, point: [from[0] + u[0] * h.t, from[1] + u[1] * h.t, from[2] + u[2] * h.t], normal: h.normal, t: h.t };
      continue;
    }
    const point = [from[0] + u[0] * t, from[1] + u[1] * t, from[2] + u[2] * t];
    const n = [point[0] - r.at[0], point[1] - r.at[1], point[2] - r.at[2]];
    const nl = Math.hypot(n[0], n[1], n[2]) || 1;
    best = { ...r, point, normal: [n[0] / nl, n[1] / nl, n[2] / nl], t };
  }
  return best;
}

export function faceOf(rock, toward) {
  const v = [toward[0] - rock.at[0], toward[1] - rock.at[1], toward[2] - rock.at[2]];
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  const out = [v[0] / l, v[1] / l, v[2] / l];
  return { at: [rock.at[0] + out[0] * rock.r, rock.at[1] + out[1] * rock.r, rock.at[2] + out[2] * rock.r], out };
}

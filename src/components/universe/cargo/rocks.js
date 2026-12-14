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
// meetRock(r, from, u, L, far, narrow) → { t, normal } | null: one rock against a shot, nearer(t, i, best), asHit(…)
// rayHit(rocks, from, to, narrow?) → { k, at, r, point, normal, t, i } | null: the first rock a shot's way meets, every
//   rock tried (the oracle rockGrid.js's gridHit is held to; the guns use the grid). On a tie, the first in the list. Given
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

// (one rock against a shot from `from`, unit way `u`, `L` long: where it meets it, no further than `far`, or null.
// Through its ball (its `out`, given a narrow test, where the shot is then met as the rock is drawn), else at its
// ball. The one rayHit and rockGrid.js's gridHit both use, so they can't differ on a rock)
export function meetRock(r, from, u, L, far, narrow) {
  const R = narrow ? (r.out ?? r.r) : r.r;
  const m0 = from[0] - r.at[0];
  const m1 = from[1] - r.at[1];
  const m2 = from[2] - r.at[2];
  const b = m0 * u[0] + m1 * u[1] + m2 * u[2];
  const c = m0 * m0 + m1 * m1 + m2 * m2 - R * R;
  if (c > 0 && b > 0) return null;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = Math.max(0, -b - Math.sqrt(disc));
  if (t > far) return null;
  if (narrow) {
    const h = narrow(r, from, u, far);
    return h && h.t <= far ? { t: h.t, normal: h.normal } : null;
  }
  const n0 = from[0] + u[0] * t - r.at[0];
  const n1 = from[1] + u[1] * t - r.at[1];
  const n2 = from[2] + u[2] * t - r.at[2];
  const nl = Math.hypot(n0, n1, n2) || 1;
  return { t, normal: [n0 / nl, n1 / nl, n2 / nl] };
}

// (the nearer of two meetings: the shorter way, and on a tie the rock first in the list)
export const nearer = (t, i, best) => !best || t < best.t || (t === best.t && i < best.i);

export const asHit = (r, i, h, from, u) => ({ ...r, point: [from[0] + u[0] * h.t, from[1] + u[1] * h.t, from[2] + u[2] * h.t], normal: h.normal, t: h.t, i });

// (every rock tried: the plain way, and the oracle rockGrid.js's gridHit is held to)
export function rayHit(rocks, from, to, narrow = null) {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const L = Math.hypot(d[0], d[1], d[2]);
  if (!(L > 0)) return null;
  const u = [d[0] / L, d[1] / L, d[2] / L];
  let best = null;
  for (let i = 0; i < rocks.length; i++) {
    const h = meetRock(rocks[i], from, u, L, best ? best.t : L, narrow);
    if (h && nearer(h.t, i, best)) best = asHit(rocks[i], i, h, from, u);
  }
  return best;
}

export function faceOf(rock, toward) {
  const v = [toward[0] - rock.at[0], toward[1] - rock.at[1], toward[2] - rock.at[2]];
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  const out = [v[0] / l, v[1] / l, v[2] / l];
  return { at: [rock.at[0] + out[0] * rock.r, rock.at[1] + out[1] * rock.r, rock.at[2] + out[2] * rock.r], out };
}

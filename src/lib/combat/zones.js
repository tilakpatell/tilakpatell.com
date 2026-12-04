// Where on a fighter a bolt landed, and what that does to it. A hit on a
// hull comes back with its point in the ship’s own unit frame (hulls.js’s
// `local`: nose +z); read against the hull’s box, that point is on one of
// four parts, and each part answers differently, so shooting a ship’s engine
// is not shooting its wing:
// - cockpit: the middle of the front, a narrow mark. A hit there is worth
//   `crit` times the bolt (the reticle says so).
// - engine: the back of it, about the middle. The ship limps: `limp` seconds
//   at `slow` of its speed, so it can be caught.
// - wing: far off the middle to one side. It is thrown off its line: `kick`
//   units a second away from the bolt, and rocked.
// - body: the rest. The bolt, and no more.
// A graze (a bolt that passed a hair off the plating: hulls.js’s grazeHit)
// lands on a part but is never a cockpit hit: that one is earned.
//
// The part is a way of weighing a hit, as a material is in the 2017 game’s
// grid (lib/combat/damage.js): a row a zone, no special case in the caller.
//
//   ZONES: each part’s row { damage, crit?, limp?, slow?, kick? }
//   zoneOf(hull, local, graze = false) → 'cockpit' | 'engine' | 'wing' | 'body'
//   zoneHit(hull, hit, damage) → { zone, damage, crit, limp, slow, kick }:
//     a hulls.js hit (or null: no hull, the body’s row) weighed
// Pure: no three.js, no DOM.

import { boxOf } from './hulls';

export const ZONES = {
  cockpit: { damage: 2, crit: true },
  engine: { damage: 1, limp: 3.5, slow: 0.6 },
  wing: { damage: 1, kick: 5 },
  body: { damage: 1 },
};

// the parts’ bounds, as shares of the hull’s box: along it from the tail (0)
// to the nose (1), and out from its middle line (0) to its side (1)
export const ZONE_BOUNDS = {
  cockpit: { from: 0.55, within: 0.3 }, // the front, near the middle line
  engine: { until: 0.24, within: 0.62 }, // the back, short of the wingtips
  wing: { beyond: 0.55 }, // out toward a tip
};

const boxes = new WeakMap(); // hull → its box (read once)
function boxFor(hull) {
  let b = boxes.get(hull);
  if (b === undefined) {
    b = boxOf(hull);
    boxes.set(hull, b);
  }
  return b;
}

export function zoneOf(hull, local, graze = false) {
  const b = hull && local ? boxFor(hull) : null;
  if (!b) return 'body';
  const long = b[5] - b[2];
  const wide = Math.max(b[3] - b[0], 1e-6) / 2;
  const along = long > 1e-6 ? (local[2] - b[2]) / long : 0.5;
  const out = Math.abs(local[0] - (b[0] + b[3]) / 2) / wide;
  const { cockpit, engine, wing } = ZONE_BOUNDS;
  if (!graze && along >= cockpit.from && out <= cockpit.within) return 'cockpit';
  if (along <= engine.until && out <= engine.within) return 'engine';
  if (out >= wing.beyond) return 'wing';
  return 'body';
}

export function zoneHit(hull, hit, damage) {
  const zone = hit ? zoneOf(hull, hit.local, Boolean(hit.graze)) : 'body';
  const row = ZONES[zone];
  return { zone, damage: damage * row.damage, crit: Boolean(row.crit), limp: row.limp ?? 0, slow: row.slow ?? 1, kick: row.kick ?? 0 };
}

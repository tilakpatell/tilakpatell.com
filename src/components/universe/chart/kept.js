// The chart's turn and tilt, kept between openings and visits: the map still
// opens close in on the ship (decisions/2026-11-30-the-nav-map-is-a-star-chart.md,
// “The map opens close in on the ship”: marks.js's navOpen), but turned and
// tilted as it was last left, “Look straight down” too. Where it looked and how
// far out it was are not kept: that would be the owner's to change. Pure; the
// page keeps it in `local` under KEPT_KEY (NavMap.jsx).
//
// KEPT_KEY: the stored key
// keptTurn(view) → { yaw, pitch } to keep, or null for no view
// parseKept(value) → { yaw, pitch } from whatever was stored, or null for anything else
// withTurn(open, kept) → the open view turned and tilted as kept (wrapped and held to
//   the view's own tilt, projection.js's createView), or `open` as it is with none

import { createView } from './projection';

export const KEPT_KEY = 'tp-universe-chart';

export const keptTurn = (view) => (view && Number.isFinite(view.yaw) && Number.isFinite(view.pitch) ? { yaw: view.yaw, pitch: view.pitch } : null);

export function parseKept(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const { yaw, pitch } = value;
  return Number.isFinite(yaw) && Number.isFinite(pitch) ? { yaw, pitch } : null;
}

export function withTurn(open, kept) {
  const k = parseKept(kept);
  if (!open || !k) return open;
  return createView({ ...open, yaw: k.yaw, pitch: k.pitch });
}

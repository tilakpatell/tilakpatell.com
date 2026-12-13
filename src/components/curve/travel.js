// Getting about the Curve: Rick's portal gun, not hyperspace. A portal is
// shot open ahead of the nose, opens, holds a while and shuts; a ship flown
// through its middle while it's open enough comes out beside the place it
// was opened on, on that place's day side, the Curve's sun behind it and a
// little to one side, its nose on the place (as universe/gunPortal.js shows
// a world on the map). Pure; the opening's curve is proved never to jump in
// proofs/Proofs/Curve.lean.
//
// PORTAL: its timings (seconds), how far ahead it opens (at least `near`, a
//   lead of `lead` seconds at the ship's speed, at most `far`), its radius
//   and how far out of its rim it still takes a ship (`catch`, in radii), as
//   universe/gunPortal.js's GUN has them for the same ship; and how far off
//   a place it lets you out (`shown`, in the place's radii)
// openPortal(ship, to, now) → { to, at: [x, y, z], normal: [x, y, z], heading, born }
//   (a portal may also carry `held`, seconds it holds open in place of
//   PORTAL.held, Infinity for good; and `clear`, false while the ship it let
//   out is still in its mouth: it takes nothing till then. The portal home
//   the rift leaves behind has both: curve/emergeOut.js)
// portalOpen(portal, now) → 0 … 1; portalGone(portal, now) → bool
// throughPortal(a, b, portal, now) → bool (the step a → b went through it)
// arrival(place, sun) → { x, y, z, heading }

import { headingTo, noseOf } from '../universe/ship';
import { smooth } from './rules';
import { SUN } from './places';

export const PORTAL = Object.freeze({ open: 0.45, held: 8.6, shut: 0.35, near: 6, lead: 1.6, far: 420, r: 1.1, catch: 1.3, shown: 5 });
const HALF = 0.5; // how open a portal has to be to take a ship
const SIDE = 0.6; // how far round from the sun's side it lets you out (radians)
const LEVEL = 0.35; // and how much of its height that keeps: nearer level with the place

export function openPortal(ship, to, now) {
  const n = noseOf(ship);
  const d = Math.min(PORTAL.far, Math.max(PORTAL.near, Math.abs(ship.speed || 0) * PORTAL.lead));
  return { to, at: [ship.x + n[0] * d, ship.y + n[1] * d, ship.z + n[2] * d], normal: n, heading: ship.heading, born: now };
}

const heldOf = (portal) => portal.held ?? PORTAL.held;

export function portalOpen(portal, now) {
  const age = now - portal.born;
  const held = heldOf(portal);
  if (age <= held) return smooth(age / PORTAL.open);
  return 1 - smooth((age - held) / PORTAL.shut);
}
export const portalGone = (portal, now) => now - portal.born > heldOf(portal) + PORTAL.shut;

export function throughPortal(a, b, portal, now) {
  if (!a || !b || portal.clear === false || portalOpen(portal, now) < HALF) return false;
  const [cx, cy, cz] = portal.at;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const l2 = dx * dx + dy * dy + dz * dz;
  const k = l2 > 1e-12 ? Math.max(0, Math.min(1, ((cx - a.x) * dx + (cy - a.y) * dy + (cz - a.z) * dz) / l2)) : 1;
  return Math.hypot(a.x + dx * k - cx, a.y + dy * k - cy, a.z + dz * k - cz) < PORTAL.r * PORTAL.catch;
}

// The home portal draws along the cruiser’s nose when its open mouth is a
// short flight straight ahead. Use the same swept catch as the crossing, so
// turning aside releases it and portals to places are still flown by hand.
export function homePull(ship, portal, now) {
  if (portal?.to !== 'home') return false;
  const [x, y, z] = noseOf(ship);
  const ahead = { x: ship.x + x * PORTAL.near, y: ship.y + y * PORTAL.near, z: ship.z + z * PORTAL.near };
  return throughPortal(ship, ahead, portal, now);
}

const unit = (v) => {
  const l = Math.hypot(...v) || 1;
  return v.map((c) => c / l);
};

export function arrival(place, sun = SUN.at) {
  const u = unit(sun.map((v, i) => v - place.at[i]));
  // (a side at right angles to the sun's way, level: round the sun's way by SIDE)
  const flat = Math.hypot(u[0], u[2]);
  const s = flat > 1e-6 ? [-u[2] / flat, 0, u[0] / flat] : [1, 0, 0];
  const turned = u.map((v, i) => v * Math.cos(SIDE) + s[i] * Math.sin(SIDE));
  const d = unit([turned[0], turned[1] * LEVEL, turned[2]]);
  const k = PORTAL.shown * place.r;
  const x = place.at[0] + d[0] * k;
  const y = place.at[1] + d[1] * k;
  const z = place.at[2] + d[2] * k;
  return { x, y, z, heading: headingTo(place.at[0] - x, place.at[2] - z) };
}

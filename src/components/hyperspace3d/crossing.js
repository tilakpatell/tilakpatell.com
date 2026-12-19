// The great portals’ crossings, as numbers: what the jump’s overlay draws in
// place of hyperspace when the ship goes through one of the four doors
// between the universe and the two universes inside it (scene.js draws
// them, crossingGate.js and crossingRift.js are their pictures). Pure, so
// it’s tested in Node, and its maths proved (proofs/Proofs/Crossing.lean).
//
//   gate      the Star Wars gate, into a galaxy far, far away
//   gatehome  the gate home, in Home’s gold, out of it to the map
//   rift      the Curve Rift, into the Central Finite Curve
//   rifthome  Rick’s portal home, out of the Curve to the map
//
// Each is on the jump’s own timeline (timeline.js’s T), so a page that asks
// for one meets the same moments as any jump: the page changes under it at
// its peak, it holds at HOLD_AT while the next page is made, and its way out
// begins at T.tunnel. What happens between them is the portal’s:
//
//   the pull   (from the join to T.jump) the mouth, centred as the map’s shot
//              leaves it, swells past the corners: the camera is hauled in
//              after the ship, which is a spark in the eye at first and is
//              caught up with by the flash’s time
//   inside     (T.jump on, held while the next page is made) the portal’s
//              own inside, the ship riding it, and the traffic coming out
//              through it past the camera the other way
//   out        (T.tunnel to END, longer than hyperspace’s: the arrival is
//              the show) the portal’s own arrival, opening onto the page

import { HOLD_AT, T, clamp, ease } from './timeline';

export const CROSSINGS = Object.freeze(['gate', 'gatehome', 'rift', 'rifthome']);
export const isCrossing = (look) => CROSSINGS.includes(look);
// which universe’s art it is drawn in: the films’ light, or the show’s flat colour and ink
export const sideOf = (look) => (look === 'rift' || look === 'rifthome' ? 'rickmorty' : 'starwars');
// going in (the far side is a universe of its own) or coming home
export const homeward = (look) => look === 'gatehome' || look === 'rifthome';

// Where a crossing the map has framed joins its timeline: the shot has the
// mouth open and in the middle of the screen as the ship goes into its eye
// (universe/portalShot.js), so the overlay takes it up as the mouth begins
// to swell, coming up over the map’s own mouth in JOIN_IN ms.
export const CROSS_JOIN = T.drift;
export const JOIN_IN = 160;
// the way out, ms: from T.tunnel to END
export const OUT = 1100;
export const END = T.tunnel + OUT;
// The mouth as the page leaves it at the join, per crossing: its radius in
// half-heights of the view (of its width where that’s the narrower: on a
// tablet held upright the shot fits the narrower), where its eye is off the
// screen’s middle (`eye`, half-heights, x right and y up), and whether the
// ship is a spark in that eye by then (`spark`: the map’s shot watched it go
// in) or still before the camera, a page’s chase view right behind it (where
// the ride sees it too: chasePlace, below).
// Measured on the dev server at 16:9 (2026-12-10). The map’s shot fits the
// portal’s whole frame (portalShot.js), the gate’s beam reach and the
// shimmer round the Rift, so its mouth is less than the frame: the gate’s
// swirl a little under half the height, a little below the middle, the
// Rift’s goo two thirds (an upright oval, 0.86 as wide as it’s high:
// crossingRift.js draws it so). Going home, the Curve’s chase view has
// Rick’s portal past the top and bottom of the screen (curve/portalDraw.js,
// which crossingRift.js draws it as), and the galaxy’s gate home is a glare
// round the ship with no edge to meet, so its mouth opens from the middle.
export const MOUTH = Object.freeze({
  gate: Object.freeze({ shot: 0.72, eye: Object.freeze([0, -0.01]), spark: true }),
  gatehome: Object.freeze({ shot: 0.6, eye: Object.freeze([0, 0]), spark: false }),
  rift: Object.freeze({ shot: 0.66, eye: Object.freeze([0.02, 0]), spark: true }),
  rifthome: Object.freeze({ shot: 1.5, eye: Object.freeze([0, -0.05]), spark: false }),
});
// (a look’s, or a mouth of its own: frameOf’s, below)
const mouthOf = (look) => (look && typeof look === 'object' ? look : (MOUTH[look] ?? MOUTH.gate));
const narrow = (aspect) => Math.min(1, Math.max(aspect, 1e-3));
// (MOUTH’s are measured at 16:9 and fitted to a narrower screen as the map’s shot is; a frame handed over is this screen’s own)
const fitOf = (m, aspect) => (m.fit === false ? 1 : narrow(aspect));
export const shotOf = (aspect, look) => mouthOf(look).shot * fitOf(mouthOf(look), aspect);

// The mouth a page hands over (lib/jumpShip.js’s `portal.frame`: the Curve’s,
// curve/portalDraw.js’s onScreen), for `look`: where its portal shows, its
// middle (`at`) and its own x and y out to its edge as the screen has them
// (`x`, `y`, half-heights), which a disc at a slant has as an ellipse and
// one seen from behind mirrored. The mouth is taken up there exactly: its
// eye at the middle, its size the narrower half-axis (so the mouth’s circle
// is inside it), and `inv` the screen into the portal’s own frame, in
// mouths (rows: q = inv · p / mouth, its edge at |q| 1 as the join comes).
// null for a frame that isn’t one, and the look’s own measured MOUTH then.
export function frameOf(look, frame) {
  const { at, x, y } = frame ?? {};
  const n = [at, x, y].flatMap((v) => (Array.isArray(v) && v.length === 2 ? v : [NaN]));
  if (n.length !== 6 || !n.every(Number.isFinite)) return null;
  const det = x[0] * y[1] - y[0] * x[1];
  if (!(Math.abs(det) > 1e-6)) return null;
  // the smaller of the two half-axes: [x y]’s smaller singular value
  const sq = x[0] ** 2 + x[1] ** 2 + y[0] ** 2 + y[1] ** 2;
  const minor = Math.sqrt(Math.max(0, (sq - Math.sqrt(Math.max(0, sq * sq - 4 * det * det))) / 2));
  const k = minor / det;
  return Object.freeze({ ...mouthOf(look), shot: minor, eye: Object.freeze([...at]), fit: false, inv: Object.freeze([y[1] * k, -y[0] * k, -x[1] * k, x[0] * k]) });
}
// how far past the view’s corners the mouth has swollen when the page changes under it
export const COVER_PAST = 1.12;
// the pull’s zoom: how it gathers (the share of the pull, to this power, is the share of the zoom’s logarithm)
export const PULL_POW = 1.7;
// the ship, from a spark in the eye to its ride place: how far ahead it starts and ends, in ride units
// (rideShip.js’s place is 2.6 ahead), and the share of the screen it crosses to its place on the way
export const SHIP_FAR = 160;
export const SHIP_NEAR = 2.6;

// half the overlay camera’s height at one unit ahead (scene.js’s FOV, 60°):
// a share of the screen’s half-height, as far off as a thing is
export const EYE_TAN = Math.tan(Math.PI / 6);

// half-heights from the view’s middle to its corner
export const cornerOf = (aspect) => Math.hypot(Math.max(aspect, 1e-3), 1);

// a little past full, then back: a mouth opening (jumps/timing.js’s settle)
const settle = (k) => Math.max(0, 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2);

// The mouth’s radius, ms along the jump, in half-heights: opening in the
// middle (a crossing played from the start: no shot framed it), then the
// pull’s zoom, exponential so it feels like being drawn in, from the shot’s
// size to COVER_PAST of the corners at T.jump, and on past them after (a
// mouth handed over already past them only ever grows from there).
export function mouthAt(ms, aspect, look) {
  const cover = Math.max(cornerOf(aspect) * COVER_PAST, shotOf(aspect, look));
  const shot = shotOf(aspect, look);
  if (ms < T.drift) return shot * settle(clamp(ms / T.drift));
  if (ms <= T.jump) return shot * (cover / shot) ** (clamp((ms - T.drift) / (T.jump - T.drift)) ** PULL_POW);
  return cover * (1 + (ms - T.jump) / 120) ** 2;
}

// Where the mouth’s eye is off the screen’s middle, ms along: where the
// map’s shot has it at the join (MOUTH’s `eye`), come into the middle as
// the pull gathers, there by T.jump. Only where the map framed it (`from`
// its join); a crossing played from its start opens in the middle.
export function eyeAt(ms, look, aspect = 16 / 9, from = 0) {
  if (!(from > 0)) return [0, 0];
  const k = 1 - ease(clamp((ms - Math.max(from, T.drift)) / Math.max(1, T.jump - Math.max(from, T.drift))));
  const m = mouthOf(look);
  const [x, y] = m.eye;
  return [x * fitOf(m, aspect) * k, y * fitOf(m, aspect) * k];
}

// How much of the page’s own portal shows through the crossing’s goo, ms
// along: where the page has dived into its portal (universe/portalShot.js’s
// DIVE), handing over a mouth already past the corners at the join, all of
// it, the map’s goo filling the view, till the goo gulps open from the eye
// (T.jump), and none SEE ms on, before the flash, where the page changes
// under it; elsewhere none (the owner, 2026-12-10: “Why even need a overlay
// portal for Rick and Morty jsut use the map one”).
export const SEE = 140;
export const seeAt = (ms, aspect, look, from = 0) =>
  from > 0 && shotOf(aspect, look) - Math.hypot(...mouthOf(look).eye) >= cornerOf(aspect) * COVER_PAST ? 1 - ease(clamp((ms - T.jump) / SEE)) : 0;

// Whether the page is under the crossing, ms along it: the mouth past every
// corner (from where its eye is), and none of the page’s own goo showing
// through it, till the way out begins. The page changes only under it.
export const crossCovered = (ms, aspect, look, from = 0) =>
  ms < T.tunnel && seeAt(ms, aspect, look, from) <= 0 && mouthAt(ms, aspect, look) - Math.hypot(...eyeAt(ms, look, aspect, from)) >= cornerOf(aspect);

// How far the overlay has come up over the map’s own mouth (from the join on)
export const joinIn = (ms, from = 0) => (from > 0 ? clamp((ms - from) / JOIN_IN) : 1);

// The ship caught up with, ms along: from a spark in the eye (`depth`
// SHIP_FAR, in the middle of the screen) to its ride place (SHIP_NEAR,
// `side` 1: where a chase camera has it, rideShip.js) by the flash. Its depth
// comes in by the logarithm, so it grows on the screen as steadily as the
// mouth; `side` is the share of the way across the screen to its place. Only
// where the map framed the ship going into the eye (`from` its join, and
// MOUTH’s `spark`). On the ways home the page’s chase view had the ship
// before the camera, and the ride sees it with that view’s own lens, as far
// off and as big (chasePlace): it is at its place from the first frame, as a
// crossing played from its start has it, the portal opening ahead of it and
// the camera both.
export function chaseAt(ms, from = 0, look = 'gate') {
  const m = mouthOf(look);
  if (!(from > 0) || !m.spark) return { k: 1, side: 1, depth: SHIP_NEAR };
  const start = Math.max(from, T.drift);
  const k = clamp((ms - start) / Math.max(1, T.flash - start));
  const e = ease(k);
  return { k, side: e, depth: SHIP_FAR * (SHIP_NEAR / SHIP_FAR) ** e };
}
// Where on the screen the ship comes from, ms along (half-heights, x right
// and y up): the mouth’s eye for a spark, the middle where nothing framed it
// (rideShip.js leads it there by chaseAt’s 1 − side).
export function shipFrom(ms, look, aspect = 16 / 9, from = 0) {
  const m = mouthOf(look);
  return from > 0 && m.spark ? eyeAt(ms, look, aspect, from) : [0, 0];
}
// The chase camera every page that a crossing leaves flies by (universe/
// flight.js’s CHASE and FOV; the galaxy and the Curve fly by the same): its
// lens, and how it sits on the ship, in the page’s own units. It looks at a
// point `ahead` of the ship and `up` above it, `dist` back, tilted `tilt`
// down: at an easy cruise’s distance (its least, 1.1, and a quarter of the
// boost’s 0.04 on).
export const CHASE_VIEW = Object.freeze({ fov: 34, ahead: 0.15, up: 0.068, dist: 1.12, tilt: 0.035 });
// Where that camera has its ship (rideShip.js’s place through a portal): how
// far ahead (`depth`, the page’s units) and how far below the view’s middle
// (`y`, the same units; `eye`, half-heights of the screen), its nose turned
// up toward the camera’s level by `pitch`, as a camera looking down on it sees.
export function chasePlace(view = CHASE_VIEW) {
  const c = Math.cos(view.tilt);
  const n = Math.sin(view.tilt);
  const depth = view.dist + view.up * n - view.ahead * c;
  const y = -(view.up * c + view.ahead * n);
  return { fov: view.fov, depth, y, eye: y / depth / Math.tan((view.fov * Math.PI) / 360), pitch: view.tilt };
}
// The way out, 0 … 1, ms along
export const outAt = (ms) => clamp((ms - T.tunnel) / OUT);
// The ride ship’s way on, where the page plays the end (lib/emerge.js): from
// the hold’s end it shoots on ahead into the light and is gone just after the
// way out opens, so it is never seen beside the page’s own ship coming out of
// its portal (a ship held through the gate’s drop out of hyperspace stays: reversion.js). 0 … 1, ms along
export const LEAVE = Object.freeze({ from: HOLD_AT, gone: T.tunnel + 150 });
export const leaveAt = (ms) => clamp((ms - LEAVE.from) / (LEAVE.gone - LEAVE.from));

// The traffic: ships coming out through the portal toward the camera and
// past it, the other way from the ship (the owner, 2026-12-10: “when in the
// portal the star destroyers exit and ships come out of it and same with
// rick and morty”). `kind` its model (crossingTraffic.js’s TRAFFIC_MODELS),
// `at` seconds into the pull it’s first seen, far off in the eye (the pull
// starts at T.drift, or the map’s join), `pass` the seconds till it’s past
// the camera, `x` and `y` its lane where it passes (ride units: the ship
// rides 2.6 ahead, 0.4 low), `len` its length, `roll` how it’s banked,
// `spin` how fast it turns about its own up (a saucer’s, rad/s). The plan
// comes round again `every` seconds while the inside is held for the next
// page, so a long load still has ships through it. From the pull to the way
// out is 3.7 s at the least (the ride’s hold): the Star Destroyer is over
// you by then.
export const FAR = 420;
export const TRAFFIC = Object.freeze({
  gate: {
    every: 4.8,
    ships: [
      { kind: 'destroyer', at: 0.85, pass: 2.9, x: 4.2, y: 7.5, len: 38, roll: 0.08, spin: 0 },
      { kind: 'corvette', at: 1.05, pass: 2.1, x: -6.2, y: 2.6, len: 6, roll: -0.25, spin: 0 },
      { kind: 'xwing', at: 1.6, pass: 1.3, x: 2.4, y: -1.9, len: 0.9, roll: 0.4, spin: 0 },
      { kind: 'xwing', at: 1.72, pass: 1.3, x: 3.5, y: -1.2, len: 0.9, roll: 0.4, spin: 0 },
    ],
  },
  gatehome: {
    every: 4.8,
    ships: [
      { kind: 'destroyer', at: 0.85, pass: 2.9, x: -5, y: -6.5, len: 34, roll: -0.12, spin: 0 },
      { kind: 'interceptor', at: 1.2, pass: 1.3, x: 2.6, y: 1.3, len: 0.8, roll: -0.5, spin: 0 },
      { kind: 'interceptor', at: 1.3, pass: 1.3, x: 3.4, y: 0.7, len: 0.8, roll: -0.5, spin: 0 },
      { kind: 'corvette', at: 1.6, pass: 2.0, x: 6.4, y: 3.2, len: 6, roll: 0.2, spin: 0 },
    ],
  },
  rift: {
    every: 4.2,
    ships: [
      { kind: 'saucer', at: 0.3, pass: 1.9, x: 2.6, y: 1.6, len: 1.6, roll: 0.3, spin: 0.9 },
      { kind: 'saucer', at: 0.9, pass: 1.7, x: -3.4, y: 2.4, len: 1.4, roll: -0.4, spin: -1.3 },
      { kind: 'saucer', at: 1.6, pass: 2.1, x: 3.8, y: -2.2, len: 1.8, roll: -0.2, spin: 0.7 },
      { kind: 'saucer', at: 2.4, pass: 1.6, x: -1.8, y: 3.4, len: 1.3, roll: 0.5, spin: -1.6 },
    ],
  },
  rifthome: {
    every: 4.2,
    ships: [
      { kind: 'saucer', at: 0.4, pass: 1.8, x: -2.8, y: 2.0, len: 1.5, roll: -0.3, spin: -1.1 },
      { kind: 'saucer', at: 1.1, pass: 2.0, x: 3.2, y: 2.8, len: 1.7, roll: 0.35, spin: 0.8 },
      { kind: 'saucer', at: 1.9, pass: 1.7, x: 2.0, y: -2.6, len: 1.4, roll: 0.2, spin: 1.4 },
    ],
  },
});

// each kind’s body across and up, as shares of its length (a Star
// Destroyer’s wedge is long and flat, a saucer as wide as it is long), for
// the lanes to keep clear of the ship riding and of the lens
export const BODY = Object.freeze({ destroyer: [0.6, 0.22], corvette: [0.32, 0.3], xwing: [0.9, 0.4], interceptor: [0.8, 0.6], saucer: [1, 0.42] });
// how clear a lane passes something at (x, y) with `room` to spare: over 1 is clear
export function clearOf(ship, x, y, room) {
  const [w, h] = BODY[ship.kind] ?? [1, 1];
  return ((ship.x - x) / ((ship.len * w) / 2 + room)) ** 2 + ((ship.y - y) / ((ship.len * h) / 2 + room)) ** 2;
}

// the kinds of model a crossing’s traffic wants
export const kindsOf = (look) => [...new Set((TRAFFIC[look]?.ships ?? []).map((s) => s.kind))];

// how far along its pass a ship is (0 far in the eye, 1 past the camera),
// `s` seconds into the pull, on its latest time round; null when it isn’t
// on its way (not yet come, or past and not yet round again)
export function passOf(ship, s, every) {
  if (!(s >= ship.at)) return null;
  const n = every > 0 ? Math.floor((s - ship.at) / every) : 0;
  const u = (s - ship.at - n * every) / ship.pass;
  return u >= 0 && u <= 1 ? u : null;
}

// Where a ship is, along its pass `u`: straight down its lane from FAR ahead
// to past the camera (its tail behind the lens), at one speed, as a ship
// going about its business does; `fade` brings it out of the eye’s light
// over its first tenth, so nothing pops in.
export function placeOf(ship, u) {
  const z = -FAR + (FAR + ship.len + 4) * u;
  return { x: ship.x, y: ship.y, z, fade: clamp(u / 0.1) };
}

// Every ship of a crossing on its way `s` seconds into the pull: [{ i, ship, u, x, y, z, fade }]
export function trafficAt(look, s) {
  const plan = TRAFFIC[look];
  if (!plan || !(s >= 0)) return [];
  const out = [];
  plan.ships.forEach((ship, i) => {
    const u = passOf(ship, s, plan.every);
    if (u !== null) out.push({ i, ship, u, ...placeOf(ship, u) });
  });
  return out;
}

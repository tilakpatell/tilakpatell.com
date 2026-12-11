// The framing shot at the two great portals: while the Maelstrom’s pull has
// the ship locked on, or the Curve Rift has it in its grab (pull.js), the
// camera stands back far enough to keep the whole portal in view. It stands
// behind the ship on the line out from the portal’s middle through it, a
// little to one side and above, and looks at the middle: the portal centred,
// the ship low and to one side in front of it. Further out than the portal
// fits, it rides along behind the ship; nearer, it stops where the portal
// just fits, and the ship flies on into the mouth alone. Its sidestep grows
// with how far ahead the ship is (up to SHOT.slide of the fit), so the ship
// keeps its place low and to the left, and is seen running in from there to
// the eye rather than lost against it. Pure numbers,
// tested in Node and proved in Lean (proofs/Proofs/PortalShot.lean);
// portalShotScene.js puts the camera there.
//
// The haul into the mouth is pull.js’s, on the two numbers here: the speed
// it wants `d` from the middle (haulTarget), and the speed it has, come
// round toward that over `settle` seconds (toward), so the ship never lurches.
//
// fitDistance(radius, fov, aspect, margin) → how far from a round mouth of
//   `radius` the camera stands for it to fit the narrower of the view’s two
//   angles (`fov` the vertical, in degrees; `aspect` width over height),
//   with `margin` to spare (1: edge to edge)
// standOff(fit, d, back) → how far from the portal the camera stands, the ship `d` from it
// shotEye({ at, out, d, fit, aspect, back, side, lift }) → { eye, look }, [x, y, z] each:
//   `out` the unit way from the portal’s middle toward the camera’s side;
//   `side` and `lift` its sidestep, right and up, as shares of how far ahead
//   of it the ship is (on a tall screen less to the side, so the ship stays in it)
// toward(v, target, dt, settle) → v come round toward target, over dt
// turnToward(a, b, dt, rate) → angle a turned toward b the short way round, at most `rate` a second
// haulTarget(d, { park, glide, dip, dive }) → the speed the haul wants `d` from the middle:
//   `glide` out past `park`, then from `dip` at the park up to `dive` at the middle
// wellEye({ at, ship, o, stop, back, lift }) → { eye, look }: in the gate's gravity well (pull.js's
//   WELL), the camera rides `back` behind the ship on the line out from the gate's middle through
//   it and `lift` above that line, looking at the middle: the eye dead ahead, the ship below it
//   by less than atan(lift / back) however it swirls, the gate's rim and the sky turning round
//   the eye as the ship goes round (`o`, the well's axis: the line once the ship is on the middle).
//   It comes no nearer the middle than `stop` (SHOT.ride.stop of the fit), and the ship dives on
//   into the eye alone, so the camera's never inside the mouth, where all there is to see is blue
// diveStop(lip, fov, aspect, past) → how near a portal's middle the camera stops diving into it
//   (DIVE): its lip `past` of the way out past the screen's corner, its goo all there is to see
// diveEye(from, at, stop, x) → the eye x (0 … 1) of the way down the dive from `from` to `stop`
//   from `at`, on the line between: in by the same share of the way left each moment (the log of
//   the distance, eased), so it's sucked in rather than flown; and never back out, if it's nearer
//
// The dive is the Curve Rift's crossing's way in (the owner, 2026-12-10: “Why even need a overlay
// portal for Rick and Morty jsut use the map one”): the ship gone into its goo, the camera rushes
// in after it till the map's own portal fills the view, and the page's crossing takes over from
// inside it, its own goo over the whole view (hyperspace3d/crossing.js's frameOf, handed the lip
// where it shows: sectorPortals.js's onScreen)

export const SHOT = Object.freeze({
  margin: 1.18, // the portal’s radius, with this share to spare round it
  back: 2.6, // how far behind the ship the camera rides (the chase view’s is about 1.1 to 1.5)
  side: 0.25, // and off to its right, a share of how far ahead the ship is (so it sits left of the middle)
  lift: 0.13, // and above (so it sits low)
  slide: 0.5, // the most ahead it steps aside for, a share of the fit
  blend: 1.2, // seconds from the chase view into the shot, and back if it ends without going through
  turn: 1.2, // radians a second at most the camera goes round the Rift after the ship
  hold: 6, // seconds the shot waits, parked, for the page’s jump to take over after the ship’s through
  ride: { back: 1.3, lift: 0.18, stop: 0.6 }, // in the gate’s gravity, how far behind the ship and above it the camera rides (the ship 8° under the middle, as the chase view has it: flight.js’s CHASE), and the share of the fit it stops at
});

// into the Rift's goo: seconds the dive takes (on the flight's clock), how far out past the screen's corner
// the lip is at its end (past the crossing's own cover, hyperspace3d/crossing.js's COVER_PAST, so its mouth
// opens as cover), and the most seconds of the wall's the crossing waits for it (its frames slow)
export const DIVE = Object.freeze({ secs: 0.55, past: 1.3, most: 3 });

const RAD = Math.PI / 180;

export const fitDistance = (radius, fov, aspect, margin = SHOT.margin) => (radius * margin) / (Math.tan((fov * RAD) / 2) * Math.min(1, aspect));

export const standOff = (fit, d, back = SHOT.back) => Math.max(fit, d + back);

export function wellEye({ at, ship, o, stop = 0, back = SHOT.ride.back, lift = SHOT.ride.lift }) {
  const to = [ship[0] - at[0], ship[1] - at[1], ship[2] - at[2]];
  const l = Math.hypot(to[0], to[1], to[2]);
  const n = l > 1e-6 ? [to[0] / l, to[1] / l, to[2] / l] : o;
  // (up, square to that line: the world's up less its share along it; on a line straight up or
  // down, any way square to it)
  let up = [-n[1] * n[0], 1 - n[1] * n[1], -n[1] * n[2]];
  const ul = Math.hypot(up[0], up[1], up[2]);
  up = ul > 1e-6 ? [up[0] / ul, up[1] / ul, up[2] / ul] : [1, 0, 0];
  const s = Math.max(stop, l + back);
  const eye = [0, 1, 2].map((i) => at[i] + n[i] * s + up[i] * lift);
  return { eye, look: [at[0], at[1], at[2]] };
}

export function shotEye({ at, out, d, fit, aspect = 1, back = SHOT.back, side = SHOT.side * Math.min(1, aspect), lift = SHOT.lift }) {
  const s = standOff(fit, d, back);
  const ahead = Math.min(s - d, fit * SHOT.slide); // (back, riding along; more once it's stopped)
  // (right, as the camera looking back along −out sees it: level, square to out)
  const flat = Math.hypot(out[0], out[2]);
  const right = flat > 1e-6 ? [out[2] / flat, 0, -out[0] / flat] : [1, 0, 0];
  const r = ahead * side;
  const eye = [at[0] + out[0] * s + right[0] * r, at[1] + out[1] * s + ahead * lift, at[2] + out[2] * s + right[2] * r];
  return { eye, look: [at[0], at[1], at[2]] };
}

export const toward = (v, target, dt, settle) => (settle > 0 ? v + (target - v) * (1 - Math.exp(-Math.max(0, dt) / settle)) : target);

export function turnToward(a, b, dt, rate) {
  const gap = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  const most = Math.max(0, rate * dt);
  return a + Math.max(-most, Math.min(most, gap));
}

const ease = (x) => x * x * (3 - 2 * x);

export function haulTarget(d, { park, glide, dip = glide, dive }) {
  if (d >= park) return glide;
  const x = Math.min(1, Math.max(0, 1 - d / park));
  return dip + (dive - dip) * ease(x);
}

export const diveStop = (lip, fov, aspect, past = DIVE.past) => lip / (Math.hypot(Math.max(aspect, 1e-6), 1) * past * Math.tan((fov * RAD) / 2));

export function diveEye(from, at, stop, x) {
  const to = [from[0] - at[0], from[1] - at[1], from[2] - at[2]];
  const d0 = Math.hypot(to[0], to[1], to[2]);
  if (d0 < 1e-6) return [from[0], from[1], from[2]];
  const d1 = Math.min(d0, Math.max(stop, 1e-6));
  const d = d0 * (d1 / d0) ** ease(Math.min(1, Math.max(0, x)));
  return [0, 1, 2].map((i) => at[i] + (to[i] / d0) * d);
}

// The framing shot at the two great portals: while the Maelstrom’s beam has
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
// wellAhead(a, rho, fov, aspect, share) → how far out along the gate's gravity well's axis to
//   stand back from, for a ship `a` along it and `rho` off it (pull.js's WELL) to be within
//   `share` of the narrower half-angle of the view's middle: as standOff's `d`, so the camera
//   backs off as the swirl widens and comes in again as it closes on the eye

export const SHOT = Object.freeze({
  margin: 1.18, // the portal’s radius, with this share to spare round it
  back: 2.6, // how far behind the ship the camera rides (the chase view’s is about 1.1 to 1.5)
  side: 0.25, // and off to its right, a share of how far ahead the ship is (so it sits left of the middle)
  lift: 0.13, // and above (so it sits low)
  slide: 0.5, // the most ahead it steps aside for, a share of the fit
  blend: 1.2, // seconds from the chase view into the shot, and back if it ends without going through
  turn: 1.2, // radians a second at most the camera goes round the Rift after the ship
  hold: 6, // seconds the shot waits, parked, for the page’s jump to take over after the ship’s through
  swirl: 0.7, // the share of the view’s narrower half-angle the ship’s swirl round the gate’s eye may take
});

const RAD = Math.PI / 180;

export const fitDistance = (radius, fov, aspect, margin = SHOT.margin) => (radius * margin) / (Math.tan((fov * RAD) / 2) * Math.min(1, aspect));

export const standOff = (fit, d, back = SHOT.back) => Math.max(fit, d + back);

export const wellAhead = (a, rho, fov, aspect, share = SHOT.swirl) => a + rho / (Math.tan((fov * RAD) / 2) * Math.min(1, aspect) * share);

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

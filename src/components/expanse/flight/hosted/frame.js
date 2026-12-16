// The frame Astra draws a hosted planet from, made from the site's camera
// (docs/superpowers/specs/2026-12-14-astra-draws-the-site-plays-design.md,
// part 2). Astra's own navigation builds it from a point on its unit sphere
// (src/astra/nav.js, `tick`'s last lines); here every field comes
// from where the flight's camera is on its chart instead, so Astra draws the
// very ground the ship flies over, from the very eye the visitor looks with.
//
// The chart is lib/land/flight/sphere.js's exponential map round the
// landing spot: chart (x, z) in metres is a direction on Astra's body, and
// chart y is metres over Astra's datum (lib/land/flight/hosted.js's field).
// A chart vector at the camera is carried to the camera's own spot by the
// rotation that walks the landing spot's up to it along their great circle,
// the same walk the chart makes, so nothing turns as the ship flies off.
//
// Pure: three's maths alone.
//
//   bodyAxes(chart, x, z) → { n, toBody(v), toChart(v) } (the direction under chart (x, z), and a chart
//     vector to Astra's body frame there and back)
//   hostedFrame({ chart, cam, fov, aspect, ground, o, basis, light }) → the fields of Astra's frame that
//     place it: { n, eye, pos, local, view, scale, clearance, up, day, shift }
//     cam: { at: [x, y, z] chart metres, right, up, back: its axes as chart vectors }; fov: the vertical
//     lens, degrees; ground: metres over the datum under the camera; o: Astra's world ({ pos, r } km);
//     basis: frame(o, day), body to space; light: lightVector(o, day), toward the star, in space
//   chartLight(chart, x, z, light, basis) → [x, y, z]: the star's direction as a chart vector at (x, z)
//   morningOf(o, at, { frame, update, light }) → the day (Astra's, in days) of the planet's first turn on
//     which the star stands 0.7 up over the direction `at` and climbing (frame(o, day), update(day) to put
//     its orbit there, light() toward its star in space: Astra's own, handed in). A turn whose star never
//     climbs that high (the spot's polar night or low winter sun) is passed over for the first season of
//     its year (o.period, days) whose star does, or else the one whose noon stands highest
//   dropAt(dx, dz, radius) → metres the true sphere falls under the chart's plane that far off

import { Matrix3, Matrix4, Vector2, Vector3 } from 'three';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// v turned by the rotation about the unit axis k through an angle with this cosine and sine
function turn(v, k, c, s) {
  const kv = cross(k, v);
  const d = dot(k, v) * (1 - c);
  return [v[0] * c + kv[0] * s + k[0] * d, v[1] * c + kv[1] * s + k[1] * d, v[2] * c + kv[2] * s + k[2] * d];
}

export function bodyAxes(chart, x, z) {
  const { up, east, north } = chart.frame;
  const n = chart.toDir(x, z);
  // (the walk from the spot to n: about up × n, through the angle between them)
  const k = cross(up, n);
  const s = Math.hypot(k[0], k[1], k[2]);
  const c = dot(up, n);
  const axis = s > 1e-15 ? [k[0] / s, k[1] / s, k[2] / s] : null;
  const there = (v) => (axis ? turn(v, axis, c, s) : v);
  const back = (v) => (axis ? turn(v, axis, c, -s) : v);
  return {
    n,
    // chart +x is east, +y up, −z north
    toBody: ([vx, vy, vz]) =>
      there([east[0] * vx + up[0] * vy - north[0] * vz, east[1] * vx + up[1] * vy - north[1] * vz, east[2] * vx + up[2] * vy - north[2] * vz]),
    toChart: (v) => {
      const w = back(v);
      return [dot(w, east), dot(w, up), -dot(w, north)];
    },
  };
}

const vec = (a) => new Vector3(a[0], a[1], a[2]);

export function hostedFrame({ chart, cam, fov, aspect, ground, o, basis, light }) {
  const R = chart.radius;
  const [x, y, z] = cam.at;
  const { n, toBody } = bodyAxes(chart, x, z);
  const toSpace = (v) => vec(toBody(v)).applyMatrix3(basis).normalize();
  // (nav.js: eye = n (1 + land + height) in radii, body frame; pos = o.pos + eye in space × o.r)
  const eye = vec(n).multiplyScalar(1 + y / R);
  const pos = o.pos.clone().addScaledVector(eye.clone().applyMatrix3(basis), o.r);
  const right = toSpace(cam.right);
  const screenUp = toSpace(cam.up);
  const dir = toSpace(cam.back).negate();
  const view = new Matrix3().setFromMatrix4(new Matrix4().makeBasis(right, screenUp, dir));
  const t = Math.tan((fov * Math.PI) / 360);
  const up = vec(n).applyMatrix3(basis);
  return {
    n,
    eye,
    pos,
    local: basis.clone().transpose(),
    view,
    scale: new Vector2(t * aspect, t),
    shift: 0,
    clearance: Math.max(0, y - ground) / R,
    up,
    day: clamp(up.dot(light) * 1.4 + 0.5, 0, 1),
  };
}

export function chartLight(chart, x, z, light, basis) {
  const b = light.clone().applyMatrix3(basis.clone().transpose()).normalize();
  return bodyAxes(chart, x, z).toChart([b.x, b.y, b.z]);
}

// (the chart is flat where the sphere is not: a thing dx, dz off is this much under the plane)
export const dropAt = (dx, dz, radius) => radius * (1 - Math.cos(Math.hypot(dx, dz) / radius));

export const MORNING = 0.7;
const SEASONS = 48; // (a year looked through at this many days, for a turn whose star climbs high enough)
const TURN = 24; // (and each of those turns at this many hours)
export function morningOf(o, at, { frame, update, light }, steps = 96) {
  const period = o.spin || 16; // (catalog.js's frame turns a generated world once in o.spin days)
  const up = vec(at);
  const height = (d) => {
    update(d);
    return up.clone().applyMatrix3(frame(o, d)).dot(light());
  };
  // (the highest the star stands over the spot in the turn that starts on day d)
  const noon = (d) => {
    let most = -Infinity;
    for (let j = 0; j < TURN; j++) most = Math.max(most, height(d + (j * period) / TURN));
    return most;
  };
  // (a year longer than its day has seasons: a turn with no morning in it is passed over for the year's
  // first that has one, or its highest noon where none does)
  let from = 0;
  if (o.period > period && noon(0) < MORNING) {
    let high = noon(0);
    for (let i = 1; i < SEASONS; i++) {
      const d = (i * o.period) / SEASONS;
      const h = noon(d);
      if (h >= MORNING) {
        from = d;
        break;
      }
      if (h > high) [from, high] = [d, h];
    }
  }
  let best = from, off = Infinity;
  for (let i = 0; i < steps; i++) {
    const d = from + (i * period) / steps;
    const h = height(d);
    const climbing = height(d + period / steps / 4) > h;
    const miss = Math.abs(h - MORNING) + (climbing ? 0 : 2);
    if (miss < off) [best, off] = [d, miss];
  }
  update(best);
  return best;
}

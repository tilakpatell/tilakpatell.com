// The light round a black hole, traced: the rules holeLens.js's shader
// follows, in plain numbers, so they're tested in Node. holeLens.js's GLSL
// is this, line for line; a change to one is a change to the other.
//
// Everything is in the hole's own radius (its horizon, rs = 1). A ray of
// light from the camera is followed backward, bending toward the hole as
// light does round a mass (the Schwarzschild orbit equation written as a
// pull, -1.5 h² x / r⁵, h the ray's turn about the hole: exact for the
// path's shape, and cheap): what falls in is the shadow, what crosses the
// disk's plane between its edges picks up its light, and what gets away
// shows the sky the way it leaves, bent.
//
// - SHADOW: how wide the shadow looks, in horizons (3√3/2: light passing
//   nearer than that is caught). blackHole.js's `r`, the shadow's radius, is
//   SHADOW horizons, so a hole's horizon is r / SHADOW.
// - INNER: where the disk starts, the last stable orbit (3 horizons).
// - wing(b, u): how far a straight ray at b from the hole is turned by it
//   from the nearest it comes (u = 0) out to u along it: the weak pull, out
//   past where the trace stops. bendPast(b, s): from s to forever.
// - stepOf(r): how far a step goes at r from the hole: a share of r, so the
//   far part of a ray takes few steps and the photon sphere many.
// - trace(x, v, { n, inner, outer, bound, steps, reach }) → { fate, hits, x,
//   v, path }: x the camera's place from the hole, v the way the ray goes
//   (a unit), n the disk's normal; bound, how far out the trace starts and
//   stops (out past it, wing() takes over); reach, how far along the ray
//   what's drawn at its pixel is (Infinity: the sky). fate: 'captured' (into
//   the shadow), 'escaped' (out past bound, going away), 'reached' (as far as
//   what's drawn there, in front of the rest), 'spent' (out of steps); hits
//   every crossing of the disk between its edges, { at, rho, v } in order.
// - TRACE, traceTake(d), traceDisk(r, disk): how far off a hole is traced,
//   in its shadows (all of it inside `near`, none past `far`: the meshes
//   draw it out there, and fade as the trace comes in), the most steps a ray
//   takes at each tier, and a hole's disk and bound in its shadows from its
//   shadow's radius and its disk's (blackHole.js's r and disk)
// - turnOf(x0, v0, end) → radians: the whole bend of an escaped ray, the
//   trace's and the weak pull's out past bound at both ends, as the shader
//   works it out.

export const SHADOW = (3 * Math.sqrt(3)) / 2;
export const INNER = 3;
export const STEP = Object.freeze({ share: 0.1, least: 0.025, most: 3 });

export const TRACE = Object.freeze({ near: 40, far: 60, steps: Object.freeze({ high: 160, mid: 120, low: 90 }) });
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const traceTake = (shadows) => 1 - smooth(TRACE.near, TRACE.far, shadows);
export const traceDisk = (r, disk) => ({ inner: INNER / SHADOW, outer: disk / r, bound: Math.max((disk / r) * 1.15, 12) });

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.sqrt(dot(a, a));
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (a) => {
  const l = len(a);
  return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
};

export const wing = (b, u) => (u * (2 * u * u + 3 * b * b)) / (2 * b * (b * b + u * u) ** 1.5);
export const bendPast = (b, s) => 1 / b - wing(b, s);
export const stepOf = (r) => Math.min(STEP.most, Math.max(STEP.least, STEP.share * r));

export function trace(x0, v0, { n = [0, 1, 0], inner = INNER, outer = 20, bound = 30, steps = 200, reach = Infinity } = {}) {
  const hits = [];
  const s = dot(x0, v0);
  const b = len(add(x0, v0, -s));
  if (len(x0) < 1.02) return { fate: 'captured', hits, x: x0, v: v0, path: 0 };
  let tIn = 0;
  if (len(x0) > bound) {
    if (b >= bound || s > 0) return { fate: 'escaped', hits, x: x0, v: v0, path: 0 };
    tIn = -s - Math.sqrt(bound * bound - b * b);
    if (reach < tIn) return { fate: 'reached', hits, x: x0, v: v0, path: 0 };
  }
  let x = add(x0, v0, tIn);
  let v = [...v0];
  let path = tIn;
  const h = cross(x, v);
  const h2 = dot(h, h);
  let yPrev = dot(x, n);
  const pull = (p) => {
    const q2 = dot(p, p);
    return (-1.5 * h2) / (q2 * q2 * Math.sqrt(q2));
  };
  let a = pull(x);
  for (let i = 0; i < steps; i++) {
    const r = len(x);
    if (r < 1 || (r < 1.5 && dot(x, v) < 0)) return { fate: 'captured', hits, x, v, path };
    if (r > bound && dot(x, v) > 0) return { fate: 'escaped', hits, x, v, path };
    // (a kick, a drift and a kick: the leapfrog keeps an orbit near the photon sphere true at a tenth of the steps)
    const dl = stepOf(r);
    const dt = dl / len(v);
    v = add(v, x, a * dt * 0.5);
    const xn = add(x, v, dt);
    a = pull(xn);
    v = add(v, xn, a * dt * 0.5);
    path += dl;
    if (path > reach) return { fate: 'reached', hits, x, v, path };
    const y = dot(xn, n);
    if (y * yPrev < 0) {
      const f = yPrev / (yPrev - y);
      const at = add(x, add(xn, x, -1), f);
      const rho = len(at);
      if (rho > inner && rho < outer) hits.push({ at, rho, v: unit(v) });
    }
    yPrev = y;
    x = xn;
  }
  return { fate: 'spent', hits, x, v, path };
}

// the whole turn of a ray that got away (the shader's `sky` is looked up the way this leaves it)
export function turnOf(x0, v0, end, bound) {
  const s = dot(x0, v0);
  const b = len(add(x0, v0, -s));
  const angle = (d) => Math.acos(Math.max(-1, Math.min(1, dot(v0, d))));
  // missed it: the weak pull alone
  if (len(x0) > bound && (b >= bound || s > 0)) return angle(unit(add(v0, unit(add(x0, v0, -s)), -bendPast(b, s))));
  let d = unit(end.v);
  let a = 0;
  // (out past bound on the camera's side, the way in: the weak pull from the camera to the bound)
  if (len(x0) > bound) a += wing(b, -Math.sqrt(bound * bound - b * b)) - wing(b, s);
  // and from the bound out to forever, the way out
  const se = dot(end.x, d);
  const out = add(end.x, d, -se);
  const be = len(out);
  if (be > 1e-6) d = unit(add(d, unit(out), -(a + bendPast(be, se))));
  return angle(d);
}

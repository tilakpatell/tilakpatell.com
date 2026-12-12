// Smooth flight for an entry cutscene’s clips: a few waypoints in, a clip’s keyframes out in
// ./shot.js’s shape, so a world’s shots say where the ship and the camera pass and when, and the
// motion between is a curve, not straight runs with a corner at every key. Pure, no three.js.
//
// The way through the waypoints is a cubic Hermite curve in time. A waypoint’s velocity is its
// own `v` where given (where two clips meet, so the motion runs on across the seam; 0 to stop),
// else the slope through its two neighbours, or at an end the one that leaves the curve’s second
// derivative 0 there. It is sampled every `step` seconds, and at each waypoint, into linear keys.
//
// The ship’s attitude comes from its motion: its nose along its way (heading), raised or dipped
// as it climbs or dives (pitch, PITCH_SHARE of the climb’s angle), leaning into its turns (bank,
// BANK_SHARE of a coordinated turn’s at its speed and rate of turn, eased over BANK_EASE seconds
// either side: the curve’s turning jumps where its pieces meet at a waypoint, and a ship does not
// roll in a frame), its throttle from its speed;
// slower than HOVER (m/s) it keeps its nose and holds level, more as it slows, and wholly under
// DRIFT, a hover’s sway.
// A waypoint may pin any of the four, and the motion’s own value is eased into the pinned within
// `pin` seconds either side (the nearest pin wins); between two pins no more than 2 × `pin` apart,
// the first is eased into the second. Where two clips meet, pin all four on both,
// so the clips share the pose exactly.
//
// Exports:
//   flown(points, { step, pin }) → ship keys; points: [{ t, at, v?, heading?, pitch?, bank?, throttle? }]
//   framed(points, { step }) → camera keys; points: [{ t, at, look, fov, v?, lookV? }]
//   curveAt(points, t, field?, vField?) → { p, v, a }: the curve through points[i][field] at t,
//     its velocity and its acceleration (field 'at' and vField 'v' by default)
//   PITCH_SHARE, BANK_SHARE, BANK_MOST, BANK_EASE, PITCH_MOST, HOVER, DRIFT

export const PITCH_SHARE = 0.8;
export const PITCH_MOST = 0.6;
export const BANK_SHARE = 0.7;
export const BANK_MOST = 0.75;
export const BANK_EASE = 0.4; // (s: the spread of the bank’s easing, a Gaussian’s)
export const HOVER = 3;
export const DRIFT = 0.5;
const G = 9.8;
const SAME = 1e-6;

const diff = (a, b, k = 1) => a.map((x, i) => (x - b[i]) * k);
const clamp = (x, most) => Math.min(most, Math.max(-most, x));
const smooth = (k) => k * k * (3 - 2 * k);
const lerp = (a, b, k) => (k >= 1 ? b : a + (b - a) * k);

// each waypoint’s velocity along `field`: its own, else through its neighbours, else at an end
// the one that leaves the curve straight there
function slopes(points, field, vField) {
  const n = points.length;
  const p = points.map((q) => q[field]);
  const t = points.map((q) => q.t);
  const m = points.map((q, i) => {
    if (q[vField]) return q[vField];
    if (i === 0 || i === n - 1) return null;
    return diff(p[i + 1], p[i - 1], 1 / (t[i + 1] - t[i - 1]));
  });
  const end = (i, j) => {
    const h = t[j] - t[i];
    const chord = diff(p[j], p[i], 3 / h);
    const other = m[j] ?? diff(p[j], p[i], 1 / h);
    return i < j ? diff(chord, other, 0.5) : diff(diff(p[i], p[j], 3 / -h), other, 0.5);
  };
  if (n >= 2) {
    if (!m[0]) m[0] = end(0, 1);
    if (!m[n - 1]) m[n - 1] = end(n - 1, n - 2);
  }
  return m.map((v, i) => v ?? p[i].map(() => 0));
}

function hermite(points, slope, field, t) {
  const n = points.length;
  if (t <= points[0].t) return { p: points[0][field], v: slope[0], a: slope[0].map(() => 0) };
  if (t >= points[n - 1].t) return { p: points[n - 1][field], v: slope[n - 1], a: slope[n - 1].map(() => 0) };
  let i = 0;
  while (points[i + 1].t < t) i++;
  const [a, b] = [points[i], points[i + 1]];
  const h = b.t - a.t;
  const s = (t - a.t) / h;
  const [s2, s3] = [s * s, s * s * s];
  const [ma, mb] = [slope[i], slope[i + 1]];
  const mix = (c00, c10, c01, c11, k) => a[field].map((x, j) => (c00 * x + c10 * h * ma[j] + c01 * b[field][j] + c11 * h * mb[j]) * k);
  return {
    p: mix(2 * s3 - 3 * s2 + 1, s3 - 2 * s2 + s, -2 * s3 + 3 * s2, s3 - s2, 1),
    v: mix(6 * s2 - 6 * s, 3 * s2 - 4 * s + 1, -6 * s2 + 6 * s, 3 * s2 - 2 * s, 1 / h),
    a: mix(12 * s - 6, 6 * s - 4, -12 * s + 6, 6 * s - 2, 1 / (h * h)),
  };
}

export function curveAt(points, t, field = 'at', vField = 'v') {
  return hermite(points, slopes(points, field, vField), field, t);
}

// the times a curve is sampled at: every step, and every waypoint’s own
function times(points, step) {
  const [t0, t1] = [points[0].t, points[points.length - 1].t];
  const all = [...points.map((q) => q.t)];
  for (let t = t0 + step; t < t1 - SAME; t += step) all.push(Math.round(t * 1e6) / 1e6);
  return [...new Set(all)].sort((x, y) => x - y).filter((t, i, s) => i === 0 || t - s[i - 1] > SAME);
}

// the pinned value at t, and how far it is eased in (1 on the waypoint): between two pins no more
// than 2 × `pin` seconds apart, the one eased into the other; else the nearest within `pin` seconds
function pinned(points, key, t, pin) {
  const pins = points.filter((q) => q[key] != null);
  const after = pins.findIndex((q) => q.t >= t);
  if (after > 0) {
    const [a, b] = [pins[after - 1], pins[after]];
    if (b.t - a.t <= 2 * pin + SAME) return { value: lerp(a[key], b[key], smooth((t - a.t) / (b.t - a.t))), k: 1 };
  }
  let best = null;
  for (const q of points) {
    if (q[key] == null) continue;
    const d = Math.abs(q.t - t);
    if (d < pin && (!best || d < best.d)) best = { d, value: q[key] };
  }
  return best ? { value: best.value, k: best.d < SAME ? 1 : smooth(1 - best.d / pin) } : null;
}

// the bank a coordinated turn at that speed and rate of turn would have, at each time, eased by a
// Gaussian of BANK_EASE seconds over the times either side
function banks(points, slope, ts) {
  const raw = ts.map((t) => {
    const { v, a } = hermite(points, slope, 'at', t);
    const flat = Math.hypot(v[0], v[2]);
    const speed = Math.hypot(v[0], v[1], v[2]);
    const turning = flat > 1e-3 ? (v[2] * a[0] - v[0] * a[2]) / (flat * flat) : 0;
    return clamp(BANK_SHARE * Math.atan((speed * turning) / G), BANK_MOST);
  });
  return ts.map((t) => {
    let [sum, weight] = [0, 0];
    ts.forEach((u, j) => {
      const d = (u - t) / BANK_EASE;
      if (Math.abs(d) > 3) return;
      const w = Math.exp(-0.5 * d * d);
      sum += w * raw[j];
      weight += w;
    });
    return sum / weight;
  });
}

export function flown(points, { step = 0.1, pin = 0.6 } = {}) {
  const slope = slopes(points, 'at', 'v');
  const ts = times(points, step);
  const bank = banks(points, slope, ts);
  let heading = points[0].heading ?? null;
  return ts.map((t, i) => {
    const { p, v } = hermite(points, slope, 'at', t);
    const flat = Math.hypot(v[0], v[2]);
    const speed = Math.hypot(v[0], v[1], v[2]);
    // the nose along the way, turning the short way from where it was; under HOVER it follows its
    // drift less and less, as a ship hanging in the air does not point where it sways
    const moving = smooth(Math.min(1, Math.max(0, (flat - DRIFT) / (HOVER - DRIFT))));
    if (flat > 1e-3) {
      const along = Math.atan2(-v[0], -v[2]);
      heading = heading == null ? along : heading + moving * Math.atan2(Math.sin(along - heading), Math.cos(along - heading));
    }
    const own = {
      heading: heading ?? 0,
      pitch: clamp(moving * PITCH_SHARE * Math.atan2(v[1], flat), PITCH_MOST),
      bank: bank[i],
      throttle: Math.min(1, 0.3 + speed / 25),
    };
    const pose = Object.fromEntries(
      Object.entries(own).map(([key, value]) => {
        const pinnedTo = pinned(points, key, t, pin);
        return [key, pinnedTo ? lerp(value, pinnedTo.value, pinnedTo.k) : value];
      }),
    );
    heading = pose.heading;
    return { t, at: p, ...pose, ...(i ? { ease: 'linear' } : {}) };
  });
}

export function framed(points, { step = 0.1 } = {}) {
  const at = slopes(points, 'at', 'v');
  const look = slopes(points, 'look', 'lookV');
  const fov = points.map((q) => ({ t: q.t, fov: [q.fov] }));
  const fovSlope = slopes(fov, 'fov', 'none');
  return times(points, step).map((t, i) => ({
    t,
    at: hermite(points, at, 'at', t).p,
    look: hermite(points, look, 'look', t).p,
    fov: hermite(fov, fovSlope, 'fov', t).p[0],
    ...(i ? { ease: 'linear' } : {}),
  }));
}

// The shots’ maths: what an entry cutscene’s clips are made of, turned into numbers. A clip is a
// pre-rendered film of a world with the visitor’s ship drawn live over it; its camera and its
// ship each follow keyframes, and this file says where each is at any time. The film script
// renders the camera from cameraAt, and the worker poses the ship from shipInCamera, so the two
// agree because they are the same maths. Pure, no React and no three.js: plain arrays, and
// quaternions by hand, so the thread’s Quaternion.set reads them as they are. Tested.
//
// A clip is { id, seconds, camera: Key[], ship: ShipKey[], fade?: [t, a][], burn?: [t, k][] }:
//   Key     = { t, at: [x, y, z], look: [x, y, z], fov, ease?, cut? }
//   ShipKey = { t, at: [x, y, z], heading, bank, pitch, throttle, ease? }
// Keys are in time order. The ease named on the later key of a pair is the one that segment
// uses: 'gently' (the default), 'linear', 'in' or 'out'. Angles are in radians, authored without
// wraps, so they are blended straight. A camera key with `cut: true` is a cut, not a move: the
// camera holds the earlier key’s pose until the cut key’s time, and is at the cut key from then on
// (the film hides it, as in steam; the ship’s keys have no cuts).
//
// Exports:
//   cameraAt(clip, t)            → { at, look, fov }
//   shipAt(clip, t)              → { at, heading, bank, pitch, throttle }   (the world’s frame)
//   shipInCamera(clip, t)        → { position: [x, y, z], quaternion: [x, y, z, w] }
//   shipFade(clip, t)            → 0 … 1 (1 with no fade keys)
//   burnAt(clip, t)              → 0 … 1 (0 with no burn keys)
// Times are held to [0, clip.seconds]. The camera looks down its own −z, as three’s does, and a
// heading of 0 points the ship’s nose down −z too.

// the same curve as universe/scene.js’s gently
const gently = (k) => k * k * (3 - 2 * k);

const EASES = {
  gently,
  linear: (k) => k,
  in: (k) => k * k,
  out: (k) => 1 - (1 - k) * (1 - k),
};

const lerp = (a, b, k) => a + (b - a) * k;
const lerp3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

const hold = (clip, t) => Math.min(Math.max(t, 0), clip.seconds);

// the pair of keys t lies between, and how far along it (eased); the ends are held
function segment(keys, t) {
  if (t <= keys[0].t) return [keys[0], keys[0], 0];
  const last = keys[keys.length - 1];
  if (t >= last.t) return [last, last, 0];
  let i = 1;
  while (keys[i].t < t) i++;
  const a = keys[i - 1];
  const b = keys[i];
  if (b.cut) return t >= b.t ? [b, b, 0] : [a, a, 0];
  const ease = EASES[b.ease] || gently;
  return [a, b, ease((t - a.t) / (b.t - a.t))];
}

export function cameraAt(clip, t) {
  const [a, b, k] = segment(clip.camera, hold(clip, t));
  return { at: lerp3(a.at, b.at, k), look: lerp3(a.look, b.look, k), fov: lerp(a.fov, b.fov, k) };
}

export function shipAt(clip, t) {
  const [a, b, k] = segment(clip.ship, hold(clip, t));
  return {
    at: lerp3(a.at, b.at, k),
    heading: lerp(a.heading, b.heading, k),
    bank: lerp(a.bank, b.bank, k),
    pitch: lerp(a.pitch, b.pitch, k),
    throttle: lerp(a.throttle, b.throttle, k),
  };
}

// a plain [t, value] track, blended linearly, held at its ends; `none` when it has no keys
function track(keys, t, none) {
  if (!keys || !keys.length) return none;
  if (t <= keys[0][0]) return keys[0][1];
  const last = keys[keys.length - 1];
  if (t >= last[0]) return last[1];
  let i = 1;
  while (keys[i][0] < t) i++;
  const [t0, v0] = keys[i - 1];
  const [t1, v1] = keys[i];
  return lerp(v0, v1, (t - t0) / (t1 - t0));
}

export const shipFade = (clip, t) => track(clip.fade, hold(clip, t), 1);
export const burnAt = (clip, t) => track(clip.burn, hold(clip, t), 0);

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => {
  const n = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};

// the camera’s axes in the world: right, up and back (its +z, away from what it looks at), the
// way three’s lookAt builds a camera. Looking straight up or down leaves “up” with no side to
// lean to, so the world’s −z stands in for it.
function cameraAxes(at, look) {
  const back = unit(sub(at, look));
  let right = cross([0, 1, 0], back);
  if (Math.hypot(right[0], right[1], right[2]) < 1e-6) right = cross([0, 0, -1], back);
  right = unit(right);
  return [right, cross(back, right), back];
}

// a rotation given by its columns, as [x, y, z, w]
function quatOfAxes([x, y, z]) {
  const tr = x[0] + y[1] + z[2];
  if (tr > 0) {
    const s = 2 * Math.sqrt(tr + 1);
    return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4];
  }
  if (x[0] > y[1] && x[0] > z[2]) {
    const s = 2 * Math.sqrt(1 + x[0] - y[1] - z[2]);
    return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s];
  }
  if (y[1] > z[2]) {
    const s = 2 * Math.sqrt(1 + y[1] - x[0] - z[2]);
    return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s];
  }
  const s = 2 * Math.sqrt(1 + z[2] - x[0] - y[1]);
  return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
}

// heading (yaw about +y), pitch (about x) and bank (roll about z), in three’s 'YXZ' order
function shipQuat(heading, pitch, bank) {
  const [c1, s1] = [Math.cos(pitch / 2), Math.sin(pitch / 2)];
  const [c2, s2] = [Math.cos(heading / 2), Math.sin(heading / 2)];
  const [c3, s3] = [Math.cos(bank / 2), Math.sin(bank / 2)];
  return [
    s1 * c2 * c3 + c1 * s2 * s3,
    c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 - s1 * s2 * c3,
    c1 * c2 * c3 + s1 * s2 * s3,
  ];
}

const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];

// The ship as the camera sees it: where it is in the camera’s own axes, and how it is turned
// against them. The call may carry an `aspect` as a third argument, so it reads like the
// renderer’s, but it is left out of the declaration: the ship’s place in the camera’s frame does
// not depend on it, since the renderer applies the field of view.
export function shipInCamera(clip, t) {
  const cam = cameraAt(clip, t);
  const ship = shipAt(clip, t);
  const axes = cameraAxes(cam.at, cam.look);
  const d = sub(ship.at, cam.at);
  const position = [dot(d, axes[0]), dot(d, axes[1]), dot(d, axes[2])];
  const [x, y, z, w] = quatOfAxes(axes);
  // the camera’s turn undone (its conjugate), then the ship’s turn
  const quaternion = qmul([-x, -y, -z, w], shipQuat(ship.heading, ship.pitch, ship.bank));
  return { position, quaternion };
}

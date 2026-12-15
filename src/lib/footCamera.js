// The camera on foot, the rules: one way the pointer moves the view wherever
// the visitor walks (the universe's planets, a generated planet after
// landing, a station's inside). The pointer turns whoever you play and
// tilts the view over their shoulder; the wheel pulls the view in, all the
// way to their own eyes, and out again; the view never goes through what is
// behind them; and how fast it turns, and whether up is down, are the
// visitor's own, kept for every place.
//
// FOOT_CAMERA: pitch (radians, the least and the most: under the horizon a
//   little, over the head a lot), rest (the pitch it starts at); home (metres
//   behind, as it starts), far (the most), step (metres a notch of the
//   wheel), first (nearer than this it is out of their eyes); margin (metres
//   kept off whatever is behind); sense (the least and the most of the
//   visitor's own factor)
// LOOK_SENSE, LOOK_INVERT: the localStorage keys
// lookPrefs(storage) → { sense, invert }: the visitor's, read warily
// keepLookPrefs(storage, { sense, invert }) → what was kept
// createFootCamera({ dist, pitch }) → { pitch, dist }
// turnCamera(cam, dx, dy, prefs) → the yaw to turn whoever you play by
//   (radians, + to the right), the camera's pitch moved by dy (+ looks down,
//   or up where inverted), both by the visitor's factor
// zoomCamera(cam, notches) → cam: + pulls out, − in; held within 0…far, and
//   set down at 0 once nearer than `first` (a view an arm's length behind a
//   head shows the inside of it), stepping out to `first` from there
// firstPerson(cam) → whether it is out of their eyes
// clearDist(want, free) → how far behind the view may stand: `want`, or
//   short of whatever is `free` metres behind (null or Infinity: nothing)
// padTurn(dx, dy) → [yaw, pitch]: a thumb's drag on the look pad (px), in
//   radians, as runtime/look.js's drag turns (PAD: radians a pixel)
// turned(f, n, yaw) → f turned about n by yaw, a unit vector (+ to the right,
//   as foot.js's walk turns)
//
// Pure: no three.js, no DOM.

export const FOOT_CAMERA = Object.freeze({
  pitch: Object.freeze([-0.35, 1.1]),
  rest: 0.22,
  home: 3.4,
  far: 7,
  step: 0.6,
  first: 1.2,
  margin: 0.3,
  sense: Object.freeze([0.25, 3]),
});
export const PAD = Object.freeze({ yaw: 0.0055, pitch: 0.0045 });
export const LOOK_SENSE = 'tp-look-sense';
export const LOOK_INVERT = 'tp-look-invert';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export function lookPrefs(storage = null) {
  let sense = 1;
  let invert = false;
  try {
    const s = Number(storage?.getItem(LOOK_SENSE));
    if (Number.isFinite(s) && s > 0) sense = clamp(s, ...FOOT_CAMERA.sense);
    invert = storage?.getItem(LOOK_INVERT) === '1';
  } catch {
    /* storage unavailable: the defaults */
  }
  return { sense, invert };
}

export function keepLookPrefs(storage, { sense = 1, invert = false } = {}) {
  const kept = { sense: clamp(Number.isFinite(sense) && sense > 0 ? sense : 1, ...FOOT_CAMERA.sense), invert: Boolean(invert) };
  try {
    storage?.setItem(LOOK_SENSE, String(kept.sense));
    storage?.setItem(LOOK_INVERT, kept.invert ? '1' : '0');
  } catch {
    /* storage unavailable: kept for this visit only */
  }
  return kept;
}

export const createFootCamera = ({ dist = FOOT_CAMERA.home, pitch = FOOT_CAMERA.rest } = {}) => ({ pitch: clamp(pitch, ...FOOT_CAMERA.pitch), dist: clamp(dist, 0, FOOT_CAMERA.far) });

export function turnCamera(cam, dx, dy, { sense = 1, invert = false } = {}) {
  cam.pitch = clamp(cam.pitch + (invert ? -dy : dy) * sense, ...FOOT_CAMERA.pitch);
  return dx * sense;
}

export function zoomCamera(cam, notches) {
  if (!notches) return cam;
  const from = cam.dist < FOOT_CAMERA.first ? (notches > 0 ? FOOT_CAMERA.first - FOOT_CAMERA.step : 0) : cam.dist;
  const next = clamp(from + notches * FOOT_CAMERA.step, 0, FOOT_CAMERA.far);
  cam.dist = next < FOOT_CAMERA.first ? (notches > 0 ? FOOT_CAMERA.first : 0) : next;
  return cam;
}

export const firstPerson = (cam) => cam.dist < FOOT_CAMERA.first;

export function clearDist(want, free = null) {
  if (free == null || !(free < Infinity)) return want;
  return Math.max(0, Math.min(want, free - FOOT_CAMERA.margin));
}

export const padTurn = (dx, dy) => [(dx || 0) * PAD.yaw, (dy || 0) * PAD.pitch];

export function turned(f, n, yaw) {
  // (Rodrigues, about n by −yaw: foot.js's walk turns to the right the same way round)
  const c = Math.cos(-yaw);
  const s = Math.sin(-yaw);
  const d = (n[0] * f[0] + n[1] * f[1] + n[2] * f[2]) * (1 - c);
  const x = f[0] * c + (n[1] * f[2] - n[2] * f[1]) * s + n[0] * d;
  const y = f[1] * c + (n[2] * f[0] - n[0] * f[2]) * s + n[1] * d;
  const z = f[2] * c + (n[0] * f[1] - n[1] * f[0]) * s + n[2] * d;
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

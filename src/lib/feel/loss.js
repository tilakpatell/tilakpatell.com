// The loss: your ship shot down. The camera lets go of the seat and holds on the wreck at 1.6 times the chase's
// distance, drifting slowly round it, and the fight's clock runs at half for 0.6 s (the table's `lost` row); no
// banner, no red (the combat UI's design, §5). From the chase's own picture at the moment of loss: the first frame is
// the chase's (its roll levelled), then it pulls back over LOSS.pull seconds onto the wreck. With motion reduced it is
// a cut: at the hold on the wreck from the first frame, still, and the clock not slowed. Pure: no three; a view is
// both maps' { target, quat, dist } (the camera `dist` back along the quaternion's look from `target`), read and
// written through their own methods, so the scene hands in its THREE objects.
//
//   LOSS: { reach, pull, drift } (times the chase's distance; seconds; radians a second round the wreck)
//   lossHold(view, { reduced }) → the hold, from the chase's view as it stands at the loss (copied: the chase's
//     record is the scene's to reuse)
//   lossAt(hold, age) → { dist, yaw, pitch, k }: k the pull's ease, 0 → 1 (1 from the first frame when reduced)
//   lossView(hold, age, wreck) → the view this frame (one record of the hold's own, filled in place)
//   lossSlow(settings) → { scale, ms }: the clock's slow for the loss (none with motion reduced)

import { feelOf } from './events.js';

export const LOSS = Object.freeze({ reach: 1.6, pull: 0.6, drift: 0.08 });

const NO_SLOW = Object.freeze({ scale: 1, ms: 0 });
const ease = (t) => 1 - (1 - t) ** 3;

// (a quaternion's turn about up and its tilt, as three's Euler 'YXZ' has them: the roll dropped)
function yawPitchOf(q) {
  const { x, y, z, w } = q;
  const m23 = 2 * (y * z - w * x);
  const m13 = 2 * (x * z + w * y);
  const m33 = 1 - 2 * (x * x + y * y);
  return { yaw: Math.atan2(m13, m33), pitch: Math.asin(Math.max(-1, Math.min(1, -m23))) };
}

export function lossHold(view, { reduced = false } = {}) {
  const from = Number.isFinite(view.dist) && view.dist > 0 ? view.dist : 1;
  const { yaw, pitch } = yawPitchOf(view.quat);
  return {
    from,
    dist: from * LOSS.reach,
    yaw,
    pitch,
    reduced: Boolean(reduced),
    start: view.target.clone(),
    view: { target: view.target.clone(), quat: view.quat.clone(), dist: from },
  };
}

export function lossAt(hold, age) {
  const t = hold.reduced ? 0 : Math.max(0, age || 0);
  const k = hold.reduced ? 1 : ease(Math.min(1, t / LOSS.pull));
  return { dist: hold.from + (hold.dist - hold.from) * k, yaw: hold.yaw + LOSS.drift * t, pitch: hold.pitch, k };
}

export function lossView(hold, age, wreck) {
  const { dist, yaw, pitch, k } = lossAt(hold, age);
  const v = hold.view;
  const s = hold.start;
  v.target.set(s.x + (wreck.x - s.x) * k, s.y + (wreck.y - s.y) * k, s.z + (wreck.z - s.z) * k);
  // (Euler 'YXZ' (pitch, yaw, 0) as a quaternion: the turn about up times the tilt)
  const cy = Math.cos(yaw / 2);
  const sy = Math.sin(yaw / 2);
  const cx = Math.cos(pitch / 2);
  const sx = Math.sin(pitch / 2);
  v.quat.set(cy * sx, sy * cx, -sy * sx, cy * cx);
  v.dist = dist;
  return v;
}

export const lossSlow = (settings = {}) => (settings.reduced ? NO_SLOW : feelOf('lost', 1, settings).slow);

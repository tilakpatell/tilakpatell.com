// When the Black Lake’s mirror is worth drawing (world/lake.js): the mirror
// is the whole of the grounds drawn a second time, upside down, and on the
// lawn with the castle in front of you and no water in sight it was a ninth
// of the frame for a picture nobody saw. So the water is known as a grid of
// points, the frame asks whether any of them is in view, and a tier may
// draw it only every other frame (a reflection a frame late under the
// water’s own ripple is not seen). Pure: the land comes in as a function,
// the view as its six planes.
//
//   waterPoints(heightAt, { x0, x1, z0, z1, step, level }) → Float32Array [x, z, x, z, …]
//     the grid’s points whose ground is under the water
//   waterSeen(points, planes, { level, margin }) → whether any is inside the
//     view (planes: six of { normal: { x, y, z }, constant }, a point inside
//     where normal · p + constant ≥ −margin on every one: THREE.Frustum’s)
//   EVERY: frames between two drawings of the mirror, a tier
//   cutFrom(was, now) → whether the eye has jumped since the mirror was drawn (was, now: { at: [x, y, z],
//     dir: [x, y, z] unit }; a cut, a teleport): the kept picture is another view's, so not fresh
//   mirrorDue(frame, tier, seen, fresh) → whether to draw it this frame
//     (fresh: the picture kept is the frame before’s or the one before that; false when the water has just come into view)

export const EVERY = { high: 2, ultra: 1 };

export function waterPoints(heightAt, { x0, x1, z0, z1, step = 40, level = 0 } = {}) {
  const out = [];
  for (let z = z0 + step / 2; z < z1; z += step)
    for (let x = x0 + step / 2; x < x1; x += step) if (heightAt(x, z) < level) out.push(x, z);
  return Float32Array.from(out);
}

export function waterSeen(points, planes, { level = 0, margin = 30 } = {}) {
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i];
    const z = points[i + 1];
    let inside = true;
    for (let k = 0; k < planes.length; k++) {
      const p = planes[k];
      if (p.normal.x * x + p.normal.y * level + p.normal.z * z + p.constant < -margin) {
        inside = false;
        break;
      }
    }
    if (inside) return true;
  }
  return false;
}

export function mirrorDue(frame, tier, seen, fresh = true) {
  if (!seen) return false;
  // (the water just come into view: the picture kept is another view’s, so it is drawn now whatever the count)
  if (!fresh) return true;
  return frame % (EVERY[tier] ?? 1) === 0;
}

// (more than CUT_M from where it was drawn, or turned more than CUT_TURN: a frame late at a cut on high,
// the water showed the last shot's reflection under the new one's sky for a frame)
export const CUT_M = 3;
export const CUT_TURN = 0.17; // radians, about ten degrees
export function cutFrom(was, now) {
  if (!was || !now) return true;
  const moved = Math.hypot(now.at[0] - was.at[0], now.at[1] - was.at[1], now.at[2] - was.at[2]);
  const dot = now.dir[0] * was.dir[0] + now.dir[1] * was.dir[1] + now.dir[2] * was.dir[2];
  return moved > CUT_M || dot < Math.cos(CUT_TURN);
}

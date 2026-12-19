// The arm's cast for a camera over the shoulder in a room too small to see
// everything from: soldier.js's `castArm`, answered against whatever the
// caller calls solid (a room's walls and its walked floor's edge, a closed
// door, a fitting too big to stand in) by a cluster of five rays rather than
// one, so a corner the middle ray slips past still holds the camera off it.
// Pure: no three.js; the solid is the caller's.
//
//   castCluster(solid, from, dir, len, { radius, step }) → dist | null
//     solid(x, y, z) → bool; from: the pivot; dir: a unit way out along the arm; len: how far
//     to look. Five rays (the middle one and four `radius` off it, square to the arm, right,
//     left, up and down) marched in `step`s: the least distance at which any of them goes from
//     free into solid, sharpened by halving, or null when none does. A ray that starts in the
//     solid (the walker against a wall, a corner ray already through it) has nothing to tell
//     and is passed over; the middle one starting there is a hit at 0.
//   clampHeight(y, floor, ceiling, { under, over }) → y: never nearer the floor than `under`,
//     nor the ceiling than `over` (a ceiling under the floor's margin leaves the floor's)
//   ARM_CAST: the defaults (radius 0.12 m, step 0.05 m, under 0.18 m, over 0.14 m)

export const ARM_CAST = Object.freeze({ radius: 0.12, step: 0.05, under: 0.18, over: 0.14 });

const fin = (v) => Number.isFinite(v);
// (halvings of the step that found the wall: 0.05 m to about 3 mm)
const SHARPEN = 4;

// the two ways square to the arm: its right over the ground, and the up square to both
function across(dir) {
  // (an arm straight up or down has no right over the ground: the x axis stands in)
  let rx = -dir[2], rz = dir[0];
  let l = Math.hypot(rx, rz);
  if (l < 1e-6) {
    rx = 1;
    rz = 0;
    l = 1;
  }
  const right = [rx / l, 0, rz / l];
  const up = [right[1] * dir[2] - right[2] * dir[1], right[2] * dir[0] - right[0] * dir[2], right[0] * dir[1] - right[1] * dir[0]];
  return { right, up };
}

const at = (o, d, s) => [o[0] + d[0] * s, o[1] + d[1] * s, o[2] + d[2] * s];
const inSolid = (solid, p) => Boolean(solid(p[0], p[1], p[2]));

// where one ray from `o` first goes from free into solid, within len, or null
function march(solid, o, dir, len, step) {
  let free = 0;
  for (let s = step; ; s += step) {
    const t = Math.min(s, len);
    if (inSolid(solid, at(o, dir, t))) {
      let lo = free, hi = t;
      for (let i = 0; i < SHARPEN; i++) {
        const mid = (lo + hi) / 2;
        if (inSolid(solid, at(o, dir, mid))) hi = mid;
        else lo = mid;
      }
      return lo;
    }
    free = t;
    if (t >= len) return null;
  }
}

export function castCluster(solid, from, dir, len, { radius = ARM_CAST.radius, step = ARM_CAST.step } = {}) {
  if (typeof solid !== 'function' || !(len > 0) || !from || !dir) return null;
  const { right, up } = across(dir);
  const r = fin(radius) && radius > 0 ? radius : 0;
  const h = fin(step) && step > 0 ? step : ARM_CAST.step;
  if (inSolid(solid, from)) return 0;
  let best = null;
  for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
    if ((a || b) && !r) continue;
    const o = [from[0] + right[0] * a + up[0] * b, from[1] + right[1] * a + up[1] * b, from[2] + right[2] * a + up[2] * b];
    if ((a || b) && inSolid(solid, o)) continue;
    const hit = march(solid, o, dir, best == null ? len : Math.min(len, best + h), h);
    if (hit != null && (best == null || hit < best)) best = hit;
  }
  return best;
}

export function clampHeight(y, floor, ceiling, { under = ARM_CAST.under, over = ARM_CAST.over } = {}) {
  let out = y;
  if (fin(ceiling)) out = Math.min(out, ceiling - over);
  if (fin(floor)) out = Math.max(out, floor + under);
  return out;
}

// The nav map's camera (docs/decisions/2026-11-30-the-nav-map-is-a-star-chart.md):
// a real one, looking at the focus from above and behind, so the chart is a
// plane of sectors running off into the distance with every place standing
// over or under it. The scale is true: a sector is a square, twice as far is
// twice as far, and the zoom (not a fisheye) is what brings the near places
// apart. projection.js sends a view here when its `lens` is 'camera'; the
// flat mini-map keeps the old radial scale. Pure: numbers in and out.
//
// Everything is in ranges: the focus is the origin, the view's range is 1,
// the camera stands CAMERA.lens off it, tipped `pitch` from straight down
// (0) towards the side, turned `yaw` about the vertical.
//
// CAMERA
// cameraProject(view, at) → { u, v, foot, depth, inside, scale, seen }
//   (chart units: a point one range to the side of the focus is at u = 1;
//   foot is the point under or over it on the focus's level; depth is how
//   near the eye it is, for drawing the far ones first; scale is how big a
//   thing there is drawn against one at the focus; seen is false behind the eye)
// cameraUnproject(view, [u, v]) → [x, y, z] on the focus's level (held this
//   side of the horizon)
// cameraReach(view, at, reach) → a body's radius on the chart
// horizonOf(view) → the v the plane's horizon is drawn at, or null with none in sight
// scaleRings(range) → the rings round the focus, [{ r, rim }], in round numbers

export const CAMERA = {
  lens: 2.6, // (how far off the eye stands, in ranges: about a 42° lens, gentle enough that the far side still reads)
  pitch: 0.74, // (the tilt the chart opens at: enough for the plane to run off and the stems to stand)
  pitchMax: 1.18, // (a hair before the horizon comes down into the chart)
  near: 0.12, // (nothing nearer the eye than this share of the lens is drawn where it is)
  far: 5, // (the plane's reach from the focus, in ranges, that a hand can be over)
};

const turned = (view, at) => {
  const f = view.focus;
  const dx = (at[0] - f[0]) / view.range;
  const dy = ((at[1] ?? f[1]) - f[1]) / view.range;
  const dz = (at[2] - f[2]) / view.range;
  const c = Math.cos(view.yaw);
  const s = Math.sin(view.yaw);
  return { a: dx * c - dz * s, b: dx * s + dz * c, y: dy, flat: Math.hypot(dx, dz) };
};

export function cameraProject(view, at) {
  const { a, b, y, flat } = turned(view, at);
  const L = CAMERA.lens;
  const cp = Math.cos(view.pitch);
  const sp = Math.sin(view.pitch);
  const least = CAMERA.near * L;
  const z = L - y * cp - b * sp; // (how far along the eye's line it is)
  const zf = L - b * sp;
  const k = L / Math.max(z, least);
  const kf = L / Math.max(zf, least);
  return {
    u: a * k + 0,
    v: (b * cp - y * sp) * k + 0,
    foot: [a * kf + 0, b * cp * kf + 0],
    depth: y * cp + b * sp + 0,
    inside: flat <= 1, // (by how far across: a height never takes a place off, its stem says it)
    scale: k,
    seen: z > least,
  };
}

export function cameraUnproject(view, [u, v]) {
  const f = view.focus;
  const L = CAMERA.lens;
  const cp = Math.cos(view.pitch);
  const sp = Math.sin(view.pitch);
  // (past the horizon there's no plane under the hand: held at CAMERA.far)
  const den = cp + (v * sp) / L;
  let b = den > 1e-6 ? v / den : -CAMERA.far;
  let a = u * (1 - (b * sp) / L);
  const len = Math.hypot(a, b);
  if (len > CAMERA.far) {
    a *= CAMERA.far / len;
    b *= CAMERA.far / len;
  }
  const c = Math.cos(view.yaw);
  const s = Math.sin(view.yaw);
  return [f[0] + (a * c + b * s) * view.range, f[1], f[2] + (-a * s + b * c) * view.range];
}

export function cameraReach(view, at, reach) {
  if (!(reach > 0)) return 0;
  return (reach / view.range) * cameraProject(view, at).scale;
}

export function horizonOf(view) {
  const sp = Math.sin(view.pitch);
  if (sp < 1e-6) return null;
  return (-CAMERA.lens * Math.cos(view.pitch)) / sp;
}

// The rings round the focus: the rim at the range itself, and inside it the
// round numbers (1, 2 or 5 of a power of ten) nearest a third and two thirds
// of the way out, so a ring is always a distance worth reading.
const ROUND = [1, 2, 5, 10];
const round125 = (x) => {
  const p = 10 ** Math.floor(Math.log10(x));
  let best = p;
  for (const m of ROUND) if (Math.abs(m * p - x) < Math.abs(best - x)) best = m * p;
  return best;
};
export function scaleRings(range) {
  if (!(range > 0) || !Number.isFinite(range)) return [];
  const inner = [...new Set([round125(range / 3), round125((range * 2) / 3)])].filter((r) => r < range * 0.9);
  return [...inner.map((r) => ({ r, rim: false })), { r: range, rim: true }];
}

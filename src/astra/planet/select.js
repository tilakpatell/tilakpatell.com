// Which chunks are drawn: continuous distance-dependent LOD (CDLOD, after
// Strugar 2010) over the six faces' quadtrees, in float64
// (docs/superpowers/specs/2026-12-16-astra-planet-engine-design.md,
// section 2).
//
// Each level L has a range r_L. Level L is needed within r_L of the eye, so a
// node at L is split while its box reaches into r_{L+1}; a chunk at L morphs
// to its parent over the last (1 − mu) of r_L (./chunk.js's morphK). The
// ranges come from screen-space error: level L stands off its finest ground
// by about c·spacing_L metres, which is tau pixels at c·spacing_L·K/tau
// metres (K: pixels a radian, from the viewport's height and the lens). They
// double each level coarser, and are held to a floor that keeps the morph
// sound (see `ranges`): with that floor, the invariants hold
//   no crack: where a chunk at L+1 meets one at L, the shared edge is beyond
//     r_{L+1} (so the fine side is fully morphed onto the coarse one's
//     triangles) and inside mu·r_L (so the coarse side is not morphing);
//   no pop: a node is split only where its children are fully morphed to it;
//   neighbours differ by one level at most.
// The tests hold them on built chunks (chunk.test.js).
//
// A node is drawn only when its chunk is built: `bounds(face, L, i, j)` gives
// the built chunk's box (every P and T inside) or null. A node whose children
// are not all built yet is drawn itself, whole, until they are.
//
// Pure: runs in Node and in a worker.
//
//   lensK(heightPx, fovYDeg) → pixels a radian at the middle of the view
//   ranges({ R, K, tau, c, mu }) → Float64Array of r_L, L = 0…maxLevel(R) (r_0 infinite)
//   select({ eye, R, ranges, bounds, planes, horizon }) → [{ face, level, i, j, range }], with .stretched:
//     how many split nodes' boxes reached past REACH (0 where the morph is sound)
//     eye: [x, y, z] metres from the planet's centre; planes: frustum planes [[nx, ny, nz, d]] (inside where
//     n·p + d ≥ 0), or none; horizon: the radius the horizon is cut at (metres: R + the world's lowest ground), or 0
//   frustumPlanes(eye, forward, up, fovYDeg, aspect) → the four side planes, for select
//   boxDistance(min, max, p) → metres from p to the box (0 inside)

import { N, maxLevel, spacing } from './lattice.js';

export const MU = 0.9;
// how far a node's box may reach, corner to corner, in cells of its level.
// The box holds a chunk's P and T; the chunk is N cells a side, and cells
// vary by up to 1.42× over a face (equi-angular). Measured on Astra's wet, ice
// and dry worlds, levels 2 to 20: at most 1.65·N. A split node whose box
// reaches further is counted (`stretched` on select's answer), since there
// the floor below no longer keeps the morph sound.
export const REACH = 2 * N;
// a level stands off its finest ground by at most about C·spacing: measured
// on the same worlds, 0.04 (median of chunks' worst) to 0.28 (the worst)
export const C = 0.1;

export const lensK = (heightPx, fovYDeg) => heightPx / (2 * Math.tan((fovYDeg * Math.PI) / 360));

export function ranges({ R, K, tau = 1, c = C, mu = MU }) {
  const top = maxLevel(R);
  const out = new Float64Array(top + 1);
  const sp = spacing(R, top);
  // the floor: a split parent at L reaches r_{L+1} + its box's size, and that
  // must stay inside mu·r_L = 2·mu·r_{L+1}; its box at L is REACH·spacing_L
  // = 2·REACH·spacing_{L+1}
  const floor = (2 * REACH * sp) / (2 * mu - 1);
  const finest = Math.max((c * sp * K) / tau, floor);
  out[0] = Infinity;
  for (let L = 1; L <= top; L++) out[L] = finest * 2 ** (top - L);
  return out;
}

// The view's four side planes, through the eye, facing in. Near and far are
// left out: the ground runs to the horizon (culled apart) and from the eye.
export function frustumPlanes(eye, forward, up, fovYDeg, aspect) {
  const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const f = norm(forward);
  const r = norm([f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]]);
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const ty = Math.tan((fovYDeg * Math.PI) / 360), tx = ty * aspect;
  // a point p is inside the side facing +a at slope t when (p − eye)·(t·f − a) ≥ 0
  const side = (a, t) => {
    const n = norm(f.map((x, k) => t * x - a[k]));
    return [n[0], n[1], n[2], -(n[0] * eye[0] + n[1] * eye[1] + n[2] * eye[2])];
  };
  const neg = (v) => v.map((x) => -x);
  return [side(r, tx), side(neg(r), tx), side(u, ty), side(neg(u), ty)];
}

export function boxDistance(min, max, p) {
  let s = 0;
  for (let a = 0; a < 3; a++) {
    const d = p[a] < min[a] ? min[a] - p[a] : p[a] > max[a] ? p[a] - max[a] : 0;
    s += d * d;
  }
  return Math.sqrt(s);
}

function outside(min, max, planes) {
  if (!planes) return false;
  for (const [nx, ny, nz, d] of planes) {
    // the box's corner furthest along the plane's normal
    const x = nx >= 0 ? max[0] : min[0], y = ny >= 0 ? max[1] : min[1], z = nz >= 0 ? max[2] : min[2];
    if (nx * x + ny * y + nz * z + d < 0) return true;
  }
  return false;
}

// whether a box is wholly beyond the horizon of a sphere of radius `occ`
// seen from the eye: further than the eye's own horizon distance plus the
// box's furthest reach's horizon distance (conservative)
function hidden(min, max, eye, occ) {
  if (!occ) return false;
  const e2 = eye[0] * eye[0] + eye[1] * eye[1] + eye[2] * eye[2];
  if (e2 <= occ * occ) return false;
  const c = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  const rho = Math.hypot(max[0] - c[0], max[1] - c[1], max[2] - c[2]);
  const far = Math.hypot(c[0], c[1], c[2]) + rho;
  const reach = Math.sqrt(e2 - occ * occ) + Math.sqrt(Math.max(0, far * far - occ * occ));
  return Math.hypot(c[0] - eye[0], c[1] - eye[1], c[2] - eye[2]) - rho > reach;
}

export function select({ eye, R, ranges: r, bounds, planes = null, horizon = 0 }) {
  const top = maxLevel(R);
  const out = [];
  out.stretched = 0;
  const visit = (face, L, i, j, b) => {
    if (outside(b.boxMin, b.boxMax, planes) || hidden(b.boxMin, b.boxMax, eye, horizon)) return;
    if (L < top && boxDistance(b.boxMin, b.boxMax, eye) <= r[L + 1]) {
      if (L > 0 && Math.hypot(b.boxMax[0] - b.boxMin[0], b.boxMax[1] - b.boxMin[1], b.boxMax[2] - b.boxMin[2]) > REACH * spacing(R, L)) out.stretched++;
      const kids = [];
      for (let q = 0; q < 4; q++) {
        const ci = 2 * i + (q & 1), cj = 2 * j + (q >> 1);
        const cb = bounds(face, L + 1, ci, cj);
        if (!cb) { kids.length = 0; break; }
        kids.push([ci, cj, cb]);
      }
      if (kids.length === 4) {
        for (const [ci, cj, cb] of kids) visit(face, L + 1, ci, cj, cb);
        return;
      }
    }
    out.push({ face, level: L, i, j, range: r[L] });
  };
  for (let face = 0; face < 6; face++) {
    const b = bounds(face, 0, 0, 0);
    if (b) visit(face, 0, 0, 0, b);
  }
  return out;
}

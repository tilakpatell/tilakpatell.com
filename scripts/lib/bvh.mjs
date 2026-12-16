// A bounding volume hierarchy over triangles, for baking (scripts/xwing-layers.mjs):
// rays against a million triangles in plain JavaScript, on typed arrays that a
// worker can share. Pure.
//
//   buildBvh(tris) → { nodes, bounds, order, tris }
//     tris: Float32Array, 9 numbers a triangle (three corners, world space)
//     nodes: Int32Array, 3 a node (left child or −(first+1) for a leaf, right
//       child or count, unused); bounds: Float32Array, 6 a node (min, max);
//       order: Uint32Array, the triangles' indices in leaf order
//   nearest(bvh, origin, dir, tMax) → { t, tri, u, v } or null (u, v: the
//     barycentric weights of corners 1 and 2)
//   occluded(bvh, origin, dir, tMax) → whether anything is hit before tMax
//
// Built by median split on the longest axis of the centroids' box, to four
// triangles a leaf: a little slower to trace than a SAH tree, much quicker to
// build, and the same answers.

const LEAF = 4;

export function buildBvh(tris) {
  const n = tris.length / 9;
  const centre = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) centre[3 * i + a] = (tris[9 * i + a] + tris[9 * i + 3 + a] + tris[9 * i + 6 + a]) / 3;
  const order = new Uint32Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  const cap = Math.max(1, 2 * Math.ceil(n / LEAF) * 2);
  let nodes = new Int32Array(3 * cap);
  let bounds = new Float32Array(6 * cap);
  let count = 0;
  const stack = [[0, n, count++]];
  const key = new Float32Array(n);
  while (stack.length) {
    const [lo, hi, id] = stack.pop();
    let mn = [Infinity, Infinity, Infinity];
    let mx = [-Infinity, -Infinity, -Infinity];
    let cmn = [Infinity, Infinity, Infinity];
    let cmx = [-Infinity, -Infinity, -Infinity];
    for (let k = lo; k < hi; k++) {
      const t = order[k];
      for (let c = 0; c < 3; c++) {
        for (let a = 0; a < 3; a++) {
          const v = tris[9 * t + 3 * c + a];
          if (v < mn[a]) mn[a] = v;
          if (v > mx[a]) mx[a] = v;
        }
      }
      for (let a = 0; a < 3; a++) {
        const v = centre[3 * t + a];
        if (v < cmn[a]) cmn[a] = v;
        if (v > cmx[a]) cmx[a] = v;
      }
    }
    bounds.set([...mn, ...mx], 6 * id);
    const size = [0, 1, 2].map((a) => cmx[a] - cmn[a]);
    const axis = size[0] >= size[1] && size[0] >= size[2] ? 0 : size[1] >= size[2] ? 1 : 2;
    if (hi - lo <= LEAF || size[axis] <= 0) {
      nodes[3 * id] = -(lo + 1);
      nodes[3 * id + 1] = hi - lo;
      continue;
    }
    // the median by the centroid on that axis (a sort of the slice)
    const slice = order.subarray(lo, hi);
    for (let k = 0; k < slice.length; k++) key[slice[k]] = centre[3 * slice[k] + axis];
    slice.sort((p, q) => key[p] - key[q] || p - q);
    const mid = lo + ((hi - lo) >> 1);
    const left = count++;
    const right = count++;
    if (count > cap) throw new Error('bvh: out of nodes');
    nodes[3 * id] = left;
    nodes[3 * id + 1] = right;
    stack.push([lo, mid, left], [mid, hi, right]);
  }
  nodes = nodes.slice(0, 3 * count);
  bounds = bounds.slice(0, 6 * count);
  return { nodes, bounds, order, tris };
}

function boxHit(b, o, ox, oy, oz, ix, iy, iz, tMax) {
  let t0 = (b[o] - ox) * ix;
  let t1 = (b[o + 3] - ox) * ix;
  let near = t0 < t1 ? t0 : t1;
  let far = t0 < t1 ? t1 : t0;
  t0 = (b[o + 1] - oy) * iy;
  t1 = (b[o + 4] - oy) * iy;
  near = Math.max(near, t0 < t1 ? t0 : t1);
  far = Math.min(far, t0 < t1 ? t1 : t0);
  t0 = (b[o + 2] - oz) * iz;
  t1 = (b[o + 5] - oz) * iz;
  near = Math.max(near, t0 < t1 ? t0 : t1);
  far = Math.min(far, t0 < t1 ? t1 : t0);
  return far >= Math.max(near, 0) && near <= tMax ? near : Infinity;
}

const hit = { t: 0, u: 0, v: 0 };
// Möller–Trumbore, both faces
function triHit(T, i, ox, oy, oz, dx, dy, dz) {
  const p = 9 * i;
  const e1x = T[p + 3] - T[p], e1y = T[p + 4] - T[p + 1], e1z = T[p + 5] - T[p + 2];
  const e2x = T[p + 6] - T[p], e2y = T[p + 7] - T[p + 1], e2z = T[p + 8] - T[p + 2];
  const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (det > -1e-12 && det < 1e-12) return false;
  const inv = 1 / det;
  const sx = ox - T[p], sy = oy - T[p + 1], sz = oz - T[p + 2];
  const u = (sx * px + sy * py + sz * pz) * inv;
  if (u < 0 || u > 1) return false;
  const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
  const v = (dx * qx + dy * qy + dz * qz) * inv;
  if (v < 0 || u + v > 1) return false;
  hit.t = (e2x * qx + e2y * qy + e2z * qz) * inv;
  hit.u = u;
  hit.v = v;
  return true;
}

const STACK = new Int32Array(128);

function trace({ nodes, bounds, order, tris }, origin, dir, tMax, any) {
  const [ox, oy, oz] = origin;
  const [dx, dy, dz] = dir;
  const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
  let best = tMax;
  let found = -1, bu = 0, bv = 0;
  let sp = 0;
  STACK[sp++] = 0;
  while (sp) {
    const id = STACK[--sp];
    if (boxHit(bounds, 6 * id, ox, oy, oz, ix, iy, iz, best) === Infinity) continue;
    const a = nodes[3 * id];
    if (a < 0) {
      const first = -a - 1;
      const end = first + nodes[3 * id + 1];
      for (let k = first; k < end; k++) {
        const t = order[k];
        if (triHit(tris, t, ox, oy, oz, dx, dy, dz) && hit.t > 1e-7 && hit.t < best) {
          if (any) return { t: hit.t, tri: t, u: hit.u, v: hit.v };
          best = hit.t;
          found = t;
          bu = hit.u;
          bv = hit.v;
        }
      }
    } else {
      const b = nodes[3 * id + 1];
      // the nearer child last, so it is taken first
      const da = boxHit(bounds, 6 * a, ox, oy, oz, ix, iy, iz, best);
      const db = boxHit(bounds, 6 * b, ox, oy, oz, ix, iy, iz, best);
      if (da < db) {
        if (db !== Infinity) STACK[sp++] = b;
        STACK[sp++] = a;
      } else {
        if (da !== Infinity) STACK[sp++] = a;
        if (db !== Infinity) STACK[sp++] = b;
      }
    }
  }
  return found < 0 ? null : { t: best, tri: found, u: bu, v: bv };
}

export const nearest = (bvh, origin, dir, tMax = Infinity) => trace(bvh, origin, dir, tMax, false);
export const occluded = (bvh, origin, dir, tMax = Infinity) => trace(bvh, origin, dir, tMax, true) !== null;

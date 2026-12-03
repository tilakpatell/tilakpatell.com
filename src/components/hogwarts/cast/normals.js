// A figure’s normals, smooth to a crease. The cast’s cuts (made from
// pictures, then cut down to a few thousand faces) are wound the right way
// round, but their cloth has places with no thickness: a cloak’s outside and
// its lining at the same point, a seam pleated back on itself. The models’
// own normals were made smooth by place alone (scripts/hogwarts-cast.mjs’s
// first `smooth`), so at such a place the outside’s faces and the inside’s
// were averaged into one normal that pointed anywhere: on one figure 3,955
// of 13,962 triangles had a corner whose normal faced away from its own
// face, each a dark shard under a lamp (the torn figures on the platform,
// the crumpled foil in the hall). Here each corner takes the faces round its
// place that face nearly its own way, and no others: smooth across a uv
// seam, apart across a fold. 59 such triangles are left on that figure.
// Pure: arrays in, the normals out.
//
//   creased(position, index, { crease, out }) → the normals, x, y, z a vertex
//     position: flat x, y, z a vertex; index: the triangles’ corners
//     crease: the least cosine between two faces at a place for them to share
//       a normal (0.3, about 72°: past it is a fold, not a curve)
//     out: an array to write into (a vertex no face uses is left as it was)
//   placesOf(position) → { at, count }: the place each vertex stands at
//   facing(position, normal, index) → the triangles that face the way `normal`
//     does at their corners, as a new index of the same kind. The ink line
//     is the figure’s back faces pushed out along a normal of their place
//     (lib/three/inkNodes.js); a triangle folded under its neighbours faces
//     inward, so its back is seen from outside and, pushed out, lies on the
//     cloth as a black shard. The hull is drawn without them.

// which place each vertex stands at (a uv seam’s two sides are one place):
// { at: a place’s number for each vertex, count: how many places }
export function placesOf(position) {
  const n = Math.floor(position.length / 3);
  let span = 0;
  for (let i = 0; i < n * 3; i++) span = Math.max(span, Math.abs(position[i]));
  const step = (span || 1) * 1e-5;
  const places = new Map();
  const at = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const key = `${Math.round(position[i * 3] / step)},${Math.round(position[i * 3 + 1] / step)},${Math.round(position[i * 3 + 2] / step)}`;
    let p = places.get(key);
    if (p === undefined) places.set(key, (p = places.size));
    at[i] = p;
  }
  return { at, count: places.size };
}

export function creased(position, index, { crease = 0.3, out = null } = {}) {
  const n = Math.floor(position.length / 3);
  const T = Math.floor(index.length / 3);
  const { at, count } = placesOf(position);
  // each face’s normal by its winding: as long as twice its area (a big face
  // counts for more), and at length one (which way it faces)
  const face = new Float64Array(T * 3);
  const unit = new Float64Array(T * 3);
  const start = new Uint32Array(count + 1);
  for (let t = 0; t < T; t++) {
    const a = index[t * 3] * 3;
    const b = index[t * 3 + 1] * 3;
    const c = index[t * 3 + 2] * 3;
    const ux = position[b] - position[a];
    const uy = position[b + 1] - position[a + 1];
    const uz = position[b + 2] - position[a + 2];
    const vx = position[c] - position[a];
    const vy = position[c + 1] - position[a + 1];
    const vz = position[c + 2] - position[a + 2];
    const x = uy * vz - uz * vy;
    const y = uz * vx - ux * vz;
    const z = ux * vy - uy * vx;
    const l = Math.hypot(x, y, z);
    face[t * 3] = x;
    face[t * 3 + 1] = y;
    face[t * 3 + 2] = z;
    if (l > 0) {
      unit[t * 3] = x / l;
      unit[t * 3 + 1] = y / l;
      unit[t * 3 + 2] = z / l;
    }
    for (let j = 0; j < 3; j++) start[at[index[t * 3 + j]] + 1] += 1;
  }
  // the faces round each place, in one list: place p’s are round[start[p] … start[p + 1])
  for (let p = 0; p < count; p++) start[p + 1] += start[p];
  const fill = start.slice(0, count);
  const round = new Uint32Array(T * 3);
  for (let t = 0; t < T; t++) for (let j = 0; j < 3; j++) round[fill[at[index[t * 3 + j]]]++] = t;
  const sum = new Float64Array(n * 3);
  for (let t = 0; t < T; t++) {
    for (let j = 0; j < 3; j++) {
      const i = index[t * 3 + j] * 3;
      const p = at[index[t * 3 + j]];
      for (let k = start[p]; k < start[p + 1]; k++) {
        const g = round[k] * 3;
        if (unit[g] * unit[t * 3] + unit[g + 1] * unit[t * 3 + 1] + unit[g + 2] * unit[t * 3 + 2] < crease) continue;
        sum[i] += face[g];
        sum[i + 1] += face[g + 1];
        sum[i + 2] += face[g + 2];
      }
    }
  }
  const normal = out ?? new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i += 3) {
    const l = Math.hypot(sum[i], sum[i + 1], sum[i + 2]);
    if (!l) continue;
    normal[i] = sum[i] / l;
    normal[i + 1] = sum[i + 1] / l;
    normal[i + 2] = sum[i + 2] / l;
  }
  return normal;
}

export function facing(position, normal, index) {
  const kept = new index.constructor(index.length);
  let k = 0;
  for (let t = 0; t + 2 < index.length; t += 3) {
    const a = index[t] * 3;
    const b = index[t + 1] * 3;
    const c = index[t + 2] * 3;
    const ux = position[b] - position[a];
    const uy = position[b + 1] - position[a + 1];
    const uz = position[b + 2] - position[a + 2];
    const vx = position[c] - position[a];
    const vy = position[c + 1] - position[a + 1];
    const vz = position[c + 2] - position[a + 2];
    const d = (uy * vz - uz * vy) * (normal[a] + normal[b] + normal[c]) + (uz * vx - ux * vz) * (normal[a + 1] + normal[b + 1] + normal[c + 1]) + (ux * vy - uy * vx) * (normal[a + 2] + normal[b + 2] + normal[c + 2]);
    if (!(d > 0)) continue;
    kept[k++] = index[t];
    kept[k++] = index[t + 1];
    kept[k++] = index[t + 2];
  }
  return kept.slice(0, k);
}

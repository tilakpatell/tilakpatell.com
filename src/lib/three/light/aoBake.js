// Occlusion baked into a model's corners, and what the shader does with it.
// Pure: typed arrays in and out, no three, so the build-time script
// (scripts/bake-ao.mjs, which writes it into the GLBs as `_AO`) and the
// tests share it. The design: docs/superpowers/specs/2026-12-11-space-light-design.md (D).
//
//   buildBVH(tris)                        a tree over a model's triangles (9 floats each)
//   bakeOcclusion({ tris, points, normals, rays, reach, lift })
//                                          → Float32Array, each corner's occlusion (0 open, 1 shut)
//   multiBounce(open, albedo)             Jimenez's fit: light that bounces back into a crease
//   aoLevel({ positions, index, occlusion }) → { mean, lift }: the model's mean seen
//                                          openness (the fit at a mid grey, each triangle
//                                          by its area) and how far its ambient is raised
//
// Stored as occlusion, not openness, so a corner with none (an attribute
// left unset reads 0) is open.
//
// One rule makes it work on the site's models: a ray that first meets the
// back of a surface is let through. A ship's hull is often a low shell
// with detail plates laid over it, and the hull's corners under a plate are
// hidden, not dark; counted as hits, half the Falcon's corners read shut.

export const LIFT_CAP = 1.35;
export const REACH = 0.05; // of the model's longest side
export const RAYS = 64;

export function buildBVH(tris) {
  const n = tris.length / 9;
  const order = new Uint32Array(n);
  const cen = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    order[i] = i;
    for (let k = 0; k < 3; k++) cen[i * 3 + k] = (tris[i * 9 + k] + tris[i * 9 + 3 + k] + tris[i * 9 + 6 + k]) / 3;
  }
  const box = [];
  const kids = [];
  const span = [];
  // (an explicit stack, not recursion: a big model's tree is deep)
  const todo = [[0, n, -1, 0]];
  while (todo.length) {
    const [lo, hi, parent, side] = todo.pop();
    const id = span.length / 2;
    if (parent >= 0) kids[parent * 2 + side] = id;
    span.push(lo, hi);
    kids.push(-1, -1);
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = lo; i < hi; i++) {
      const t = order[i] * 9;
      for (let v = 0; v < 9; v += 3)
        for (let k = 0; k < 3; k++) {
          const x = tris[t + v + k];
          if (x < b[k]) b[k] = x;
          if (x > b[k + 3]) b[k + 3] = x;
        }
    }
    box.push(...b);
    if (hi - lo <= 4) continue;
    const ext = [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
    const ax = ext[0] > ext[1] ? (ext[0] > ext[2] ? 0 : 2) : ext[1] > ext[2] ? 1 : 2;
    const part = Array.from(order.subarray(lo, hi)).sort((x, y) => cen[x * 3 + ax] - cen[y * 3 + ax]);
    order.set(part, lo);
    const mid = (lo + hi) >> 1;
    todo.push([mid, hi, id, 1], [lo, mid, id, 0]);
  }
  return { tris, order, box: Float32Array.from(box), kids: Int32Array.from(kids), span: Int32Array.from(span) };
}

const stack = new Int32Array(256);
// does the ray meet a triangle's front within tmax?
export function anyHit(T, ox, oy, oz, dx, dy, dz, tmax) {
  const ix = 1 / dx;
  const iy = 1 / dy;
  const iz = 1 / dz;
  let sp = 0;
  stack[sp++] = 0;
  while (sp) {
    const id = stack[--sp];
    const b = id * 6;
    let t0 = ((ix >= 0 ? T.box[b] : T.box[b + 3]) - ox) * ix;
    let t1 = ((ix >= 0 ? T.box[b + 3] : T.box[b]) - ox) * ix;
    const y0 = ((iy >= 0 ? T.box[b + 1] : T.box[b + 4]) - oy) * iy;
    const y1 = ((iy >= 0 ? T.box[b + 4] : T.box[b + 1]) - oy) * iy;
    if (y0 > t0) t0 = y0;
    if (y1 < t1) t1 = y1;
    const z0 = ((iz >= 0 ? T.box[b + 2] : T.box[b + 5]) - oz) * iz;
    const z1 = ((iz >= 0 ? T.box[b + 5] : T.box[b + 2]) - oz) * iz;
    if (z0 > t0) t0 = z0;
    if (z1 < t1) t1 = z1;
    if (t0 > t1 || t1 < 0 || t0 > tmax) continue;
    const l = T.kids[id * 2];
    if (l < 0) {
      for (let i = T.span[id * 2]; i < T.span[id * 2 + 1]; i++) if (frontHit(T.tris, T.order[i] * 9, ox, oy, oz, dx, dy, dz, tmax)) return true;
    } else {
      stack[sp++] = l;
      stack[sp++] = T.kids[id * 2 + 1];
    }
  }
  return false;
}

// Möller–Trumbore, one-sided: det > 0 is the ray meeting the triangle's
// front (its corners counter-clockwise as seen against the ray)
function frontHit(t, k, ox, oy, oz, dx, dy, dz, tmax) {
  const e1x = t[k + 3] - t[k];
  const e1y = t[k + 4] - t[k + 1];
  const e1z = t[k + 5] - t[k + 2];
  const e2x = t[k + 6] - t[k];
  const e2y = t[k + 7] - t[k + 1];
  const e2z = t[k + 8] - t[k + 2];
  const px = dy * e2z - dz * e2y;
  const py = dz * e2x - dx * e2z;
  const pz = dx * e2y - dy * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (det < 1e-12) return false;
  const inv = 1 / det;
  const sx = ox - t[k];
  const sy = oy - t[k + 1];
  const sz = oz - t[k + 2];
  const u = (sx * px + sy * py + sz * pz) * inv;
  if (u < 0 || u > 1) return false;
  const qx = sy * e1z - sz * e1y;
  const qy = sz * e1x - sx * e1z;
  const qz = sx * e1y - sy * e1x;
  const v = (dx * qx + dy * qy + dz * qz) * inv;
  if (v < 0 || u + v > 1) return false;
  const tt = (e2x * qx + e2y * qy + e2z * qz) * inv;
  return tt > 1e-7 && tt < tmax;
}

// the Hammersley point r of n, turned by `turn` (each corner its own)
const radical = (r) => {
  let bits = r;
  bits = ((bits << 16) | (bits >>> 16)) >>> 0;
  bits = (((bits & 0x55555555) << 1) | ((bits & 0xaaaaaaaa) >>> 1)) >>> 0;
  bits = (((bits & 0x33333333) << 2) | ((bits & 0xcccccccc) >>> 2)) >>> 0;
  bits = (((bits & 0x0f0f0f0f) << 4) | ((bits & 0xf0f0f0f0) >>> 4)) >>> 0;
  bits = (((bits & 0x00ff00ff) << 8) | ((bits & 0xff00ff00) >>> 8)) >>> 0;
  return bits / 4294967296;
};

// Each point's share of its hemisphere (round its normal, cosine-weighted)
// that meets the model's front within `reach`; rays start `lift` of the
// reach off the surface.
export function bakeOcclusion({ tris, bvh = buildBVH(tris), points, normals, rays = RAYS, reach, lift = 0.01 }) {
  const n = points.length / 3;
  const out = new Float32Array(n);
  const u2s = Float64Array.from({ length: rays }, (_, r) => radical(r));
  for (let i = 0; i < n; i++) {
    let nx = normals[i * 3];
    let ny = normals[i * 3 + 1];
    let nz = normals[i * 3 + 2];
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl;
    ny /= nl;
    nz /= nl;
    // a frame round the normal
    let ax = 1;
    let ay = 0;
    if (Math.abs(nx) >= 0.9) {
      ax = 0;
      ay = 1;
    }
    // t = a × n, s = n × t
    let tx = ay * nz;
    let ty = -ax * nz;
    let tz = ax * ny - ay * nx;
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl;
    ty /= tl;
    tz /= tl;
    const sx = ny * tz - nz * ty;
    const sy = nz * tx - nx * tz;
    const sz = nx * ty - ny * tx;
    const ox = points[i * 3] + nx * reach * lift;
    const oy = points[i * 3 + 1] + ny * reach * lift;
    const oz = points[i * 3 + 2] + nz * reach * lift;
    const turn = (i * 0.618034) % 1;
    let shut = 0;
    for (let r = 0; r < rays; r++) {
      const u1 = (r + 0.5) / rays;
      const ph = 2 * Math.PI * ((u2s[r] + turn) % 1);
      const rr = Math.sqrt(u1);
      const lx = rr * Math.cos(ph);
      const ly = rr * Math.sin(ph);
      const lz = Math.sqrt(Math.max(0, 1 - u1));
      if (anyHit(bvh, ox, oy, oz, tx * lx + sx * ly + nx * lz, ty * lx + sy * ly + ny * lz, tz * lx + sz * ly + nz * lz, reach)) shut++;
    }
    out[i] = shut / rays;
  }
  return out;
}

// Jimenez et al.'s fit (Battlefront's CommonLighting.hlsl): the light a
// crease of seen openness `open` gets back from its own walls of `albedo`.
export function multiBounce(open, albedo = 0.5) {
  const a = 2.0404 * albedo - 0.3324;
  const b = -4.7951 * albedo + 0.6417;
  const c = 2.7552 * albedo + 0.6903;
  const v = open * ((open * a + b) * open + c);
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

// The model's mean seen openness, the fit at a mid grey and each triangle by
// its area; the ambient is raised by its inverse, capped, so the picture's
// average stays where it was and only its creases go dark.
export function aoLevel({ positions, index = null, occlusion, cap = LIFT_CAP }) {
  const n = index ? index.length : positions.length / 3;
  let area = 0;
  let sum = 0;
  for (let i = 0; i < n; i += 3) {
    const a = index ? index[i] : i;
    const b = index ? index[i + 1] : i + 1;
    const c = index ? index[i + 2] : i + 2;
    const ux = positions[b * 3] - positions[a * 3];
    const uy = positions[b * 3 + 1] - positions[a * 3 + 1];
    const uz = positions[b * 3 + 2] - positions[a * 3 + 2];
    const vx = positions[c * 3] - positions[a * 3];
    const vy = positions[c * 3 + 1] - positions[a * 3 + 1];
    const vz = positions[c * 3 + 2] - positions[a * 3 + 2];
    const ar = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    area += ar;
    sum += (ar * (multiBounce(1 - occlusion[a]) + multiBounce(1 - occlusion[b]) + multiBounce(1 - occlusion[c]))) / 3;
  }
  const mean = area > 0 ? sum / area : 1;
  return { mean, lift: liftFor(mean, cap) };
}

// how far a model of mean seen openness `mean` has its ambient raised: its
// inverse, at most `cap` (a model under 1/cap stays a little darker)
export const liftFor = (mean, cap = LIFT_CAP) => Math.min(cap, 1 / Math.max(mean, 1 / cap));

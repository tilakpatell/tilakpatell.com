// A ray through one district, on the CPU: the reference for the shader's walk.
// The ray steps across the street grid a block at a time and meets each lot's
// tiers as boxes; a diagonal avenue is cut out of what it crosses.
import { AVENUE } from './streets.js';
import { blockOf } from './tables.js';

// `o` and `d` are the ray's origin and direction in the district's flat frame
// (x, y on the ground in metres from its centre, z up from its ground).
// `reach` is how far along the ground to look; `blocks` how many blocks at most.
// Returns null, or `{ t, normal: [x, y, z], lot, block: [bi, bj], roof }` in
// the same frame.
export function castDistrict(district, g, o, d, { reach = 6000, blocks = 96, cache, ground } = {}) {
  const pattern = district.pattern, c = Math.cos(pattern.angle), s = Math.sin(pattern.angle);
  // Into the grid's own axes.
  const op = o[0] * c + o[1] * s, oq = -o[0] * s + o[1] * c, dp = d[0] * c + d[1] * s, dq = -d[0] * s + d[1] * c, oz = o[2], dz = d[2];
  const pitchP = pattern.w + pattern.local, pitchQ = pattern.d + pattern.local;
  let bi = Math.floor(op / pitchP), bj = Math.floor(oq / pitchQ), t = 0;
  const stepP = dp > 0 ? 1 : -1, stepQ = dq > 0 ? 1 : -1;
  const flat = Math.hypot(dp, dq);
  // The avenue's strip, as the span of t the ray spends inside it.
  let cut = null;
  if (pattern.diagonal !== null && pattern.diagonal !== undefined) {
    const nx = Math.sin(pattern.diagonal), ny = -Math.cos(pattern.diagonal), at = o[0] * nx + o[1] * ny, rate = d[0] * nx + d[1] * ny;
    if (Math.abs(rate) > 1e-9) { const a = (-AVENUE / 2 - at) / rate, b = (AVENUE / 2 - at) / rate; cut = { a: Math.min(a, b), b: Math.max(a, b), n: [nx, ny, 0] }; } else if (Math.abs(at) < AVENUE / 2) cut = { a: -Infinity, b: Infinity, n: [nx, ny, 0] };
  }
  for (let n = 0; n < blocks && t * flat <= reach; n++) {
    const key = bi * 65536 + bj;
    let block = cache?.get(key);
    if (!block) { block = blockOf(district, bi, bj, g, ground); cache?.set(key, block); }
    // Where the ray leaves this cell of the grid.
    const tp = dp !== 0 ? (((dp > 0 ? bi + 1 : bi) * pitchP - op) / dp) : Infinity;
    const tq = dq !== 0 ? (((dq > 0 ? bj + 1 : bj) * pitchQ - oq) / dq) : Infinity;
    const leave = Math.min(tp, tq);
    // Is the ray low enough in this cell to meet anything?
    const low = Math.min(oz + dz * t, oz + dz * leave);
    if (block.top > 0 && low < block.top) {
      let best = null;
      for (const lot of block.lots) {
        let below = 0;
        for (const tier of lot.tiers) {
          const hit = box(op, oq, oz, dp, dq, dz, block.p + lot.x0 + tier.inset, block.q + lot.y0 + tier.inset, below, block.p + lot.x0 + lot.width - tier.inset, block.q + lot.y0 + lot.depth - tier.inset, tier.top, cut);
          if (hit && hit.t >= 0 && (!best || hit.t < best.t)) best = { ...hit, lot, roof: tier.top };
          below = 0; // each tier is a box from the ground: the nested ones hide inside the wider
        }
      }
      if (best) {
        const [np, nq, nz] = best.normal;
        return { t: best.t, normal: [np * c - nq * s, np * s + nq * c, nz], lot: best.lot, block: [bi, bj], roof: best.roof, cut: best.cut || false };
      }
    }
    if (oz + dz * leave < 0) return null; // under the ground: the ground's own hit comes first
    t = leave;
    if (tp < tq) bi += stepP; else bj += stepQ;
  }
  return null;
}

// A ray against a box, less the avenue's strip. Returns the first t at which
// the ray is inside the box and outside the strip, with the face's normal.
function box(ox, oy, oz, dx, dy, dz, x0, y0, z0, x1, y1, z1, cut) {
  let t0 = 0, t1 = Infinity, normal = [0, 0, 1];
  const axes = [[ox, dx, x0, x1, 0], [oy, dy, y0, y1, 1], [oz, dz, z0, z1, 2]];
  for (const [o, d, lo, hi, k] of axes) {
    if (Math.abs(d) < 1e-12) { if (o < lo || o > hi) return null; continue; }
    const a = (lo - o) / d, b = (hi - o) / d, near = Math.min(a, b), far = Math.max(a, b);
    if (near > t0) { t0 = near; normal = [0, 0, 0]; normal[k] = d > 0 ? -1 : 1; }
    if (far < t1) t1 = far;
    if (t0 > t1) return null;
  }
  if (cut && t0 >= cut.a && t0 < cut.b) {
    // The ray enters the box inside the avenue: the building starts where the avenue ends.
    if (cut.b >= t1) return null;
    const rate = dx * cut.n[0] + dy * cut.n[1];
    return { t: cut.b, normal: rate > 0 ? [-cut.n[0], -cut.n[1], 0] : [cut.n[0], cut.n[1], 0], cut: true };
  }
  return { t: t0, normal };
}

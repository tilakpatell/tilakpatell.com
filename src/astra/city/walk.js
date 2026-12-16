// A ray through one district, on the CPU: the reference for the shader's walk.
// The ray steps across the street grid a cell at a time and meets, as boxes,
// each lot's tiers, each block's solid under the surface and the bridges over
// the canyons; a diagonal avenue and a round shaft are cut out of what they
// cross. On the way it gathers the light of the lanes it passes.
import { shaftIn } from './city.js';
import { BRIDGE_THICK, LANES, SLOT, bridgeAt, laneGlow, laneHeading, laneHeight, stackOf } from './decks.js';
import { toGrid } from './pack.js';
import { AVENUE } from './streets.js';
import { blockOf } from './tables.js';

// `o` and `d` are the ray's origin and direction in the district's flat frame
// (x, y on the surface in metres from its centre, z up from the surface).
// `reach` is how far along the ground to look; `blocks` how many cells at most.
// Returns null, or `{ t, normal, kind: 'lot' | 'base' | 'bridge', lot, block,
// roof }` in the same frame. With `light` (an object) and the profile's
// `skylanes`, adds to `light.toward` and `light.away` what the lanes passed
// before the hit give at `time` seconds.
export function castDistrict(district, g, o, d, { reach = 6000, blocks = 96, cache, ground, light, time = 0 } = {}) {
  const pattern = district.pattern, c = Math.cos(pattern.angle), s = Math.sin(pattern.angle);
  const [op, oq, oz] = toGrid(district, o), [dp, dq, dz] = toGrid(district, d);
  const pitchP = pattern.w + pattern.local, pitchQ = pattern.d + pattern.local, stack = stackOf(g.profile, district.law), lanes = light && g.profile.skylanes;
  const wide = (k) => (((k % pattern.every) + pattern.every) % pattern.every === 0 ? pattern.collector : pattern.local);
  let bi = Math.floor(op / pitchP), bj = Math.floor(oq / pitchQ), t = 0;
  const stepP = dp > 0 ? 1 : -1, stepQ = dq > 0 ? 1 : -1, flat = Math.hypot(dp, dq);
  // What is cut out, each as the span of t the ray spends inside it.
  const cuts = [];
  if (pattern.diagonal !== null && pattern.diagonal !== undefined) {
    const a = pattern.diagonal - pattern.angle, nx = Math.sin(a), ny = -Math.cos(a), at = op * nx + oq * ny, rate = dp * nx + dq * ny;
    const normal = () => (rate > 0 ? [-nx, -ny, 0] : [nx, ny, 0]);
    if (Math.abs(rate) > 1e-9) { const a0 = (-AVENUE / 2 - at) / rate, b0 = (AVENUE / 2 - at) / rate; cuts.push({ a: Math.min(a0, b0), b: Math.max(a0, b0), normal }); } else if (Math.abs(at) < AVENUE / 2) cuts.push({ a: -Infinity, b: Infinity, normal });
  }
  const shaft = shaftIn(district, g, ground);
  if (shaft) {
    const [cx, cy] = toGrid(district, [shaft.x, shaft.y, 0]), A = dp * dp + dq * dq, B = (op - cx) * dp + (oq - cy) * dq, C = (op - cx) ** 2 + (oq - cy) ** 2 - shaft.radius ** 2;
    const normal = (at) => [(cx - (op + dp * at)) / shaft.radius, (cy - (oq + dq * at)) / shaft.radius, 0];
    if (A < 1e-12) { if (C < 0) cuts.push({ a: -Infinity, b: Infinity, normal }); } else if (B * B - A * C > 0) { const r = Math.sqrt(B * B - A * C); cuts.push({ a: (-B - r) / A, b: (-B + r) / A, normal }); }
  }
  for (let n = 0; n < blocks && t * flat <= reach; n++) {
    const key = bi * 65536 + bj;
    let block = cache?.get(key);
    if (!block) { block = blockOf(district, bi, bj, g, ground); cache?.set(key, block); }
    // Where the ray leaves this cell of the grid.
    const tp = dp !== 0 ? (((dp > 0 ? bi + 1 : bi) * pitchP - op) / dp) : Infinity;
    const tq = dq !== 0 ? (((dq > 0 ? bj + 1 : bj) * pitchQ - oq) / dq) : Infinity;
    const leave = Math.min(tp, tq), low = Math.min(oz + dz * t, oz + dz * leave);
    let best = null;
    const meet = (x0, y0, z0, x1, y1, z1, what) => {
      const hit = box(op, oq, oz, dp, dq, dz, x0, y0, z0, x1, y1, z1, cuts);
      if (hit && hit.t >= 0 && hit.t <= leave + 1e-6 && (!best || hit.t < best.t)) best = { ...hit, ...what };
    };
    if (block.top > 0 && low < block.top) for (const lot of block.lots) for (const tier of lot.tiers) meet(block.p + lot.x0 + tier.inset, block.q + lot.y0 + tier.inset, 0, block.p + lot.x0 + lot.width - tier.inset, block.q + lot.y0 + lot.depth - tier.inset, tier.top, { kind: 'lot', lot, roof: tier.top });
    if (stack.levels && low <= 0) {
      if (block.base) meet(block.p, block.q, -stack.depth, block.p + block.w, block.q + block.d, 0, { kind: 'base', lot: null, roof: 0 });
      // The bridges of the four street lines this cell touches: a block that stands carries them, so a
      // district's bridges end where its ground does.
      if (block.base) for (let side = 0; side < 2; side++) for (let level = 0; level < stack.levels; level++) {
        const top = -level * stack.pitch;
        if (low > top) continue;
        const lp = bi + side, cp = lp * pitchP, wp = wide(lp) / 2;
        for (let m = Math.floor(bj * pitchQ / SLOT); m <= Math.floor((bj + 1) * pitchQ / SLOT); m++) { const b = bridgeAt(district.id, 0, lp, m, level); if (b) meet(cp - wp, b.centre - b.width / 2, top - BRIDGE_THICK, cp + wp, b.centre + b.width / 2, top, { kind: 'bridge', lot: null, roof: top }); }
        const lq = bj + side, cq = lq * pitchQ, wq = wide(lq) / 2;
        for (let m = Math.floor(bi * pitchP / SLOT); m <= Math.floor((bi + 1) * pitchP / SLOT); m++) { const b = bridgeAt(district.id, 1, lq, m, level); if (b) meet(b.centre - b.width / 2, cq - wq, top - BRIDGE_THICK, b.centre + b.width / 2, cq + wq, top, { kind: 'bridge', lot: null, roof: top }); }
      }
    }
    if (lanes && block.base) {
      // The lanes over this cell's collector streets, where the ray comes nearest each inside the cell.
      const until = best ? Math.min(leave, best.t) : leave;
      for (let side = 0; side < 2; side++) for (let band = 0; band < LANES.bands; band++) {
        const h = laneHeight(band);
        for (let axis = 0; axis < 2; axis++) {
          const line = (axis === 0 ? bi : bj) + side;
          if (wide(line) !== pattern.collector || pattern.collector === pattern.local) continue;
          const centre = line * (axis === 0 ? pitchP : pitchQ), oa = axis === 0 ? op : oq, da = axis === 0 ? dp : dq, ob = axis === 0 ? oq : op, db = axis === 0 ? dq : dp;
          const A = da * da + dz * dz;
          if (A < 1e-9) continue;
          const ts = -((oa - centre) * da + (oz - h) * dz) / A;
          if (ts < t || ts >= until) continue;
          const glow = laneGlow(district.id, axis, line, band, ob + db * ts, ts, Math.hypot(oa + da * ts - centre, oz + dz * ts - h), time);
          if (laneHeading(line, band) * db < 0) light.toward += glow; else light.away += glow;
        }
      }
    }
    if (best) {
      const [np, nq, nz] = best.normal;
      return { t: best.t, normal: [np * c - nq * s, np * s + nq * c, nz], kind: best.kind, lot: best.lot, block: [bi, bj], roof: best.roof };
    }
    if (oz + dz * leave < -stack.depth) return null; // under the floor: the floor's own hit comes first
    t = leave;
    if (tp < tq) bi += stepP; else bj += stepQ;
  }
  return null;
}

// A ray against a box, less what is cut out. Returns the first t at which the
// ray is inside the box and outside every cut, with the face's normal.
function box(ox, oy, oz, dx, dy, dz, x0, y0, z0, x1, y1, z1, cuts) {
  let t0 = 0, t1 = Infinity, normal = [0, 0, 1];
  const axes = [[ox, dx, x0, x1, 0], [oy, dy, y0, y1, 1], [oz, dz, z0, z1, 2]];
  for (const [o, d, lo, hi, k] of axes) {
    if (Math.abs(d) < 1e-12) { if (o < lo || o > hi) return null; continue; }
    const a = (lo - o) / d, b = (hi - o) / d, near = Math.min(a, b), far = Math.max(a, b);
    if (near > t0) { t0 = near; normal = [0, 0, 0]; normal[k] = d > 0 ? -1 : 1; }
    if (far < t1) t1 = far;
    if (t0 > t1) return null;
  }
  // Out of one cut the ray may be inside another: look twice.
  for (let pass = 0; pass < 2; pass++) for (const cut of cuts) if (t0 >= cut.a && t0 < cut.b) {
    if (cut.b >= t1) return null;
    t0 = cut.b; normal = cut.normal(t0);
  }
  return { t: t0, normal };
}

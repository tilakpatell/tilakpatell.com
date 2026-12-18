// A sheet of cloth, as numbers only: no three.js here, so it's tested in Node
// and drawn by whoever holds it (capeCloth.js hangs a figure's cape on it).
// The sheet is its mesh's corners, welded where two share a place (a seam in
// the picture laid on it must not be a tear in the cloth), each a particle
// that keeps going as it was (Verlet: where it is and where it was), falls,
// is slowed by the air (most where it meets it face on), and is then put
// back by what holds cloth together: every edge of the mesh kept its length,
// every pair of triangles kept from folding flat on each other too easily,
// nothing let further from where it is sewn on than the cloth between them
// reaches, nothing inside a limb or under the floor.
//
// A particle's pin says how far it is sewn to the body: at 1 it is wherever
// its target is, at 0 it hangs free, between them it follows its target's
// place and speed loosely (and gives way less to its neighbours), so there is
// no crease where the sewn part ends.
//
// Time goes in steps of one length whatever the frames are (CLOTH.step), the
// part of a frame left over kept for the next, and the targets and limbs are
// moved through each step by its share of the way they went, so two machines
// drawing at different rates see the same cape. A long frame is caught up by
// a few steps at most and the rest let go; a body that jumps further than a
// stride could take it (CLOTH.teleport) has its cloth seated on it again,
// at rest, never whipped across the gap. What is drawn is the last step
// carried on by its own speed for the part of a step not yet taken, so the
// cloth does not stutter against a body drawn at the frame's own time.
//
// The cloth lives in whatever space its targets are given in. Where that
// space is itself going somewhere the cloth should not feel (a world carried
// round its sun), the caller carries the cloth along with it (carry).
//
// Everything is in metres and seconds; the caller scales.
//
//   weld(positions, eps) → { map (corner → particle), count, first (particle → a corner of it) }
//   topology(indices, map) → { tris, edges, bends } (of particles: the mesh's
//     triangles that are still triangles, its edges once each, and across
//     each edge two triangles share the two corners off it)
//   createCloth({ positions, tris, edges, bends, pins }, options) → {
//     count, x (3 a particle, as the last step left them), stats,
//     step(dt, { targets, capsules, capsuleCount, floor, gravity }) → steps taken
//       (targets: 3 a particle; capsules: 7 a limb, its two ends and its
//       radius; floor: [nx, ny, nz, d], the plane n·p = d, or null)
//     reset(): seated on its targets again at the next step
//     carry(m): everything it holds moved through m (a 3 × 4 matrix by rows):
//       the ground it hangs over went somewhere, and took the cloth along
//     drawn(out) → out: where to draw each particle now
//     energy() → the free particles' ½v², summed
//     stretch() → the most any edge is longer than at rest, as a share of it
//   }
//   normalsOf(x, tris, out) → out: each particle's normal, smooth across its triangles

import { carryNedoHistory, createNedoState, getNedoWeights, nedoStep, resetNedoHistory, resolveSelfCollisions } from './nedoCloth.js';

export const CLOTH = {
  step: 1 / 120, // seconds a step
  iterations: 4, // times the constraints are gone through each step
  most: 8, // steps a frame at most: a hitch is not caught up beyond this
  drag: 0.4, // a second: how fast still air stops a particle going edge on
  billow: 1.3, // a second: how much faster it stops one going face on (what fills a cape at a walk, and stills a swing)
  bend: 0.3, // how much of a fold is taken back each step (0: silk, 1: card)
  slack: 0.02, // how much further than the cloth reaches a tether lets a particle go
  friction: 0.5, // the share of its slide along a limb or the floor a particle loses each step
  thickness: 0.012, // metres the cloth is kept off what it lies on
  reach: 0.06, // metres off a limb within which a particle is looked at again each iteration
  still: 0, // metres a second: slower than this a particle is stopped dead (0: left to settle by itself, which it does)
  teleport: 1, // metres: a body that moves further in one frame has its cloth seated again
  follow: 0.08, // seconds a particle pinned by half takes to close on its target
  fastest: 30, // metres a second: no particle goes faster
  settle: 0, // steps taken at once when it is seated, so it is first seen hanging
  nedoIterations: 1, // neural optimizer passes per NeDO tick when weights are loaded
  nedoEvery: 0, // steps between NeDO ticks (0: 60 Hz fixed step count, matching faceEvery)
  nedoWeights: null, // optional parsed NEDW weights; null reads the global loader cache
  nedoMaterial: null, // optional material constants for NeDO physical gradients
  selfCollision: false, // separate non-adjacent particles closer than thickness
  selfThickness: 0, // metres for self-collision separation (0: CLOTH.thickness)
};

// ── The mesh as particles ──

export function weld(positions, eps = null) {
  const n = Math.floor(positions.length / 3);
  let size = 0;
  if (eps == null) {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++)
      for (let c = 0; c < 3; c++) {
        lo[c] = Math.min(lo[c], positions[i * 3 + c]);
        hi[c] = Math.max(hi[c], positions[i * 3 + c]);
      }
    size = n ? Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) : 0;
    // (a hundred-thousandth of its size: under a quantised mesh's own grid)
    eps = size * 1e-5;
  }
  const cell = Math.max(eps, 1e-12);
  const map = new Uint32Array(n);
  const first = [];
  const grid = new Map(); // a cell's number → the particles in it (two cells may share a number: each is still measured)
  const key = (a, b, c) => (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) | 0;
  for (let i = 0; i < n; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    const cx = Math.round(x / cell);
    const cy = Math.round(y / cell);
    const cz = Math.round(z / cell);
    let found = -1;
    // (a neighbour may be just over a cell's edge: the cells about it too)
    for (let a = -1; a <= 1 && found < 0; a++)
      for (let b = -1; b <= 1 && found < 0; b++)
        for (let c = -1; c <= 1 && found < 0; c++) {
          const list = grid.get(key(cx + a, cy + b, cz + c));
          if (!list) continue;
          for (const p of list) {
            const j = first[p] * 3;
            const dx = positions[j] - x;
            const dy = positions[j + 1] - y;
            const dz = positions[j + 2] - z;
            if (dx * dx + dy * dy + dz * dz <= eps * eps) {
              found = p;
              break;
            }
          }
        }
    if (found < 0) {
      found = first.length;
      first.push(i);
      const k = key(cx, cy, cz);
      const list = grid.get(k);
      if (list) list.push(found);
      else grid.set(k, [found]);
    }
    map[i] = found;
  }
  return { map, count: first.length, first: Uint32Array.from(first) };
}

export function topology(indices, map = null) {
  const at = (i) => (map ? map[indices[i]] : indices[i]);
  const tris = [];
  const edges = new Map(); // `a,b` (a < b) → [a, b, the corners across it…]
  const edge = (a, b, c) => {
    const k = a < b ? `${a},${b}` : `${b},${a}`;
    if (!edges.has(k)) edges.set(k, a < b ? [a, b] : [b, a]);
    edges.get(k).push(c);
  };
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const a = at(i);
    const b = at(i + 1);
    const c = at(i + 2);
    // (a triangle the weld closed to a line holds nothing)
    if (a === b || b === c || c === a) continue;
    tris.push(a, b, c);
    edge(a, b, c);
    edge(b, c, a);
    edge(c, a, b);
  }
  const out = [];
  const bends = [];
  const bent = new Set();
  for (const [a, b, c, d] of edges.values()) {
    out.push(a, b);
    if (d == null || c === d) continue;
    const k = c < d ? `${c},${d}` : `${d},${c}`;
    // (not where the two are an edge themselves, nor twice)
    if (edges.has(k) || bent.has(k)) continue;
    bent.add(k);
    bends.push(c, d);
  }
  return { tris: Uint32Array.from(tris), edges: Uint32Array.from(out), bends: Uint32Array.from(bends) };
}

export function normalsOf(x, tris, out) {
  out.fill(0);
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t] * 3;
    const b = tris[t + 1] * 3;
    const c = tris[t + 2] * 3;
    const ux = x[b] - x[a];
    const uy = x[b + 1] - x[a + 1];
    const uz = x[b + 2] - x[a + 2];
    const vx = x[c] - x[a];
    const vy = x[c + 1] - x[a + 1];
    const vz = x[c + 2] - x[a + 2];
    // (the cross product is twice the triangle's area long: a big triangle says more)
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    out[a] += nx;
    out[a + 1] += ny;
    out[a + 2] += nz;
    out[b] += nx;
    out[b + 1] += ny;
    out[b + 2] += nz;
    out[c] += nx;
    out[c + 1] += ny;
    out[c + 2] += nz;
  }
  for (let i = 0; i < out.length; i += 3) {
    const l = Math.sqrt(out[i] * out[i] + out[i + 1] * out[i + 1] + out[i + 2] * out[i + 2]);
    if (l > 1e-20) {
      out[i] /= l;
      out[i + 1] /= l;
      out[i + 2] /= l;
    } else {
      out[i] = 0;
      out[i + 1] = 1;
      out[i + 2] = 0;
    }
  }
  return out;
}

// How far along the cloth each particle is from where it is sewn on: the
// shortest way by the mesh's edges to a particle pinned whole, and which one.
// (Every way through the cloth is at least as long as the straight line, so
// holding a particle within this of that pin never asks the cloth to do what
// it couldn't.)
function tethersOf(count, edges, lengths, pins) {
  const near = new Float64Array(count).fill(Infinity);
  const anchor = new Int32Array(count).fill(-1);
  const start = new Uint32Array(count + 1);
  for (let e = 0; e < edges.length; e++) start[edges[e] + 1]++;
  for (let i = 0; i < count; i++) start[i + 1] += start[i];
  const fill = start.slice(0, count);
  const to = new Uint32Array(edges.length);
  const len = new Float64Array(edges.length);
  for (let e = 0; e < edges.length; e += 2) {
    const a = edges[e];
    const b = edges[e + 1];
    to[fill[a]] = b;
    len[fill[a]++] = lengths[e / 2];
    to[fill[b]] = a;
    len[fill[b]++] = lengths[e / 2];
  }
  for (let i = 0; i < count; i++)
    if (pins[i] >= 1) {
      near[i] = 0;
      anchor[i] = i;
    }
  // (each particle looked at again whenever a shorter way to it is found)
  const queue = [];
  const queued = new Uint8Array(count);
  for (let i = 0; i < count; i++)
    if (near[i] === 0) {
      queue.push(i);
      queued[i] = 1;
    }
  for (let q = 0; q < queue.length; q++) {
    const from = queue[q];
    queued[from] = 0;
    for (let k = start[from]; k < start[from + 1]; k++) {
      const d = near[from] + len[k];
      if (d < near[to[k]] - 1e-12) {
        near[to[k]] = d;
        anchor[to[k]] = anchor[from];
        if (!queued[to[k]]) {
          queued[to[k]] = 1;
          queue.push(to[k]);
        }
      }
    }
  }
  const out = [];
  const reach = [];
  for (let i = 0; i < count; i++)
    if (pins[i] < 1 && anchor[i] >= 0) {
      out.push(i, anchor[i]);
      reach.push(near[i]);
    }
  return { pairs: Uint32Array.from(out), reach: Float64Array.from(reach) };
}

// ── The cloth ──

export function createCloth({ positions, tris, edges, bends = new Uint32Array(0), pins }, options = {}) {
  const o = { ...CLOTH, ...options };
  const h = o.step;
  const count = Math.floor(positions.length / 3);
  const n3 = count * 3;
  const x = Float64Array.from(positions).subarray(0, n3);
  const p = Float64Array.from(x);
  const tgt = Float64Array.from(x); // the targets, as far as the steps have taken them
  const cur = Float64Array.from(x); // the targets as the last frame gave them
  const dv = new Float64Array(n3); // how far each target went in the step
  const pin = new Float64Array(count);
  const give = new Float64Array(count); // how much a particle gives way (1 free, 0 sewn)
  // A half-pinned particle is on a spring to its target that closes in its
  // own time and never swings past (critically damped: the pull and the
  // calming below are the two halves of that), the time shorter the more it
  // is pinned.
  const pull = new Float64Array(count); // the share of the way to its target it closes each step
  const calm = new Float64Array(count); // the share of its speed past its target's it loses each step
  for (let i = 0; i < count; i++) {
    const w = Math.min(1, Math.max(0, pins?.[i] ?? 0));
    pin[i] = w;
    give[i] = 1 - w;
    const rate = w >= 1 ? Infinity : w <= 0 ? 0 : (h * w) / ((1 - w) * o.follow);
    pull[i] = Math.min(1, rate * rate);
    calm[i] = Math.min(1, 2 * rate);
  }
  const lengthOf = (pairs) => {
    const out = new Float64Array(pairs.length / 2);
    for (let e = 0; e < pairs.length; e += 2) {
      const a = pairs[e] * 3;
      const b = pairs[e + 1] * 3;
      out[e / 2] = Math.hypot(positions[a] - positions[b], positions[a + 1] - positions[b + 1], positions[a + 2] - positions[b + 2]);
    }
    return out;
  };
  const allEdges = edges;
  const tether = tethersOf(count, edges, lengthOf(edges), pin);
  // (a length between two particles sewn fast is the body's to keep, not the cloth's)
  const loose = (pairs) => {
    const out = [];
    for (let e = 0; e < pairs.length; e += 2) if (give[pairs[e]] + give[pairs[e + 1]] > 0) out.push(pairs[e], pairs[e + 1]);
    return Uint32Array.from(out);
  };
  edges = loose(edges);
  bends = loose(bends);
  const edgeLen = lengthOf(edges);
  const bendLen = lengthOf(bends);
  // (the same fold taken back a step whatever the iterations: each takes its share)
  const bendEach = 1 - Math.pow(1 - Math.min(Math.max(o.bend, 0), 1), 1 / Math.max(1, o.iterations));
  const damp = Math.exp(-o.drag * h);
  const faceOn = tris?.length ? 1 - Math.exp(-o.billow * h) : 0;
  const facing = new Float64Array(faceOn > 0 ? n3 : 0); // each particle's normal
  const stillSq = (o.still * h) ** 2;
  const top = o.fastest * h; // the furthest a particle goes in a step

  let caps = new Float64Array(0); // the limbs, as far as the steps have taken them
  let capsCur = new Float64Array(0);
  let capsBy = new Float64Array(0); // how far each end went in the step
  let box = new Float64Array(0); // each limb's box, 6 a limb
  let capCount = 0;
  let near = new Int32Array(64); // (particle, limb) pairs close enough to look at this step
  let nearCount = 0;
  const plane = [0, 1, 0, 0];
  let floored = false;
  const g = [0, -9.81, 0];
  const centre = [0, 0, 0];
  let live = false;
  let acc = 0;
  let ticks = 0;
  const faceEvery = Math.max(1, Math.round(1 / 60 / h));
  const nedoEvery = o.nedoEvery > 0 ? o.nedoEvery : faceEvery;
  const nedoPasses = Math.max(1, o.nedoIterations | 0);
  const selfThickness = o.selfThickness > 0 ? o.selfThickness : o.thickness;
  let nedoState = null;
  let settling = false;
  const stats = {
    particles: count,
    edges: edges.length / 2,
    bends: bends.length / 2,
    tethers: tether.pairs.length / 2,
    constraints: edges.length / 2 + bends.length / 2 + tether.pairs.length / 2,
    solver: 'pbd',
    selfCollisions: 0,
  };
  const ensureNedo = () => {
    if (nedoState) return nedoState;
    if (!count) return null;
    nedoState = createNedoState({ positions, tris, edges: allEdges, pins: pin }, { material: o.nedoMaterial ?? undefined, initialScale: (o.nedoWeights ?? getNedoWeights())?.initialScale ?? 1e-4 });
    return nedoState;
  };

  const centreOf = (a, out) => {
    out[0] = out[1] = out[2] = 0;
    for (let i = 0; i < n3; i += 3) {
      out[0] += a[i];
      out[1] += a[i + 1];
      out[2] += a[i + 2];
    }
    if (count) {
      out[0] /= count;
      out[1] /= count;
      out[2] /= count;
    }
    return out;
  };

  // every point of `a` (3 numbers, `stride` apart, from `from`) through m
  function move(a, length, stride, m, from = 0) {
    for (let k = from; k + 2 < length; k += stride) {
      const px = a[k];
      const py = a[k + 1];
      const pz = a[k + 2];
      a[k] = m[0] * px + m[1] * py + m[2] * pz + m[3];
      a[k + 1] = m[4] * px + m[5] * py + m[6] * pz + m[7];
      a[k + 2] = m[8] * px + m[9] * py + m[10] * pz + m[11];
    }
  }

  // one pass over a set of lengths to keep: each end moved by what it gives
  function keep(pairs, lengths, k) {
    for (let e = 0, m = 0; e < pairs.length; e += 2, m++) {
      const i = pairs[e];
      const j = pairs[e + 1];
      const wi = give[i];
      const wj = give[j];
      const sum = wi + wj;
      if (sum <= 0) continue;
      const a = i * 3;
      const b = j * 3;
      const dx = x[b] - x[a];
      const dy = x[b + 1] - x[a + 1];
      const dz = x[b + 2] - x[a + 2];
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (len < 1e-12) continue;
      const c = ((len - lengths[m]) / len) * (k / sum);
      x[a] += dx * c * wi;
      x[a + 1] += dy * c * wi;
      x[a + 2] += dz * c * wi;
      x[b] -= dx * c * wj;
      x[b + 1] -= dy * c * wj;
      x[b + 2] -= dz * c * wj;
    }
  }

  // nothing further from its pin than the cloth between them reaches
  function hold() {
    const { pairs, reach } = tether;
    const slack = 1 + o.slack;
    for (let e = 0, m = 0; e < pairs.length; e += 2, m++) {
      const a = pairs[e] * 3;
      const b = pairs[e + 1] * 3;
      const dx = x[a] - x[b];
      const dy = x[a + 1] - x[b + 1];
      const dz = x[a + 2] - x[b + 2];
      const far = reach[m] * slack;
      const sq = dx * dx + dy * dy + dz * dz;
      if (sq <= far * far) continue;
      const k = far / Math.sqrt(sq);
      x[a] = x[b] + dx * k;
      x[a + 1] = x[b + 1] + dy * k;
      x[a + 2] = x[b + 2] + dz * k;
    }
  }

  // the particles near a limb, found once a step: the iterations look at these alone
  function gather() {
    nearCount = 0;
    if (!capCount) return;
    // (each limb's box first: most particles are nowhere near most limbs)
    for (let c = 0; c < capCount; c++) {
      const k = c * 7;
      const r = caps[k + 6] + o.thickness + o.reach;
      for (let e = 0; e < 3; e++) {
        box[c * 6 + e] = Math.min(caps[k + e], caps[k + 3 + e]) - r;
        box[c * 6 + 3 + e] = Math.max(caps[k + e], caps[k + 3 + e]) + r;
      }
    }
    for (let i = 0; i < count; i++) {
      if (give[i] <= 0) continue;
      const a = i * 3;
      const qx = x[a];
      const qy = x[a + 1];
      const qz = x[a + 2];
      for (let c = 0; c < capCount; c++) {
        const m = c * 6;
        if (qx < box[m] || qy < box[m + 1] || qz < box[m + 2] || qx > box[m + 3] || qy > box[m + 4] || qz > box[m + 5]) continue;
        const k = c * 7;
        const r = caps[k + 6] + o.thickness + o.reach;
        const abx = caps[k + 3] - caps[k];
        const aby = caps[k + 4] - caps[k + 1];
        const abz = caps[k + 5] - caps[k + 2];
        const px = x[a] - caps[k];
        const py = x[a + 1] - caps[k + 1];
        const pz = x[a + 2] - caps[k + 2];
        const ll = abx * abx + aby * aby + abz * abz;
        let t = ll > 1e-18 ? (px * abx + py * aby + pz * abz) / ll : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = px - abx * t;
        const dy = py - aby * t;
        const dz = pz - abz * t;
        if (dx * dx + dy * dy + dz * dz >= r * r) continue;
        if (nearCount * 2 + 2 > near.length) {
          const more = new Int32Array(near.length * 2);
          more.set(near);
          near = more;
        }
        near[nearCount * 2] = i;
        near[nearCount * 2 + 1] = c;
        nearCount++;
      }
    }
  }

  // out of every limb and off the floor; on the step's last pass, the slide
  // along what it touches slowed (the limb's own way taken off first, so a
  // cloth lying on an arm is carried by it)
  function clear(last) {
    const mu = o.friction;
    const skin = o.thickness * 0.25;
    for (let m = 0; m < nearCount; m++) {
      const i = near[m * 2];
      const k = near[m * 2 + 1] * 7;
      const a = i * 3;
      const r = caps[k + 6] + o.thickness;
      const abx = caps[k + 3] - caps[k];
      const aby = caps[k + 4] - caps[k + 1];
      const abz = caps[k + 5] - caps[k + 2];
      const px = x[a] - caps[k];
      const py = x[a + 1] - caps[k + 1];
      const pz = x[a + 2] - caps[k + 2];
      const ll = abx * abx + aby * aby + abz * abz;
      let t = ll > 1e-18 ? (px * abx + py * aby + pz * abz) / ll : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      let nx = px - abx * t;
      let ny = py - aby * t;
      let nz = pz - abz * t;
      const sq = nx * nx + ny * ny + nz * nz;
      const touch = last ? r + skin : r;
      if (sq >= touch * touch) continue;
      const d = Math.sqrt(sq);
      if (d > 1e-9) {
        nx /= d;
        ny /= d;
        nz /= d;
      } else {
        // (on the limb's own line: out against the fall)
        const gl = Math.hypot(g[0], g[1], g[2]) || 1;
        nx = -g[0] / gl;
        ny = -g[1] / gl;
        nz = -g[2] / gl;
      }
      if (d < r) {
        const out = (r - d) * give[i];
        x[a] += nx * out;
        x[a + 1] += ny * out;
        x[a + 2] += nz * out;
      }
      if (last && mu > 0) {
        const sx = x[a] - p[a] - (capsBy[k] + (capsBy[k + 3] - capsBy[k]) * t);
        const sy = x[a + 1] - p[a + 1] - (capsBy[k + 1] + (capsBy[k + 4] - capsBy[k + 1]) * t);
        const sz = x[a + 2] - p[a + 2] - (capsBy[k + 2] + (capsBy[k + 5] - capsBy[k + 2]) * t);
        const along = sx * nx + sy * ny + sz * nz;
        p[a] += (sx - nx * along) * mu;
        p[a + 1] += (sy - ny * along) * mu;
        p[a + 2] += (sz - nz * along) * mu;
      }
    }
    if (!floored) return;
    const [nx, ny, nz, at] = plane;
    for (let i = 0; i < count; i++) {
      if (give[i] <= 0) continue;
      const a = i * 3;
      const up = x[a] * nx + x[a + 1] * ny + x[a + 2] * nz - at - o.thickness;
      if (up >= (last ? skin : 0)) continue;
      if (up < 0) {
        const out = -up * give[i];
        x[a] += nx * out;
        x[a + 1] += ny * out;
        x[a + 2] += nz * out;
      }
      if (last && mu > 0) {
        const sx = x[a] - p[a];
        const sy = x[a + 1] - p[a + 1];
        const sz = x[a + 2] - p[a + 2];
        const along = sx * nx + sy * ny + sz * nz;
        p[a] += (sx - nx * along) * mu;
        p[a + 1] += (sy - ny * along) * mu;
        p[a + 2] += (sz - nz * along) * mu;
      }
    }
  }

  // one step: the targets and limbs on by `f` of the way they have left to go
  function advance(f) {
    for (let k = 0; k < n3; k++) {
      const d = (cur[k] - tgt[k]) * f;
      dv[k] = d;
      tgt[k] += d;
    }
    for (let c = 0; c < capCount; c++) {
      const k = c * 7;
      for (let e = 0; e < 6; e++) {
        const d = (capsCur[k + e] - caps[k + e]) * f;
        capsBy[k + e] = d;
        caps[k + e] += d;
      }
      caps[k + 6] = capsCur[k + 6];
    }
    // (which way each particle faces, found by the steps' own count and not
    // the frames': the same cloth at any frame rate; sixty times a second is
    // as often as a cape turns its face)
    const tick = ticks++;
    if (faceOn > 0 && tick % faceEvery === 0) normalsOf(x, tris, facing);
    const gx = g[0] * h * h;
    const gy = g[1] * h * h;
    const gz = g[2] * h * h;
    for (let i = 0; i < count; i++) {
      const a = i * 3;
      const w = pin[i];
      if (w >= 1) {
        p[a] = x[a];
        p[a + 1] = x[a + 1];
        p[a + 2] = x[a + 2];
        x[a] = tgt[a];
        x[a + 1] = tgt[a + 1];
        x[a + 2] = tgt[a + 2];
        continue;
      }
      let vx = (x[a] - p[a]) * damp;
      let vy = (x[a + 1] - p[a + 1]) * damp;
      let vz = (x[a + 2] - p[a + 2]) * damp;
      if (faceOn > 0) {
        const along = (vx * facing[a] + vy * facing[a + 1] + vz * facing[a + 2]) * faceOn;
        vx -= facing[a] * along;
        vy -= facing[a + 1] * along;
        vz -= facing[a + 2] * along;
      }
      const k = pull[i];
      if (k > 0) {
        // (its speed toward its target's, by as much as stops the pull below swinging it past)
        const c = calm[i];
        vx += (dv[a] - vx) * c;
        vy += (dv[a + 1] - vy) * c;
        vz += (dv[a + 2] - vz) * c;
      }
      const sq = vx * vx + vy * vy + vz * vz;
      if (sq > top * top) {
        const s = top / Math.sqrt(sq);
        vx *= s;
        vy *= s;
        vz *= s;
      }
      p[a] = x[a];
      p[a + 1] = x[a + 1];
      p[a + 2] = x[a + 2];
      x[a] += vx + gx;
      x[a + 1] += vy + gy;
      x[a + 2] += vz + gz;
      if (k > 0) {
        x[a] += (tgt[a] - x[a]) * k;
        x[a + 1] += (tgt[a + 1] - x[a + 1]) * k;
        x[a + 2] += (tgt[a + 2] - x[a + 2]) * k;
      }
    }
    const weights = o.nedoWeights ?? getNedoWeights();
    const useNedo = Boolean(weights) && !settling && tick % nedoEvery === 0;
    let ns = null;
    if (useNedo) {
      ns = ensureNedo();
      if (ns) {
        stats.solver = 'nedo';
        ns.inertial.set(x);
        ns.startX.set(x);
        // Floor logScale once per neural tick so a settled garment responds immediately to new motion.
        const minLive = Math.log(ns.initialScale);
        for (let c = 0; c < 3; c++) if (ns.logScale[c] < minLive) ns.logScale[c] = minLive;
        const maxStep = Math.min(top, 0.03);
        for (let it = 0; it < nedoPasses; it++) nedoStep(x, ns.inertial, tgt, give, weights, ns, { dt: h, gravity: g, maxStep });
        for (let i = 0; i < count; i++) {
          if (pin[i] < 1) continue;
          const a = i * 3;
          x[a] = tgt[a];
          x[a + 1] = tgt[a + 1];
          x[a + 2] = tgt[a + 2];
        }
      }
    } else if (!weights) {
      stats.solver = 'pbd';
    }
    const wantSelf = o.selfCollision || Boolean(weights);
    if (wantSelf) ns = ensureNedo();
    gather();
    let selfHits = 0;
    for (let it = 0; it < o.iterations; it++) {
      keep(edges, edgeLen, 1);
      if (bendEach > 0) keep(bends, bendLen, bendEach);
      hold();
      if (wantSelf && ns && it === o.iterations - 1) selfHits = resolveSelfCollisions(x, give, ns, selfThickness);
      clear(it === o.iterations - 1);
    }
    stats.selfCollisions = selfHits;
    if (useNedo && ns) {
      // Feed the constraint-projected accepted displacement back into NeDO's history.
      for (let i = 0; i < count; i++) {
        if (give[i] <= 0) continue;
        const a = i * 3;
        ns.lastUpdate[a] = x[a] - ns.startX[a];
        ns.lastUpdate[a + 1] = x[a + 1] - ns.startX[a + 1];
        ns.lastUpdate[a + 2] = x[a + 2] - ns.startX[a + 2];
      }
    }
    for (let i = 0; i < count; i++) {
      if (give[i] <= 0) continue;
      const a = i * 3;
      const vx = x[a] - p[a];
      const vy = x[a + 1] - p[a + 1];
      const vz = x[a + 2] - p[a + 2];
      // (slower than anything seen: at rest, so a hanging cloth is still and not a shimmer)
      if (vx * vx + vy * vy + vz * vz < stillSq) {
        p[a] = x[a];
        p[a + 1] = x[a + 1];
        p[a + 2] = x[a + 2];
      }
    }
  }

  function seat() {
    x.set(cur);
    p.set(cur);
    tgt.set(cur);
    dv.fill(0);
    caps.set(capsCur);
    capsBy.fill(0);
    acc = 0;
    ticks = 0;
    live = true;
    if (nedoState) resetNedoHistory(nedoState);
    settling = true;
    for (let i = 0; i < o.settle; i++) advance(1);
    settling = false;
  }

  return {
    count,
    x,
    pins: pin,
    stats,
    get nedoActive() {
      return Boolean(o.nedoWeights ?? getNedoWeights());
    },
    step(dt, { targets, capsules = null, capsuleCount = capsules ? Math.floor(capsules.length / 7) : 0, floor = null, gravity = null } = {}) {
      if (!targets) return 0;
      for (let k = 0; k < n3; k++) if (!Number.isFinite(targets[k])) return 0;
      const wx = centre[0];
      const wy = centre[1];
      const wz = centre[2];
      for (let k = 0; k < n3; k++) cur[k] = targets[k];
      centreOf(cur, centre);
      if (capsuleCount !== capCount) {
        capCount = capsuleCount;
        caps = new Float64Array(capCount * 7);
        capsCur = new Float64Array(capCount * 7);
        capsBy = new Float64Array(capCount * 7);
        box = new Float64Array(capCount * 6);
        for (let k = 0; k < capCount * 7; k++) caps[k] = capsules[k];
      }
      for (let k = 0; k < capCount * 7; k++) capsCur[k] = capsules[k];
      floored = Boolean(floor);
      if (floor) for (let k = 0; k < 4; k++) plane[k] = floor[k];
      if (gravity) for (let k = 0; k < 3; k++) g[k] = gravity[k];
      const jumped = live && Math.hypot(centre[0] - wx, centre[1] - wy, centre[2] - wz) > o.teleport;
      if (!live || jumped) {
        seat();
        return 0;
      }
      if (!(dt > 0)) return 0;
      acc += dt;
      const span = acc;
      let n = Math.floor(acc / h + 1e-7);
      const late = n > o.most;
      if (late) n = o.most;
      for (let i = 0; i < n; i++) advance(late ? 1 / (n - i) : Math.min(1, h / Math.max(span - i * h, h)));
      acc = late ? 0 : Math.max(0, acc - n * h);
      return n;
    },
    reset() {
      live = false;
    },
    carry(m) {
      if (!live) return;
      for (const a of [x, p, tgt]) move(a, n3, 3, m);
      if (nedoState) carryNedoHistory(nedoState, m);
      move(caps, capCount * 7, 7, m);
      move(caps, capCount * 7, 7, m, 3);
      move(centre, 3, 3, m);
    },
    drawn(out) {
      const k = live ? Math.min(1, acc / h) : 0;
      for (let i = 0; i < n3; i++) out[i] = x[i] + (x[i] - p[i]) * k;
      return out;
    },
    energy() {
      let e = 0;
      for (let i = 0; i < count; i++) {
        if (give[i] <= 0) continue;
        const a = i * 3;
        e += (x[a] - p[a]) ** 2 + (x[a + 1] - p[a + 1]) ** 2 + (x[a + 2] - p[a + 2]) ** 2;
      }
      return (0.5 * e) / (h * h);
    },
    stretch() {
      let worst = 0;
      for (let e = 0, m = 0; e < edges.length; e += 2, m++) {
        if (give[edges[e]] + give[edges[e + 1]] <= 0 || edgeLen[m] < 1e-12) continue;
        const a = edges[e] * 3;
        const b = edges[e + 1] * 3;
        worst = Math.max(worst, Math.hypot(x[a] - x[b], x[a + 1] - x[b + 1], x[a + 2] - x[b + 2]) / edgeLen[m] - 1);
      }
      return worst;
    },
  };
}

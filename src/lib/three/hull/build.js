// Hard-surface structure built in code: the shapes a station, a gate or a
// wreck is put together from, each with real edges (every box is chamfered,
// every turned profile creased where it turns), UVs laid at one texel
// density whatever the part's size, and its own paint in a vertex colour, so
// a whole structure is a handful of meshes, one a material (`slot`). Pure:
// numbers in, typed arrays out, no three.js, so a plan can be run for its
// bounds alone (`dry`) by code that draws nothing, and in a worker.
//
//   createHull({ detail, texel, seed, dry }) → hull
//     detail: 1 the whole thing; under 1 fewer segments round, and under FINE the `fine` parts left out
//     texel: UV units a unit of length (a material's maps repeat once a 1 / texel)
//     dry: nothing is made but the bounds
//   hull.at(pos, rot, fn, scale)   fn's parts placed at pos, turned by the Euler rot (XYZ), scaled
//   hull.fine(fn)                  fn's parts only at detail FINE and over
//   hull.box(slot, [w, h, d], { bevel, color })            a chamfered box about the origin
//   hull.lathe(slot, profile, { seg, arc, start, color, soft })
//       profile: [[r, y], …] turned about y, a crease at every point (soft: none), its
//       outside to the right of its way: bottom to top draws an outside wall
//   hull.cyl(slot, r, len, { seg, r2, bevel, color, open })  along y; r2 its other end's radius
//   hull.ring(slot, R, w, h, { seg, bevel, color, arc, start })  a band of w by h at radius R
//   hull.beam(slot, a, b, r, { seg, color, square })       a strut from a to b
//   hull.quad(slot, a, b, c, d, { color, uv })             one face, a b c d going round
//   hull.pane(slot, w, h, { color })                        a window's glass looking down +z, its UV a unit its height
//   hull.band(slot, w, h, { cell: [cw, ch], at: [u0, v0], color })
//       a face looking down +z, its UV counting cells (u0 … u0 + w / cw, v0 … v0 + h / ch) whatever the texel:
//       a facade's window rows as one quad (materials.js's RoomMaterial with `cells`)
//   hull.plates(slot, w, h, { min, lift, gap, tone, color, thick })
//       a face (x by y, looking down +z) covered in raised plates of many sizes, a gap between them
//   hull.lit(slot, o, u, v, { nu, nv, light, tone })      a face cut fine, each corner coloured by light(p, n)
//   hull.point(p), hull.way(v), hull.scale                a point, a direction and a length of the frame, in the hull's space
//   hull.claim(p, r)               room kept in the bounds for something made elsewhere (a rock)
//   hull.rand()                    the hull's own seeded random, 0…1
//   hull.bounds                    { min: [x, y, z], max: [x, y, z] } of all so far
//   hull.done() → { slots: { [slot]: { position, normal, uv, color } }, bounds, triangles }
//
// A colour is linear [r, g, b]; over 1 for a part that gives light.

const TAU = Math.PI * 2;
export const FINE = 0.7; // (the detail the small parts are made from)

export function seeded(seed) {
  let s = [...String(seed)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// a 3 × 3 turn from an Euler, three.js's order (XYZ)
function turnOf([x = 0, y = 0, z = 0]) {
  const [a, b, c, d, e, f] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  return [c * e, -c * f, d, a * f + b * e * d, a * e - b * f * d, -b * c, b * f - a * e * d, b * e + a * f * d, a * c];
}
const mul3 = (m, n) => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => m[i * 3] * n[j] + m[i * 3 + 1] * n[3 + j] + m[i * 3 + 2] * n[6 + j]));
const turn = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const unit = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const WHITE = [1, 1, 1];

export function createHull({ detail = 1, texel = 1, seed = 'hull', dry = false } = {}) {
  // (the random a part draws from is its own: every frame, fine part and plated face forks the stream, so
  // what one part draws, or a lighter cut leaves out, never moves the next part's)
  let stream = seeded(seed);
  const rand = () => stream();
  const forked = (fn) => {
    const was = stream;
    stream = seeded(was());
    fn();
    stream = was;
  };
  const slots = new Map();
  const bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  let frame = { m: [1, 0, 0, 0, 1, 0, 0, 0, 1], p: [0, 0, 0], s: 1 };
  let triangles = 0;
  // a slot's numbers, in arrays that double as they fill (a station is a hundred thousand corners)
  const slotOf = (name) => {
    let s = slots.get(name);
    if (!s) slots.set(name, (s = { n: 0, cap: 3072, position: new Float32Array(9216), normal: new Float32Array(9216), uv: new Float32Array(6144), color: new Float32Array(9216) }));
    return s;
  };
  const room = (s) => {
    if (s.n + 3 <= s.cap) return;
    s.cap *= 2;
    for (const [k, w] of [
      ['position', 3],
      ['normal', 3],
      ['uv', 2],
      ['color', 3],
    ]) {
      const a = new Float32Array(s.cap * w);
      a.set(s[k]);
      s[k] = a;
    }
  };
  const place = (v) => {
    const { m, p, s } = frame;
    return [(m[0] * v[0] + m[1] * v[1] + m[2] * v[2]) * s + p[0], (m[3] * v[0] + m[4] * v[1] + m[5] * v[2]) * s + p[1], (m[6] * v[0] + m[7] * v[1] + m[8] * v[2]) * s + p[2]];
  };
  // one corner written: its place (the bounds grown by it), its normal turned, its UV at the texel density
  const corner = (s, at, v, nrm, uv, c, k) => {
    const { m, p, s: sc } = frame;
    const x = (m[0] * v[0] + m[1] * v[1] + m[2] * v[2]) * sc + p[0];
    const y = (m[3] * v[0] + m[4] * v[1] + m[5] * v[2]) * sc + p[1];
    const z = (m[6] * v[0] + m[7] * v[1] + m[8] * v[2]) * sc + p[2];
    if (x < bounds.min[0]) bounds.min[0] = x;
    if (y < bounds.min[1]) bounds.min[1] = y;
    if (z < bounds.min[2]) bounds.min[2] = z;
    if (x > bounds.max[0]) bounds.max[0] = x;
    if (y > bounds.max[1]) bounds.max[1] = y;
    if (z > bounds.max[2]) bounds.max[2] = z;
    if (!s) return;
    const i = at * 3;
    s.position[i] = x;
    s.position[i + 1] = y;
    s.position[i + 2] = z;
    s.normal[i] = m[0] * nrm[0] + m[1] * nrm[1] + m[2] * nrm[2];
    s.normal[i + 1] = m[3] * nrm[0] + m[4] * nrm[1] + m[5] * nrm[2];
    s.normal[i + 2] = m[6] * nrm[0] + m[7] * nrm[1] + m[8] * nrm[2];
    s.uv[at * 2] = uv[0] * k;
    s.uv[at * 2 + 1] = uv[1] * k;
    s.color[i] = c[0];
    s.color[i + 1] = c[1];
    s.color[i + 2] = c[2];
  };
  const grow = (p) => {
    for (let i = 0; i < 3; i++) {
      if (p[i] < bounds.min[i]) bounds.min[i] = p[i];
      if (p[i] > bounds.max[i]) bounds.max[i] = p[i];
    }
  };
  // one triangle, in the frame's space; `color` one colour, or one a corner
  const tri = (slot, a, b, c, na, nb, nc, ua, ub, uc, color) => {
    triangles++;
    const s = dry ? null : slotOf(slot);
    if (s) room(s);
    const k = frame.s * texel;
    const each = Array.isArray(color[0]);
    const at = s ? s.n : 0;
    corner(s, at, a, na, ua, each ? color[0] : color, k);
    corner(s, at + 1, b, nb, ub, each ? color[1] : color, k);
    corner(s, at + 2, c, nc, uc, each ? color[2] : color, k);
    if (s) s.n += 3;
  };
  // a flat UV for a point by the way its face looks: the two axes across it
  const flatUV = (p, n, o) => {
    const ax = Math.abs(n[0]);
    const ay = Math.abs(n[1]);
    const az = Math.abs(n[2]);
    if (ax >= ay && ax >= az) return [p[2] + o[0], p[1] + o[1]];
    if (ay >= az) return [p[0] + o[0], p[2] + o[1]];
    return [p[0] + o[0], p[1] + o[1]];
  };
  // a flat face of three or four corners, wound so it looks along n
  const face = (slot, pts, n, color, o) => {
    const [a, b, c] = pts;
    const cross = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
    const flip = cross[0] * n[0] + cross[1] * n[1] + cross[2] * n[2] < 0;
    const q = flip ? [...pts].reverse() : pts;
    const uv = q.map((p) => flatUV(p, n, o));
    tri(slot, q[0], q[1], q[2], n, n, n, uv[0], uv[1], uv[2], color);
    if (q.length === 4) tri(slot, q[0], q[2], q[3], n, n, n, uv[0], uv[2], uv[3], color);
  };
  const offset = () => [rand() * 7, rand() * 7]; // (each part starts somewhere else on its material, so no two tile alike)
  const segs = (n, min = 6) => Math.max(min, Math.round(n * Math.min(1, 0.4 + 0.6 * detail)));

  const hull = {
    detail,
    rand,
    bounds,
    at(pos, rot, fn, scale = 1) {
      const was = frame;
      const m = rot ? turnOf(rot) : [1, 0, 0, 0, 1, 0, 0, 0, 1];
      frame = { m: mul3(was.m, m), p: place(pos), s: was.s * scale };
      forked(() => fn(hull));
      frame = was;
      return hull;
    },
    fine(fn) {
      forked(() => detail >= FINE && fn(hull));
      return hull;
    },
    quad(slot, a, b, c, d, { color = WHITE } = {}) {
      const n = unit([(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])]);
      face(slot, d ? [a, b, c, d] : [a, b, c], n, color, [0, 0]);
      return hull;
    },
    // a window's glass, w by h looking down +z about the origin: its UV a unit its height whatever the
    // hull's texel (u from 0 to w / h, v from 0 to 1), for a room drawn behind it (materials.js's RoomMaterial)
    pane(slot, w, h, { color = WHITE } = {}) {
      const k = frame.s * texel;
      const [a, b, c, d] = [
        [-w / 2, -h / 2, 0],
        [w / 2, -h / 2, 0],
        [w / 2, h / 2, 0],
        [-w / 2, h / 2, 0],
      ];
      const uv = (p) => [(p[0] + w / 2) / h / k, (p[1] + h / 2) / h / k];
      const n = [0, 0, 1];
      tri(slot, a, b, c, n, n, n, uv(a), uv(b), uv(c), color);
      tri(slot, a, c, d, n, n, n, uv(a), uv(c), uv(d), color);
      return hull;
    },
    band(slot, w, h, { cell = [1, 1], at = [0, 0], color = WHITE } = {}) {
      const k = frame.s * texel;
      const [a, b, c, d] = [
        [-w / 2, -h / 2, 0],
        [w / 2, -h / 2, 0],
        [w / 2, h / 2, 0],
        [-w / 2, h / 2, 0],
      ];
      const uv = (p) => [(at[0] + (p[0] + w / 2) / cell[0]) / k, (at[1] + (p[1] + h / 2) / cell[1]) / k];
      const n = [0, 0, 1];
      tri(slot, a, b, c, n, n, n, uv(a), uv(b), uv(c), color);
      tri(slot, a, c, d, n, n, n, uv(a), uv(c), uv(d), color);
      return hull;
    },
    // a flat face o + u·s + v·t cut nu by nv, each corner's colour asked of `light(point, normal)`: a wall a
    // lamp's pool falls across (the colour is the light there, baked)
    lit(slot, o, u, v, { nu = 6, nv = 6, light, tone = WHITE, flip = false } = {}) {
      let n = unit([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
      if (flip) n = [-n[0], -n[1], -n[2]];
      const [cu, cv] = [Math.max(1, Math.round(nu * Math.min(1, detail + 0.25))), Math.max(1, Math.round(nv * Math.min(1, detail + 0.25)))];
      const off = offset();
      const P = (i, j) => [o[0] + (u[0] * i) / cu + (v[0] * j) / cv, o[1] + (u[1] * i) / cu + (v[1] * j) / cv, o[2] + (u[2] * i) / cu + (v[2] * j) / cv];
      const C = (p) => {
        const l = light(p, n);
        return [l[0] * tone[0], l[1] * tone[1], l[2] * tone[2]];
      };
      for (let i = 0; i < cu; i++)
        for (let j = 0; j < cv; j++) {
          const q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)];
          if (flip) q.reverse();
          const uv = q.map((p) => flatUV(p, n, off));
          const c = q.map(C);
          tri(slot, q[0], q[1], q[2], n, n, n, uv[0], uv[1], uv[2], [c[0], c[1], c[2]]);
          tri(slot, q[0], q[2], q[3], n, n, n, uv[0], uv[2], uv[3], [c[0], c[2], c[3]]);
        }
      return hull;
    },
    // the place and the way of a point of the frame, in the whole hull's space (a mouth, a lamp)
    point: (p) => place(p),
    way: (v) => turn(frame.m, v),
    get scale() {
      return frame.s;
    },
    claim(p, r = 0) {
      const c = place(p);
      grow([c[0] - r * frame.s, c[1] - r * frame.s, c[2] - r * frame.s]);
      grow([c[0] + r * frame.s, c[1] + r * frame.s, c[2] + r * frame.s]);
      return hull;
    },
    box(slot, [w, h, d], { bevel = null, color = WHITE } = {}) {
      const c = Math.min(bevel ?? Math.min(w, h, d) * 0.08, Math.min(w, h, d) * 0.45);
      const half = [w / 2, h / 2, d / 2];
      const o = offset();
      const corner = (sx, sy, sz, on) => [sx * (half[0] - (on === 0 ? 0 : c)), sy * (half[1] - (on === 1 ? 0 : c)), sz * (half[2] - (on === 2 ? 0 : c))];
      const S = [-1, 1];
      // the six faces
      for (let axis = 0; axis < 3; axis++)
        for (const s of S) {
          const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
          const pt = (su, sv) => {
            const sign = [0, 0, 0];
            sign[axis] = s;
            sign[u] = su;
            sign[v] = sv;
            return corner(sign[0], sign[1], sign[2], axis);
          };
          const n = [0, 0, 0];
          n[axis] = s;
          face(slot, [pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1)], n, color, o);
        }
      if (c <= 0 || detail < 0.5) return hull;
      // the twelve chamfers: between the faces of axes a and b, running along the third
      for (let a = 0; a < 3; a++)
        for (let b = a + 1; b < 3; b++) {
          const along = 3 - a - b;
          for (const sa of S)
            for (const sb of S) {
              const pt = (on, sl) => {
                const sign = [0, 0, 0];
                sign[a] = sa;
                sign[b] = sb;
                sign[along] = sl;
                return corner(sign[0], sign[1], sign[2], on);
              };
              const n = [0, 0, 0];
              n[a] = sa * Math.SQRT1_2;
              n[b] = sb * Math.SQRT1_2;
              face(slot, [pt(a, -1), pt(a, 1), pt(b, 1), pt(b, -1)], n, color, o);
            }
        }
      // the eight corners
      const k = 1 / Math.sqrt(3);
      for (const sx of S) for (const sy of S) for (const sz of S) face(slot, [corner(sx, sy, sz, 0), corner(sx, sy, sz, 1), corner(sx, sy, sz, 2)], [sx * k, sy * k, sz * k], color, o);
      return hull;
    },
    lathe(slot, profile, { seg = 24, arc = TAU, start = 0, color = WHITE, soft = false } = {}) {
      const n = segs(seg, arc < TAU ? 1 : 6);
      const o = offset();
      // each stretch of the profile's own normal, in its plane: (dy, −dr), the outside to the right of its way
      const flat = [];
      for (let i = 0; i + 1 < profile.length; i++) {
        const dr = profile[i + 1][0] - profile[i][0];
        const dy = profile[i + 1][1] - profile[i][1];
        const l = Math.hypot(dr, dy) || 1;
        flat.push([dy / l, -dr / l]);
      }
      const at = (i, j) => (soft ? unit2([(flat[Math.max(0, i - 1)][0] + flat[Math.min(flat.length - 1, i)][0]) / 2, (flat[Math.max(0, i - 1)][1] + flat[Math.min(flat.length - 1, i)][1]) / 2]) : flat[j]);
      let run = 0;
      for (let i = 0; i + 1 < profile.length; i++) {
        const [r0, y0] = profile[i];
        const [r1, y1] = profile[i + 1];
        const len = Math.hypot(r1 - r0, y1 - y0);
        if (len < 1e-9) continue;
        const n0 = at(i, i);
        const n1 = at(i + 1, i);
        const cap = Math.abs(y1 - y0) < 1e-9; // (a flat cap takes a flat UV, so its plating is not pinched to the middle)
        const rm = Math.max(r0, r1);
        for (let k = 0; k < n; k++) {
          const a0 = start + (arc * k) / n;
          const a1 = start + (arc * (k + 1)) / n;
          const [c0, s0, c1, s1] = [Math.cos(a0), Math.sin(a0), Math.cos(a1), Math.sin(a1)];
          const p00 = [r0 * c0, y0, r0 * s0];
          const p01 = [r0 * c1, y0, r0 * s1];
          const p10 = [r1 * c0, y1, r1 * s0];
          const p11 = [r1 * c1, y1, r1 * s1];
          const m00 = [n0[0] * c0, n0[1], n0[0] * s0];
          const m01 = [n0[0] * c1, n0[1], n0[0] * s1];
          const m10 = [n1[0] * c0, n1[1], n1[0] * s0];
          const m11 = [n1[0] * c1, n1[1], n1[0] * s1];
          const uv = cap ? (p) => [p[0] + o[0], p[2] + o[1]] : (p, a, v) => [a * rm + o[0], v + o[1]];
          const u00 = uv(p00, a0, run);
          const u01 = uv(p01, a1, run);
          const u10 = uv(p10, a0, run + len);
          const u11 = uv(p11, a1, run + len);
          if (r1 > 1e-9) tri(slot, p00, p10, p11, m00, m10, m11, u00, u10, u11, color);
          if (r0 > 1e-9) tri(slot, p00, p11, p01, m00, m11, m01, u00, u11, u01, color);
        }
        run += len;
      }
      return hull;
    },
    cyl(slot, r, len, { seg = 24, r2 = r, bevel = null, color = WHITE, open = false, arc = TAU, start = 0 } = {}) {
      const c = Math.min(bevel ?? Math.min(r, r2) * 0.06, len * 0.3);
      const y = len / 2;
      const wall = [
        [r - c, -y],
        [r, -y + c],
        [r2, y - c],
        [r2 - c, y],
      ];
      return hull.lathe(slot, open ? wall : [[0, -y], ...wall, [0, y]], { seg, color, arc, start });
    },
    ring(slot, R, w, h, { seg = 48, bevel = null, color = WHITE, arc = TAU, start = 0 } = {}) {
      const c = Math.min(bevel ?? Math.min(w, h) * 0.12, Math.min(w, h) * 0.45);
      const [a, b] = [w / 2, h / 2];
      const p = [
        [R - a + c, -b],
        [R + a - c, -b],
        [R + a, -b + c],
        [R + a, b - c],
        [R + a - c, b],
        [R - a + c, b],
        [R - a, b - c],
        [R - a, -b + c],
        [R - a + c, -b],
      ];
      return hull.lathe(slot, p, { seg, color, arc, start });
    },
    beam(slot, a, b, r, { seg = 8, color = WHITE, square = false } = {}) {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const len = Math.hypot(d[0], d[1], d[2]);
      if (len < 1e-9) return hull;
      // (the turn that takes +y onto the strut's way: about z, then about x)
      const rot = [Math.atan2(d[2], d[1]), 0, Math.atan2(-d[0], Math.hypot(d[1], d[2]))];
      return hull.at([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], rot, (h) => (square ? h.box(slot, [r * 2, len, r * 2], { color, bevel: r * 0.25 }) : h.cyl(slot, r, len, { seg, color, bevel: 0 })));
    },
    plates(slot, w, h, { min = 0.5, lift = 0.02, gap = 0.012, tone = 0.08, color = WHITE, thick = 0.03 } = {}) {
      const todo = [{ x: -w / 2, y: -h / 2, w, h, depth: 0 }];
      forked(() => {
        while (todo.length) {
          const p = todo.pop();
          const across = p.w >= p.h;
          const side = across ? p.w : p.h;
          if (side < min * 2 || (p.depth > 2 && rand() < 0.18 + p.depth * 0.06) || detail < FINE) {
            const t = 1 - tone + rand() * tone * 2;
            const up = thick + rand() * lift;
            hull.at([p.x + p.w / 2, p.y + p.h / 2, up / 2], null, (q) => q.box(slot, [p.w - gap, p.h - gap, up], { bevel: Math.min(gap * 1.2, up * 0.45), color: [color[0] * t, color[1] * t, color[2] * t] }));
            continue;
          }
          const cut = Math.max(min, Math.min(side - min, side * (0.33 + rand() * 0.34)));
          const d = p.depth + 1;
          if (across) todo.push({ x: p.x, y: p.y, w: cut, h: p.h, depth: d }, { x: p.x + cut, y: p.y, w: p.w - cut, h: p.h, depth: d });
          else todo.push({ x: p.x, y: p.y, w: p.w, h: cut, depth: d }, { x: p.x, y: p.y + cut, w: p.w, h: p.h - cut, depth: d });
        }
      });
      return hull;
    },
    done() {
      const out = {};
      for (const [name, s] of slots) out[name] = { position: s.position.slice(0, s.n * 3), normal: s.normal.slice(0, s.n * 3), uv: s.uv.slice(0, s.n * 2), color: s.color.slice(0, s.n * 3) };
      return { slots: out, bounds, triangles };
    },
    get triangles() {
      return triangles;
    },
  };
  return hull;
}

const unit2 = (v) => {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
};

// The planet's six faces and their quadtree: one cube-sphere, equi-angular,
// shared by the engine's chunks (./chunk.js) and the geology bake's tiles, so
// a chunk at (face, level, i, j) reads exactly the bake tile under it
// (docs/superpowers/specs/2026-12-16-astra-planet-engine-design.md).
//
// The faces, each as (normal, u, v) with u × v = normal (outward, so a grid
// walked +u then +v winds counter-clockwise seen from outside):
//   0 +X: u −Z, v +Y    1 −X: u +Z, v +Y
//   2 +Y: u +X, v −Z    3 −Y: u +X, v +Z
//   4 +Z: u +X, v +Y    5 −Z: u −X, v +Y
// A face's coordinates (s, t) run −1…1 along u and v. The cube point is
// normal + a·u + b·v with a = tan(s·π/4), b = tan(t·π/4) (equi-angular: a
// step in s is the same angle anywhere on the face, so cells stay within
// about 1.4× of each other in size), and the direction is that point made
// unit.
//
// Deterministic: only + − × ÷ and sqrt (exact in IEEE 754 on every machine)
// decide a direction, so a browser worker, Node and a server agree to the
// bit (one world per seed). tan and atan are the polynomials below, never
// Math.tan. On an edge s = ±1 gives a = ±1 exactly, and the cube point is
// built on the world's axes in a fixed order, so the two faces that share an
// edge make the same direction there.
//
// A node at level L covers s in [−1 + 2i/2^L, −1 + 2(i+1)/2^L] (and t by j);
// level 0 is the whole face.
//
// Pure: runs in Node and in a worker.
//
//   FACES → [{ n, u, v }] (each a unit axis as [x, y, z])
//   tanQ(s) → tan(s·π/4); atanQ(a) → s, its inverse (for |s| up to 1.25)
//   cubePoint(face, s, t, out) → out [x, y, z] on the cube
//   dirOf(face, s, t, out) → out [x, y, z], unit
//   faceOf(dir, out) → out { face, s, t }: the face a direction is on, and where
//   nodeKey(face, level, i, j) → 'face/level/i/j'
//   nodeSpan(level, i) → [s0, s1]

export const FACES = [
  { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
];

const QUARTER = 0.7853981633974483; // π/4

// sin and cos by their series to x^21 and x^20, |x| ≤ 1 (error under 1e-17)
function sinS(x) {
  const x2 = x * x;
  let p = 1 / 51090942171709440000; // 1/21!
  p = p * x2 - 1 / 121645100408832000;
  p = p * x2 + 1 / 355687428096000;
  p = p * x2 - 1 / 1307674368000;
  p = p * x2 + 1 / 6227020800;
  p = p * x2 - 1 / 39916800;
  p = p * x2 + 1 / 362880;
  p = p * x2 - 1 / 5040;
  p = p * x2 + 1 / 120;
  p = p * x2 - 1 / 6;
  return x + x * x2 * p;
}
function cosS(x) {
  const x2 = x * x;
  let p = 1 / 2432902008176640000; // 1/20!
  p = p * x2 - 1 / 6402373705728000;
  p = p * x2 + 1 / 20922789888000;
  p = p * x2 - 1 / 87178291200;
  p = p * x2 + 1 / 479001600;
  p = p * x2 - 1 / 3628800;
  p = p * x2 + 1 / 40320;
  p = p * x2 - 1 / 720;
  p = p * x2 + 1 / 24;
  p = p * x2 - 1 / 2;
  return 1 + x2 * p;
}

export function tanQ(s) {
  if (s === 1 || s === -1) return s;
  if (s === 0) return 0;
  const x = s * QUARTER;
  return sinS(x) / cosS(x);
}

// atan by halving the angle twice (atan a = 2·atan(a / (1 + √(1 + a²)))),
// then its series to y^41: |y| ≤ 0.2 for |a| ≤ 1.5, error under 1e-30
function atanS(a) {
  const h1 = a / (1 + Math.sqrt(1 + a * a));
  const y = h1 / (1 + Math.sqrt(1 + h1 * h1));
  const y2 = y * y;
  // atan y = y · Σ (−1)^k y^2k / (2k + 1), k = 0…20, by Horner
  let p = 1 / 41;
  for (let k = 19; k >= 0; k--) p = (k % 2 ? -1 : 1) / (2 * k + 1) + y2 * p;
  return 4 * y * p;
}

export function atanQ(a) {
  if (a === 1 || a === -1) return a;
  if (a === 0) return 0;
  return atanS(a) / QUARTER;
}

export function cubePoint(face, s, t, out = [0, 0, 0]) {
  const { n, u, v } = FACES[face];
  const a = tanQ(s), b = tanQ(t);
  out[0] = n[0] + u[0] * a + v[0] * b;
  out[1] = n[1] + u[1] * a + v[1] * b;
  out[2] = n[2] + u[2] * a + v[2] * b;
  return out;
}

export function dirOf(face, s, t, out = [0, 0, 0]) {
  cubePoint(face, s, t, out);
  const l = Math.sqrt(out[0] * out[0] + out[1] * out[1] + out[2] * out[2]);
  out[0] /= l; out[1] /= l; out[2] /= l;
  return out;
}

// The face whose axis is the largest component (ties to the lower face
// number, so a direction on an edge has one answer), and (s, t) on it
export function faceOf(dir, out = { face: 0, s: 0, t: 0 }) {
  const [x, y, z] = dir;
  const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
  let face;
  if (ax >= ay && ax >= az) face = x >= 0 ? 0 : 1;
  else if (ay >= az) face = y >= 0 ? 2 : 3;
  else face = z >= 0 ? 4 : 5;
  const { n, u, v } = FACES[face];
  const dn = x * n[0] + y * n[1] + z * n[2];
  out.face = face;
  out.s = atanQ((x * u[0] + y * u[1] + z * u[2]) / dn);
  out.t = atanQ((x * v[0] + y * v[1] + z * v[2]) / dn);
  return out;
}

export const nodeKey = (face, level, i, j) => `${face}/${level}/${i}/${j}`;

export function nodeSpan(level, i) {
  const m = 2 ** level;
  return [(2 * i - m) / m, (2 * i + 2 - m) / m];
}

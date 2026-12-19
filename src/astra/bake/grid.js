// The bake's grid: a cube-sphere of six faces, N x N texels each, equi-angular
// so a texel's size changes little across a face. A direction's face and
// texel are found with arithmetic every engine rounds alike (+ - * / and
// sqrt): the warp is a cubic, not tan/atan, so a world baked in Node and in a
// browser's worker is the same bytes, and the GLSL reader (baked.js) can
// locate a point with the same few operations.
//
// Faces, with s and t the gnomonic coordinates on each (-1..1):
//   0 +X ( 1, t,-s)   1 -X (-1, t, s)
//   2 +Y ( s, 1,-t)   3 -Y ( s,-1, t)
//   4 +Z ( s, t, 1)   5 -Z (-s, t,-1)
// A texel's index is face*N*N + j*N + i, i along s and j along t.

// warp(t) maps gnomonic t to the texel axis a (both -1..1). Equi-angular is
// a = atan(t)*4/PI; this cubic has the same slope at the centre (4/PI) and
// the same ends, and keeps a texel's area within 1.4x across the sphere.
const A = 1.2732395447351628
export const warp = t => t * (A - (A - 1) * t * t)
// Its inverse on -1..1, by Newton from a: eight steps, fixed, so every
// engine takes the same path to the same double.
export function unwarp(a) {
  let t = a
  for (let k = 0; k < 8; k++) t -= (warp(t) - a) / (A - 3 * (A - 1) * t * t)
  return t
}

export function direction(face, s, t, out = [0, 0, 0]) {
  let x, y, z
  switch (face) {
    case 0: x = 1; y = t; z = -s; break
    case 1: x = -1; y = t; z = s; break
    case 2: x = s; y = 1; z = -t; break
    case 3: x = s; y = -1; z = t; break
    case 4: x = s; y = t; z = 1; break
    default: x = -s; y = t; z = -1
  }
  const l = Math.sqrt(x * x + y * y + z * z)
  out[0] = x / l; out[1] = y / l; out[2] = z / l
  return out
}

// A direction's face and its continuous texel coordinates u, v (0..N; a
// texel's centre is at i + 0.5). Written into one shared record.
const at = { face: 0, u: 0, v: 0 }
export function locate(x, y, z, N) {
  const ax = x < 0 ? -x : x, ay = y < 0 ? -y : y, az = z < 0 ? -z : z
  let face, s, t
  if (ax >= ay && ax >= az) {
    if (x > 0) { face = 0; s = -z / ax; t = y / ax } else { face = 1; s = z / ax; t = y / ax }
  } else if (ay >= az) {
    if (y > 0) { face = 2; s = x / ay; t = -z / ay } else { face = 3; s = x / ay; t = z / ay }
  } else if (z > 0) { face = 4; s = x / az; t = y / az } else { face = 5; s = -x / az; t = y / az }
  at.face = face
  at.u = (warp(s) + 1) * 0.5 * N
  at.v = (warp(t) + 1) * 0.5 * N
  return at
}

// The grid itself: positions, the eight neighbours of each texel (across the
// faces' edges too; seven at the cube's eight corners, where three faces
// meet), and each texel's area on the unit sphere.
export function createGrid(N) {
  const per = N * N, n = 6 * per
  const pos = new Float64Array(n * 3), area = new Float64Array(n)
  const nbr = new Int32Array(n * 8).fill(-1), count = new Uint8Array(n)
  const sOf = i => unwarp((i / N) * 2 - 1)
  const edge = A - 3 * (A - 1)
  const past = a => a > 1 ? 1 + (a - 1) / edge : a < -1 ? -1 + (a + 1) / edge : unwarp(a)
  const corner = [], q = [0, 0, 0]
  for (let f = 0; f < 6; f++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = f * per + j * N + i
    direction(f, sOf(i + 0.5), sOf(j + 0.5), q)
    pos[k * 3] = q[0]; pos[k * 3 + 1] = q[1]; pos[k * 3 + 2] = q[2]
    // Area: the planar quad of the texel's four corners on the sphere (half
    // the cross product of its diagonals), close to the spherical area at
    // any N the bake uses.
    for (let c = 0; c < 4; c++) corner[c] = direction(f, sOf(i + (c & 1)), sOf(j + (c >> 1)))
    const d1 = [corner[3][0] - corner[0][0], corner[3][1] - corner[0][1], corner[3][2] - corner[0][2]]
    const d2 = [corner[2][0] - corner[1][0], corner[2][1] - corner[1][1], corner[2][2] - corner[1][2]]
    const cx = d1[1] * d2[2] - d1[2] * d2[1], cy = d1[2] * d2[0] - d1[0] * d2[2], cz = d1[0] * d2[1] - d1[1] * d2[0]
    area[k] = 0.5 * Math.sqrt(cx * cx + cy * cy + cz * cz)
  }
  for (let f = 0; f < 6; f++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = f * per + j * N + i
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue
      const ii = i + di, jj = j + dj
      // Both past the face at once is the cube's corner, where no texel is.
      if ((ii < 0 || ii >= N) && (jj < 0 || jj >= N)) continue
      nbr[k * 8 + count[k]++] = texelAt(f, ii, jj, N)
    }
  }
  return { N, n, per, pos, area, nbr, count }
}

// The texel at (i, j) of face f, i and j allowed a few texels past the face's
// edges: found on the cube's own lattice, exactly. A texel's centre is an
// integer point on the cube [-N, N]^3, its two face coordinates odd, the third
// +-N. A coordinate that passes the edge by e folds onto the next face: it
// stops at +-N and the old face's own coordinate moves in by e. Past two
// edges at once (the cube's corner, where no texel is), the nearer is held
// at its edge first.
const AXES = [[0, 2, 1], [0, 2, 1], [1, 0, 2], [1, 0, 2], [2, 0, 1], [2, 0, 1]]
const SIGN = [1, -1, 1, -1, 1, -1]
export function texelAt(f, i, j, N) {
  const per = N * N
  if (i >= 0 && j >= 0 && i < N && j < N) return f * per + j * N + i
  const over = v => (v < 0 ? -v : v >= N ? v - N + 1 : 0)
  if (over(i) && over(j)) { if (over(i) <= over(j)) i = i < 0 ? 0 : N - 1; else j = j < 0 ? 0 : N - 1 }
  const sI = 2 * i + 1 - N, tI = 2 * j + 1 - N
  const [nAxis, sAxis, tAxis] = AXES[f]
  const p = [0, 0, 0]
  p[nAxis] = SIGN[f] * N
  if (f === 0) { p[2] = -sI; p[1] = tI } else if (f === 1) { p[2] = sI; p[1] = tI }
  else if (f === 2) { p[0] = sI; p[2] = -tI } else if (f === 3) { p[0] = sI; p[2] = tI }
  else if (f === 4) { p[0] = sI; p[1] = tI } else { p[0] = -sI; p[1] = tI }
  for (const ax of [sAxis, tAxis]) if (p[ax] > N || p[ax] < -N) {
    const sign = p[ax] > 0 ? 1 : -1, e = sign * p[ax] - N
    p[ax] = sign * N
    p[nAxis] -= SIGN[f] * e
  }
  const [x, y, z] = p
  let face, s, t
  if (x === N || x === -N) { face = x > 0 ? 0 : 1; s = x > 0 ? -z : z; t = y }
  else if (y === N || y === -N) { face = y > 0 ? 2 : 3; s = x; t = y > 0 ? -z : z }
  else { face = z > 0 ? 4 : 5; s = z > 0 ? x : -x; t = y }
  return face * per + ((t + N - 1) >> 1) * N + ((s + N - 1) >> 1)
}

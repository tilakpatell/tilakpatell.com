// The cloud deck's grain, baked once as the show is made: a cube of bytes that tiles on every face,
// read by the cloud's march (./entryCloud.js) at two sizes, the billows and the wisps eaten out of
// them. Worley's cells give a cumulus its rounded heads (the nearest of a jittered point a cell, the
// cell's middle bright, its edges dark), and Perlin's gradient noise the soft wisps through them;
// each at three octaves, every octave's lattice dividing the cube, so the grain repeats seamlessly.
// Pure: no three.js. Tested beside.
//
//   CLOUD_GRAIN → the cube's side the show bakes (32: 32 KB, a few milliseconds)
//   bakeCloudNoise(n, { seed, cells }) → Uint8Array of n³ bytes, x fastest, then y, then z
//     cells: the coarsest octave's cells across the cube (each finer octave twice as many)

export const CLOUD_GRAIN = 32;

// an integer hash of a lattice point and a seed, to 0 … 1 (a 32-bit mix: no Math.sin, the same everywhere)
const hash = (x, y, z, s) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};
const wrap = (i, p) => ((i % p) + p) % p;
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

// a gradient at a lattice point, one of twelve edges of a cube (Perlin's), picked by the hash
const GRADS = [
  [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
  [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
  [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1],
];

// Perlin's noise at (x, y, z) in lattice units, periodic in p on each axis: about −1 … 1
function perlin(x, y, z, p, s) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  let sum = 0;
  for (let c = 0; c < 8; c++) {
    const dx = c & 1;
    const dy = (c >> 1) & 1;
    const dz = (c >> 2) & 1;
    const g = GRADS[Math.floor(hash(wrap(ix + dx, p), wrap(iy + dy, p), wrap(iz + dz, p), s) * 12)];
    const dot = g[0] * (fx - dx) + g[1] * (fy - dy) + g[2] * (fz - dz);
    const w = (dx ? fade(fx) : 1 - fade(fx)) * (dy ? fade(fy) : 1 - fade(fy)) * (dz ? fade(fz) : 1 - fade(fz));
    sum += dot * w;
  }
  return sum;
}

// Worley's cells at (x, y, z) in lattice units, periodic in p: 1 at a feature point, falling to 0 a
// cell away (the nearest of one jittered point a cell, the 27 cells round)
function worley(x, y, z, p, s) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  let best = 9;
  for (let a = -1; a <= 1; a++)
    for (let b = -1; b <= 1; b++)
      for (let c = -1; c <= 1; c++) {
        const cx = ix + a;
        const cy = iy + b;
        const cz = iz + c;
        const wx = wrap(cx, p);
        const wy = wrap(cy, p);
        const wz = wrap(cz, p);
        const px = cx + hash(wx, wy, wz, s) - x;
        const py = cy + hash(wx, wy, wz, s + 1) - y;
        const pz = cz + hash(wx, wy, wz, s + 2) - z;
        const d = px * px + py * py + pz * pz;
        if (d < best) best = d;
      }
  return Math.max(0, 1 - Math.sqrt(best));
}

export function bakeCloudNoise(n = CLOUD_GRAIN, { seed = 7, cells = 4 } = {}) {
  const out = new Uint8Array(n * n * n);
  const raw = new Float32Array(n * n * n);
  let lo = Infinity;
  let hi = -Infinity;
  for (let z = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const u = x / n;
        const v = y / n;
        const w = z / n;
        // three octaves of each, halving in weight as they double in cells
        let pn = 0;
        let wn = 0;
        for (let o = 0, f = cells, k = 1; o < 3; o++, f *= 2, k *= 0.5) {
          pn += perlin(u * f, v * f, w * f, f, seed + 11 * o) * k;
          wn += worley(u * f, v * f, w * f, f, seed + 101 + 11 * o) * k;
        }
        pn /= 1.75;
        wn /= 1.75;
        // Perlin–Worley: the cells' heads, their edges softened by the wisps (Perlin's lifted to 0 … 1)
        const p01 = 0.5 + 0.5 * pn * 1.6;
        const val = wn * 0.62 + p01 * 0.38;
        raw[(z * n + y) * n + x] = val;
        if (val < lo) lo = val;
        if (val > hi) hi = val;
      }
  // stretched over the bytes: the march reads it against a cover, so its whole range is worth keeping
  const span = hi - lo || 1;
  for (let i = 0; i < raw.length; i++) out[i] = Math.round(((raw[i] - lo) / span) * 255);
  return out;
}

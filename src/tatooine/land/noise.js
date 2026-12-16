// The ground's detail noise: value noise on an integer lattice with a quintic
// fade and its analytic gradient, summed into a few octaves. The same sums
// run here (for tatooineGround and the tests) and in the shader (NOISE_GLSL),
// with the same 32-bit integer hash, so the drawn ground and the ground the
// world stands on agree. Pure.

const U = 0x9e3779b9

/** A 32-bit hash of an integer lattice point and a seed, as a float in [0, 1). */
export function hash2(ix, iz, seed) {
  let n = (Math.imul(ix | 0, 0x1b873593) ^ Math.imul(iz | 0, 0x27d4eb2f) ^ Math.imul(seed | 0, U)) >>> 0
  n = Math.imul(n ^ (n >>> 15), 0x85ebca6b) >>> 0
  n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35) >>> 0
  n = (n ^ (n >>> 16)) >>> 0
  return n / 4294967296
}

/** Value noise in [-1, 1] at (x, z) with its gradient: out = [v, dv/dx, dv/dz]. */
export function noised(x, z, seed, out = [0, 0, 0]) {
  const ix = Math.floor(x), iz = Math.floor(z)
  const fx = x - ix, fz = z - iz
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10)
  const dx = 30 * fx * fx * (fx * (fx - 2) + 1), dz = 30 * fz * fz * (fz * (fz - 2) + 1)
  const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed), c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed)
  const k1 = b - a, k2 = c - a, k4 = a - b - c + d
  out[0] = 2 * (a + k1 * ux + k2 * uz + k4 * ux * uz) - 1
  out[1] = 2 * dx * (k1 + k4 * uz)
  out[2] = 2 * dz * (k2 + k4 * ux)
  return out
}

/**
 * Octaves of noise from a wavelength `top` metres down, each half the last with
 * `gain` of its amplitude, faded out where an octave is finer than `footprint`
 * metres (a pixel's or a sample's size). out = [h, dh/dx, dh/dz] in metres.
 */
export function fbm(x, z, seed, top, amp, octaves, gain, footprint = 0, out = [0, 0, 0]) {
  out[0] = out[1] = out[2] = 0
  const n = [0, 0, 0]
  let w = top, a = amp
  for (let i = 0; i < octaves; i++) {
    const see = 1 - smooth(0.5 * w, w, 2 * footprint)
    if (see <= 0) break
    noised(x / w, z / w, seed + i * 1013, n)
    out[0] += see * a * n[0]
    out[1] += (see * a * n[1]) / w
    out[2] += (see * a * n[2]) / w
    w *= 0.5
    a *= gain
  }
  return out
}

export function smooth(e0, e1, x) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

export const NOISE_GLSL = /* glsl */ `
float tnHash(ivec2 p, int seed) {
  uint n = (uint(p.x) * 0x1b873593u) ^ (uint(p.y) * 0x27d4eb2fu) ^ (uint(seed) * 0x9e3779b9u);
  n = (n ^ (n >> 15u)) * 0x85ebca6bu;
  n = (n ^ (n >> 13u)) * 0xc2b2ae35u;
  n = n ^ (n >> 16u);
  return float(n) / 4294967296.0;
}
vec3 tnNoised(vec2 x, int seed) {
  vec2 i = floor(x), f = x - i;
  ivec2 p = ivec2(i);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  float a = tnHash(p, seed), b = tnHash(p + ivec2(1, 0), seed), c = tnHash(p + ivec2(0, 1), seed), d = tnHash(p + ivec2(1, 1), seed);
  float k1 = b - a, k2 = c - a, k4 = a - b - c + d;
  return vec3(2.0 * (a + k1 * u.x + k2 * u.y + k4 * u.x * u.y) - 1.0, 2.0 * du * vec2(k1 + k4 * u.y, k2 + k4 * u.x));
}
vec3 tnFbm(vec2 x, int seed, float top, float amp, int octaves, float gain, float footprint) {
  vec3 s = vec3(0.0);
  float w = top, a = amp;
  for (int i = 0; i < 16; i++) {
    if (i >= octaves) break;
    float see = 1.0 - smoothstep(0.5 * w, w, 2.0 * footprint);
    if (see <= 0.0) break;
    vec3 n = tnNoised(x / w, seed + i * 1013);
    s += see * a * vec3(n.x, n.yz / w);
    w *= 0.5;
    a *= gain;
  }
  return s;
}
`

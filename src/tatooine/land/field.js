// A height field: an n×n grid of heights in metres over a square `size`
// metres across, centred on the world's origin, read between samples by a
// Catmull-Rom bicubic so the ground has no facets and no creases at the
// samples. Past its edge the ground eases to the field's rim height over
// `skirt` metres. The same read runs in the shader (FIELD_GLSL). Pure.

export function createField(n, size, data = new Float32Array(n * n), skirt = 600) {
  return { n, size, data, skirt, cell: size / (n - 1) }
}

const at = (f, i, j) => f.data[Math.min(f.n - 1, Math.max(0, j)) * f.n + Math.min(f.n - 1, Math.max(0, i))]

// Catmull-Rom weights and their derivatives at t in [0, 1).
function weights(t, w, d) {
  const t2 = t * t, t3 = t2 * t
  w[0] = 0.5 * (-t3 + 2 * t2 - t)
  w[1] = 0.5 * (3 * t3 - 5 * t2 + 2)
  w[2] = 0.5 * (-3 * t3 + 4 * t2 + t)
  w[3] = 0.5 * (t3 - t2)
  d[0] = 0.5 * (-3 * t2 + 4 * t - 1)
  d[1] = 0.5 * (9 * t2 - 10 * t)
  d[2] = 0.5 * (-9 * t2 + 8 * t + 1)
  d[3] = 0.5 * (3 * t2 - 2 * t)
}

const wx = [0, 0, 0, 0], dx = [0, 0, 0, 0], wz = [0, 0, 0, 0], dz = [0, 0, 0, 0]

/** Height and gradient at world (x, z): out = [h, dh/dx, dh/dz]. */
export function sampleField(f, x, z, out = [0, 0, 0]) {
  const gx = (x + f.size / 2) / f.cell, gz = (z + f.size / 2) / f.cell
  const ix = Math.floor(gx), iz = Math.floor(gz)
  weights(gx - ix, wx, dx)
  weights(gz - iz, wz, dz)
  let h = 0, hx = 0, hz = 0
  for (let b = 0; b < 4; b++) {
    for (let a = 0; a < 4; a++) {
      const v = at(f, ix - 1 + a, iz - 1 + b)
      h += v * wx[a] * wz[b]
      hx += v * dx[a] * wz[b]
      hz += v * wx[a] * dz[b]
    }
  }
  out[0] = h
  out[1] = hx / f.cell
  out[2] = hz / f.cell
  // past the edge, ease to the rim's mean
  const over = Math.max(Math.abs(x), Math.abs(z)) - f.size / 2
  if (over > 0) {
    const k = Math.min(1, over / f.skirt), s = k * k * (3 - 2 * k)
    const rim = rimHeight(f)
    out[0] = h + (rim - h) * s
    out[1] *= 1 - s
    out[2] *= 1 - s
  }
  return out
}

/** The mean height along the field's edge. */
export function rimHeight(f) {
  if (f.rim !== undefined) return f.rim
  let s = 0
  for (let i = 0; i < f.n; i++) s += f.data[i] + f.data[(f.n - 1) * f.n + i] + f.data[i * f.n] + f.data[i * f.n + f.n - 1]
  f.rim = s / (4 * f.n)
  return f.rim
}

/**
 * The field low-passed for a coarser read: each level half the last's
 * samples, every other one kept after a [1/4, 1/2, 1/4] tent in each
 * direction, so a level's sample at k is the ground round 2^l·k of the field.
 * A level is `floor` the last's size, as a texture's mip chain is, and stops
 * at 4 samples. [{ data, width, height }], the field's own level first.
 */
export function fieldLevels(f) {
  const out = [{ data: f.data, width: f.n, height: f.n }]
  let src = f.data, n = f.n
  while (Math.floor(n / 2) >= 4) {
    const m = Math.floor(n / 2)
    const tap = (k) => Math.min(n - 1, Math.max(0, k))
    // across, then down
    const rows = new Float32Array(m * n)
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < m; i++) {
        const c = 2 * i
        rows[j * m + i] = 0.25 * src[j * n + tap(c - 1)] + 0.5 * src[j * n + c] + 0.25 * src[j * n + tap(c + 1)]
      }
    }
    const next = new Float32Array(m * m)
    for (let j = 0; j < m; j++) {
      const c = 2 * j
      for (let i = 0; i < m; i++) next[j * m + i] = 0.25 * rows[tap(c - 1) * m + i] + 0.5 * rows[c * m + i] + 0.25 * rows[tap(c + 1) * m + i]
    }
    out.push({ data: next, width: m, height: m })
    src = next
    n = m
  }
  return out
}

// uField: an R32F texture of the heights with fieldLevels' mip chain, read by
// texelFetch. uFieldInfo: (n, size, skirt, rim); uFieldLevels: how many. tfSample(p, foot) reads the
// level whose samples are as far apart as `foot` metres, between two levels
// as foot moves, so a vertex or pixel that spans many samples gets the
// ground round it, never one sample of a cliff's top or its foot.
export const FIELD_GLSL = /* glsl */ `
uniform highp sampler2D uField;
uniform vec4 uFieldInfo;
uniform float uFieldLevels;
void tfWeights(float t, out vec4 w, out vec4 d) {
  float t2 = t * t, t3 = t2 * t;
  w = 0.5 * vec4(-t3 + 2.0 * t2 - t, 3.0 * t3 - 5.0 * t2 + 2.0, -3.0 * t3 + 4.0 * t2 + t, t3 - t2);
  d = 0.5 * vec4(-3.0 * t2 + 4.0 * t - 1.0, 9.0 * t2 - 10.0 * t, -9.0 * t2 + 8.0 * t + 1.0, 3.0 * t2 - 2.0 * t);
}
vec3 tfLevel(vec2 p, int level) {
  float size = uFieldInfo.y, cell = size / (uFieldInfo.x - 1.0) * exp2(float(level));
  vec2 g = (p + 0.5 * size) / cell;
  vec2 i = floor(g);
  vec4 wx, dx, wz, dz;
  tfWeights(g.x - i.x, wx, dx);
  tfWeights(g.y - i.y, wz, dz);
  ivec2 base = ivec2(i) - 1;
  ivec2 top = textureSize(uField, level) - 1;
  vec3 s = vec3(0.0);
  for (int b = 0; b < 4; b++) {
    for (int a = 0; a < 4; a++) {
      ivec2 q = clamp(base + ivec2(a, b), ivec2(0), top);
      float v = texelFetch(uField, q, level).r;
      s += v * vec3(wx[a] * wz[b], dx[a] * wz[b], wx[a] * dz[b]);
    }
  }
  s.yz /= cell;
  return s;
}
vec3 tfSample(vec2 p, float foot) {
  float size = uFieldInfo.y, cell = size / (uFieldInfo.x - 1.0);
  float lod = clamp(log2(max(foot, 1e-3) / cell), 0.0, uFieldLevels - 1.0);
  int l0 = int(floor(lod));
  float t = lod - float(l0);
  vec3 s = tfLevel(p, l0);
  if (t > 0.0) s = mix(s, tfLevel(p, l0 + 1), t);
  float over = max(abs(p.x), abs(p.y)) - 0.5 * size;
  if (over > 0.0) {
    float k = smoothstep(0.0, 1.0, min(1.0, over / uFieldInfo.z));
    s = vec3(mix(s.x, uFieldInfo.w, k), s.yz * (1.0 - k));
  }
  return s;
}
`

// The ground's shadow on itself: a mountain shading the valley under a low
// sun, from a heightfield round the eye, marched toward the sun for every
// texel (Max's horizon test, the way a flight sim lights its terrain from
// far beyond its shadow cascades). Heights are metres over the eye's tangent
// plane, so the world's curve is already in them: a far peak sinks under it.
// The edge is soft across the sun's disc, so a far ridge throws a wide
// penumbra and a near one a sharp edge, as in a photograph. Pure and tested
// (./terrainshadow.test.js); the GPU pass is TERRAIN_SHADOW_GLSL, the same
// steps.
//
//   SHADOW_STEPS: the most steps toward the sun: one a cell (a heightfield holds nothing narrower than two
//     cells, and a longer step walks over a crest), so a level with a coarser field takes fewer, longer steps
//   shadowSteps(cellM, reachM) → distances, one cell apart, from one cell to the reach (or SHADOW_STEPS cells)
//   heightfieldShadow({ heights, n, cellM, sun, reachM }) → Float32Array(n²) of 0 … 1: how much of the
//     sun each texel sees. `heights` n × n, row j north of row j − 1, column i east; `sun` toward the sun
//     in the plane's frame [east, north, up], unit
//   TERRAIN_SHADOW_GLSL: `float terrainSunAt(sampler2D heights, vec2 uv, vec2 texel, float cellM, vec3 sun, float reachM)`

export const SHADOW_STEPS = 512;
export const SUN_RADIUS = 0.004675;

export function shadowSteps(cellM, reachM) {
  const n = Math.min(SHADOW_STEPS, Math.max(1, Math.round(reachM / cellM)));
  return Array.from({ length: n }, (_, i) => cellM * (i + 1));
}

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function bilinear(h, n, x, y) {
  if (x < 0 || y < 0 || x > n - 1 || y > n - 1) return null;
  const i = Math.min(n - 2, Math.floor(x)), j = Math.min(n - 2, Math.floor(y)), fx = x - i, fy = y - j;
  const a = h[j * n + i], b = h[j * n + i + 1], c = h[(j + 1) * n + i], d = h[(j + 1) * n + i + 1];
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

export function heightfieldShadow({ heights, n, cellM, sun, reachM = 60000 }) {
  const out = new Float32Array(n * n);
  const flat = Math.hypot(sun[0], sun[1]);
  const el = Math.atan2(sun[2], flat);
  const steps = shadowSteps(cellM, reachM);
  const dx = flat > 1e-9 ? sun[0] / flat : 0, dy = flat > 1e-9 ? sun[1] / flat : 0;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const h0 = heights[j * n + i];
      // the highest the ground stands toward the sun, as an angle over the texel's horizontal
      let block = -Math.PI / 2;
      if (flat > 1e-9) {
        for (const d of steps) {
          const h = bilinear(heights, n, i + (dx * d) / cellM, j + (dy * d) / cellM);
          if (h === null) break;
          block = Math.max(block, Math.atan2(h - h0, d));
        }
      }
      // with no ground toward the sun, the plane itself is the horizon
      if (block < 0 && flat > 1e-9) block = Math.max(block, 0);
      out[j * n + i] = smoothstep(-SUN_RADIUS, SUN_RADIUS, el - block);
    }
  }
  return out;
}

export const TERRAIN_SHADOW_GLSL = /* glsl */ `
const int SHADOW_STEPS = ${SHADOW_STEPS};
const float SHADOW_SUN_RADIUS = ${SUN_RADIUS};
// heights: metres over the tangent plane in .r, uv across it (u east, v north); texel = 1 / its size
float terrainSunAt(sampler2D heights, vec2 uv, vec2 texel, float cellM, vec3 sun, float reachM) {
  float across = length(sun.xy);
  if (across < 1e-6) return 1.;
  float el = atan(sun.z, across);
  vec2 dir = sun.xy / across;
  float h0 = texture(heights, uv).r;
  float block = 0.;
  int n = min(SHADOW_STEPS, max(1, int(reachM / cellM + .5)));
  for (int s = 1; s <= SHADOW_STEPS; s++) {
    if (s > n) break;
    float d = cellM * float(s);
    vec2 at = uv + dir * float(s) * texel;
    if (any(lessThan(at, texel * .5)) || any(greaterThan(at, 1. - texel * .5))) break;
    block = max(block, atan(texture(heights, at).r - h0, d));
  }
  return smoothstep(-SHADOW_SUN_RADIUS, SHADOW_SUN_RADIUS, el - block);
}
`;

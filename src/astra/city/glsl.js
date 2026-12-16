// The walk through a district's lot table, in GLSL: the same steps as walk.js's
// `castDistrict`, reading the table pack.js wrote. Held to it in a browser by
// tests/walk-gpu.mjs. WebGL2 (GLSL ES 3.00).
import { TIERS } from './massing.js';
import { LOTS_WIDE, LOT_TEXELS } from './pack.js';

// The most blocks a ray walks and the most lots it tests in one block.
export const WALK_BLOCKS = 96;
export const BLOCK_LOTS = 96;

export const cityWalkGLSL = `
uniform sampler2D uCtDir;
uniform sampler2D uCtLots;
uniform vec4 uCtGrid;   // block w, block d, local street, collector
uniform vec4 uCtRange;  // collector every, first block i, first block j, avenue half-width (0: none)
uniform vec2 uCtCut;    // the avenue's normal in the grid frame
uniform vec2 uCtDirSize;


// A ray against a box less the avenue's strip [cut.x, cut.y] along the ray:
// the first t inside the box and outside the strip, or -1. Sets ctNormal.
vec3 ctNormal;
float ctBox(vec3 o, vec3 d, vec3 lo, vec3 hi, vec2 cut, vec2 cutN) {
  float t0 = 0., t1 = 1.e30;
  vec3 n = vec3(0., 0., 1.);
  for (int k = 0; k < 3; k++) {
    float ok = o[k], dk = d[k];
    if (abs(dk) < 1.e-12) { if (ok < lo[k] || ok > hi[k]) return -1.; continue; }
    float a = (lo[k] - ok) / dk, b = (hi[k] - ok) / dk, near = min(a, b), far = max(a, b);
    if (near > t0) { t0 = near; n = vec3(0.); n[k] = dk > 0. ? -1. : 1.; }
    t1 = min(t1, far);
    if (t0 > t1) return -1.;
  }
  if (t0 >= cut.x && t0 < cut.y) {
    if (cut.y >= t1) return -1.;
    float rate = dot(d.xy, cutN);
    ctNormal = vec3(rate > 0. ? -cutN : cutN, 0.);
    return cut.y;
  }
  ctNormal = n;
  return t0;
}

// The ray (o, d) in the district's grid frame. Returns t of the first building
// met, or -1; sets ctNormal (grid frame) and ctLot (id 0..1, height, storeys, roof met).
vec4 ctLot;
float ctWalk(vec3 o, vec3 d, float reach) {
  vec2 pitch = uCtGrid.xy + uCtGrid.z;
  vec2 cell = floor(o.xy / pitch);
  vec2 stepc = vec2(d.x > 0. ? 1. : -1., d.y > 0. ? 1. : -1.);
  float along = length(d.xy), t = 0.;
  vec2 cut = vec2(2.e30, 2.e30);
  if (uCtRange.w > 0.) {
    float at = dot(o.xy, uCtCut), rate = dot(d.xy, uCtCut);
    if (abs(rate) > 1.e-9) { float a = (-uCtRange.w - at) / rate, b = (uCtRange.w - at) / rate; cut = vec2(min(a, b), max(a, b)); }
    else if (abs(at) < uCtRange.w) cut = vec2(-1.e30, 1.e30);
  }
  for (int n = 0; n < ${WALK_BLOCKS}; n++) {
    if (t * along > reach) break;
    float tp = d.x != 0. ? ((d.x > 0. ? cell.x + 1. : cell.x) * pitch.x - o.x) / d.x : 1.e30;
    float tq = d.y != 0. ? ((d.y > 0. ? cell.y + 1. : cell.y) * pitch.y - o.y) / d.y : 1.e30;
    float leave = min(tp, tq);
    vec2 at = cell - uCtRange.yz;
    if (at.x >= 0. && at.y >= 0. && at.x < uCtDirSize.x && at.y < uCtDirSize.y) {
      vec4 block = texelFetch(uCtDir, ivec2(at), 0);
      float low = min(o.z + d.z * t, o.z + d.z * leave);
      if (block.z > 0. && low < block.z) {
        float best = -1.;
        vec3 bestN = vec3(0.);
        vec4 bestLot = vec4(0.);
        int first = int(block.x), count = int(block.y);
        for (int k = 0; k < ${BLOCK_LOTS}; k++) {
          if (k >= count) break;
          int texel = (first + k) * ${LOT_TEXELS};
          vec4 rect = texelFetch(uCtLots, ivec2(texel % ${LOTS_WIDE}, texel / ${LOTS_WIDE}), 0);
          vec4 ta = texelFetch(uCtLots, ivec2((texel + 1) % ${LOTS_WIDE}, (texel + 1) / ${LOTS_WIDE}), 0);
          vec4 tb = texelFetch(uCtLots, ivec2((texel + 2) % ${LOTS_WIDE}, (texel + 2) / ${LOTS_WIDE}), 0);
          for (int tier = 0; tier < ${TIERS}; tier++) {
            vec2 it = tier == 0 ? ta.xy : tier == 1 ? ta.zw : tier == 2 ? tb.xy : tb.zw;
            if (it.y <= 0.) break;
            float hit = ctBox(o, d, vec3(rect.xy + it.x, 0.), vec3(rect.zw - it.x, it.y), cut, uCtCut);
            if (hit >= 0. && (best < 0. || hit < best)) {
              best = hit; bestN = ctNormal;
              vec4 more = texelFetch(uCtLots, ivec2((texel + 3) % ${LOTS_WIDE}, (texel + 3) / ${LOTS_WIDE}), 0);
              bestLot = vec4(more.xyz, it.y);
            }
          }
        }
        if (best >= 0.) { ctNormal = bestN; ctLot = bestLot; return best; }
      }
    }
    if (o.z + d.z * leave < 0.) return -1.;
    t = leave;
    if (tp < tq) cell.x += stepc.x; else cell.y += stepc.y;
  }
  return -1.;
}
`;

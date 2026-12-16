// The walk through a district's lot table, in GLSL: the same steps as walk.js's
// `castDistrict`, reading the table pack.js wrote. Held to it in a browser by
// tests/walk-gpu.mjs. WebGL2 (GLSL ES 3.00).
import { TIERS } from './massing.js';
import { LOTS_WIDE, LOT_TEXELS } from './pack.js';

// The most blocks a ray walks and the most lots it tests in one block.
export const WALK_BLOCKS = 96;
export const BLOCK_LOTS = 96;

// `count` is how many districts' tables the program holds at once (the near
// districts round the visitor); the uniforms are arrays of that length.
export const cityWalkGLSL = (count = 1) => `
uniform sampler2D uCtDir;
uniform sampler2D uCtLots;
uniform vec4 uCtGrid[${count}];   // block w, block d, local street, collector
uniform vec4 uCtRange[${count}];  // collector every, first block i, first block j, avenue half-width (0: none)
uniform vec2 uCtCut[${count}];    // the avenue's normal in the grid frame
uniform vec4 uCtDirSize[${count}]; // blocks across, blocks up, the district's first row in the directory, its reach in metres
uniform vec4 uCtTurn[${count}];   // the 2 x 2 that turns the visitor's flat frame into this district's grid frame
uniform vec2 uCtAt[${count}];     // the visitor's ground point in this district's grid frame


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
float ctWalk(vec3 o, vec3 d, float reach, int k) {
  vec4 grid = uCtGrid[k], range = uCtRange[k], size = uCtDirSize[k];
  vec2 cutN = uCtCut[k];
  vec2 pitch = grid.xy + grid.z;
  vec2 cell = floor(o.xy / pitch);
  vec2 stepc = vec2(d.x > 0. ? 1. : -1., d.y > 0. ? 1. : -1.);
  float along = length(d.xy), t = 0.;
  vec2 cut = vec2(2.e30, 2.e30);
  if (range.w > 0.) {
    float at = dot(o.xy, cutN), rate = dot(d.xy, cutN);
    if (abs(rate) > 1.e-9) { float a = (-range.w - at) / rate, b = (range.w - at) / rate; cut = vec2(min(a, b), max(a, b)); }
    else if (abs(at) < range.w) cut = vec2(-1.e30, 1.e30);
  }
  for (int n = 0; n < ${WALK_BLOCKS}; n++) {
    if (t * along > reach) break;
    float tp = d.x != 0. ? ((d.x > 0. ? cell.x + 1. : cell.x) * pitch.x - o.x) / d.x : 1.e30;
    float tq = d.y != 0. ? ((d.y > 0. ? cell.y + 1. : cell.y) * pitch.y - o.y) / d.y : 1.e30;
    float leave = min(tp, tq);
    vec2 at = cell - range.yz;
    if (at.x >= 0. && at.y >= 0. && at.x < size.x && at.y < size.y) {
      vec4 block = texelFetch(uCtDir, ivec2(at) + ivec2(0, int(size.z)), 0);
      float low = min(o.z + d.z * t, o.z + d.z * leave);
      if (block.z > 0. && low < block.z) {
        float best = -1.;
        vec3 bestN = vec3(0.);
        vec4 bestLot = vec4(0.);
        int first = int(block.x), count = int(block.y);
        for (int m = 0; m < ${BLOCK_LOTS}; m++) {
          if (m >= count) break;
          int texel = (first + m) * ${LOT_TEXELS};
          vec4 rect = texelFetch(uCtLots, ivec2(texel % ${LOTS_WIDE}, texel / ${LOTS_WIDE}), 0);
          vec4 ta = texelFetch(uCtLots, ivec2((texel + 1) % ${LOTS_WIDE}, (texel + 1) / ${LOTS_WIDE}), 0);
          vec4 tb = texelFetch(uCtLots, ivec2((texel + 2) % ${LOTS_WIDE}, (texel + 2) / ${LOTS_WIDE}), 0);
          for (int tier = 0; tier < ${TIERS}; tier++) {
            vec2 it = tier == 0 ? ta.xy : tier == 1 ? ta.zw : tier == 2 ? tb.xy : tb.zw;
            if (it.y <= 0.) break;
            float hit = ctBox(o, d, vec3(rect.xy + it.x, 0.), vec3(rect.zw - it.x, it.y), cut, cutN);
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

// The ray (o, d) in the visitor's flat frame (x, y on the ground in metres from
// the point under the visitor, z up) against every near district's table: the
// first building met, or -1. Sets ctNormal (the visitor's frame), ctLot and
// ctDistrict. A district is walked only where the ray is over its reach.
int ctDistrict;
float ctNear(vec3 o, vec3 d, float reach) {
  float best = -1.;
  vec3 bestN = vec3(0.); vec4 bestLot = vec4(0.);
  for (int k = 0; k < ${count}; k++) {
    vec4 m = uCtTurn[k];
    vec3 og = vec3(m.x * o.x + m.y * o.y + uCtAt[k].x, m.z * o.x + m.w * o.y + uCtAt[k].y, o.z);
    vec3 dg = vec3(m.x * d.x + m.y * d.y, m.z * d.x + m.w * d.y, d.z);
    // The span of the ray over the district's disc.
    float r = uCtDirSize[k].w, a = dot(dg.xy, dg.xy), b = dot(og.xy, dg.xy), c = dot(og.xy, og.xy) - r * r, start = 0.;
    if (c > 0.) { if (a < 1.e-12) continue; float disc = b * b - a * c; if (disc < 0.) continue; start = (-b - sqrt(disc)) / a; if (start < 0. || start * sqrt(a) > reach) continue; }
    if (best >= 0. && start > best) continue;
    float t = ctWalk(og + dg * start, dg, reach, k);
    if (t >= 0. && (best < 0. || t + start < best)) {
      best = t + start; bestLot = ctLot; ctDistrict = k;
      bestN = vec3(m.x * ctNormal.x + m.z * ctNormal.y, m.y * ctNormal.x + m.w * ctNormal.y, ctNormal.z);
    }
  }
  ctNormal = bestN; ctLot = bestLot;
  return best;
}
`;

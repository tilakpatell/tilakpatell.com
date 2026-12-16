// The walk through a district's lot table, in GLSL: the same steps as walk.js's
// `castDistrict`, reading the table pack.js wrote. Held to it in a browser by
// tests/walk-gpu.mjs. WebGL2 (GLSL ES 3.00).
import { BRIDGE_FILL, BRIDGE_THICK, LANES, LANE_MEAN, SLOT } from './decks.js';
import { TIERS } from './massing.js';
import { LOTS_WIDE, LOT_TEXELS } from './pack.js';

// The most blocks a ray walks and the most lots it tests in one block.
export const WALK_BLOCKS = 96;
export const BLOCK_LOTS = 96;
// The most bridge slots a cell's side spans and the most levels a stack has.
export const CELL_SLOTS = 8;
export const STACK_LEVELS = 5;
const f = (x) => (Number.isInteger(x) ? `${x}.` : `${x}`);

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
uniform vec4 uCtStack[${count}];  // a level's pitch, levels down, the shaft's radius (0: none), its depth
uniform vec2 uCtShaft[${count}];  // the shaft's middle in the grid frame
uniform highp uint uCtSeed[${count}]; // the district's id, for what is hashed a pixel (bridges, lanes)
uniform float uCtLanes;           // 1 when the city's traffic flies in lanes
uniform float uCtTime;

// hash.js's mix and hash, for the few things hashed a pixel.
uint ctMix(uint h) { h ^= h >> 16; h *= 0x7feb352du; h ^= h >> 15; h *= 0x846ca68bu; h ^= h >> 16; return h; }
uint ctStep(uint h, int n) { return ctMix(h ^ uint(n)) + 0x85ebca6bu; }
float ctUnit(uint seed, int a, int b, int c, int d, int e) {
  uint h = ctMix(seed ^ 0x9e3779b9u) + 0x85ebca6bu;
  h = ctStep(h, a); h = ctStep(h, b); h = ctStep(h, c); h = ctStep(h, d); h = ctStep(h, e);
  return float(ctMix(h) >> 8) / 16777216.;
}
float ctUnit4(uint seed, int a, int b, int c, int d) {
  uint h = ctMix(seed ^ 0x9e3779b9u) + 0x85ebca6bu;
  h = ctStep(h, a); h = ctStep(h, b); h = ctStep(h, c); h = ctStep(h, d);
  return float(ctMix(h) >> 8) / 16777216.;
}

// What is cut out of a district, as spans of t along the ray: the avenue's
// strip and the shaft's round.
vec2 ctCutA, ctCutAN, ctCutS, ctShaftC; float ctShaftR;
vec3 ctCutO, ctCutD;

// A ray against a box less the cuts: the first t inside the box and outside
// both, or -1. Sets ctNormal.
vec3 ctNormal;
float ctBox(vec3 o, vec3 d, vec3 lo, vec3 hi) {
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
  for (int pass = 0; pass < 2; pass++) {
    if (t0 >= ctCutA.x && t0 < ctCutA.y) {
      if (ctCutA.y >= t1) return -1.;
      t0 = ctCutA.y; n = vec3(dot(d.xy, ctCutAN) > 0. ? -ctCutAN : ctCutAN, 0.);
    }
    if (t0 >= ctCutS.x && t0 < ctCutS.y) {
      if (ctCutS.y >= t1) return -1.;
      t0 = ctCutS.y; n = vec3((ctShaftC - (o.xy + d.xy * t0)) / ctShaftR, 0.);
    }
  }
  ctNormal = n;
  return t0;
}

// The ray (o, d) in district k's grid frame. Returns t of the first thing met
// (a building, a block's solid under the surface, a bridge), or -1; sets
// ctNormal (grid frame), ctLot (id 0..1, height, storeys, the top met) and
// ctKind (0 a building, 1 a block's solid, 2 a bridge), and adds to ctLanes
// (toward, away) the light of the lanes passed on the way.
vec4 ctLot; float ctKind; vec2 ctLanes;
float ctWalk(vec3 o, vec3 d, float reach, int k) {
  vec4 grid = uCtGrid[k], range = uCtRange[k], size = uCtDirSize[k], stack = uCtStack[k];
  uint seed = uCtSeed[k];
  vec2 pitch = grid.xy + grid.z;
  vec2 cell = floor(o.xy / pitch);
  vec2 stepc = vec2(d.x > 0. ? 1. : -1., d.y > 0. ? 1. : -1.);
  float along = length(d.xy), t = 0., depth = stack.x * stack.y;
  ctCutA = vec2(2.e30); ctCutAN = uCtCut[k]; ctCutS = vec2(2.e30); ctShaftC = uCtShaft[k]; ctShaftR = stack.z;
  if (range.w > 0.) {
    float at = dot(o.xy, ctCutAN), rate = dot(d.xy, ctCutAN);
    if (abs(rate) > 1.e-9) { float a = (-range.w - at) / rate, b = (range.w - at) / rate; ctCutA = vec2(min(a, b), max(a, b)); }
    else if (abs(at) < range.w) ctCutA = vec2(-1.e30, 1.e30);
  }
  if (stack.z > 0.) {
    vec2 oc = o.xy - ctShaftC;
    float A = dot(d.xy, d.xy), B = dot(oc, d.xy), C = dot(oc, oc) - stack.z * stack.z;
    if (A < 1.e-12) { if (C < 0.) ctCutS = vec2(-1.e30, 1.e30); }
    else if (B * B - A * C > 0.) { float r = sqrt(B * B - A * C); ctCutS = vec2((-B - r) / A, (-B + r) / A); }
  }
  for (int n = 0; n < ${WALK_BLOCKS}; n++) {
    if (t * along > reach) break;
    float tp = d.x != 0. ? ((d.x > 0. ? cell.x + 1. : cell.x) * pitch.x - o.x) / d.x : 1.e30;
    float tq = d.y != 0. ? ((d.y > 0. ? cell.y + 1. : cell.y) * pitch.y - o.y) / d.y : 1.e30;
    float leave = min(tp, tq), low = min(o.z + d.z * t, o.z + d.z * leave);
    float best = -1., bestKind = 0.;
    vec3 bestN = vec3(0.);
    vec4 bestLot = vec4(0.);
    vec2 at = cell - range.yz;
    vec4 block = vec4(0.);
    if (at.x >= 0. && at.y >= 0. && at.x < size.x && at.y < size.y) block = texelFetch(uCtDir, ivec2(at) + ivec2(0, int(size.z)), 0);
    if (block.z > 0. && low < block.z) {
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
          float hit = ctBox(o, d, vec3(rect.xy + it.x, 0.), vec3(rect.zw - it.x, it.y));
          if (hit >= 0. && hit <= leave + 1.e-4 && (best < 0. || hit < best)) {
            best = hit; bestN = ctNormal; bestKind = 0.;
            vec4 more = texelFetch(uCtLots, ivec2((texel + 3) % ${LOTS_WIDE}, (texel + 3) / ${LOTS_WIDE}), 0);
            bestLot = vec4(more.xyz, it.y);
          }
        }
      }
    }
    float wlo = mod(cell.x, range.x) == 0. ? grid.w : grid.z, whi = mod(cell.x + 1., range.x) == 0. ? grid.w : grid.z;
    float vlo = mod(cell.y, range.x) == 0. ? grid.w : grid.z, vhi = mod(cell.y + 1., range.x) == 0. ? grid.w : grid.z;
    if (stack.y > 0. && low <= 0.) {
      if (block.w >= 2.) {
        float hit = ctBox(o, d, vec3(cell.x * pitch.x + wlo * .5, cell.y * pitch.y + vlo * .5, -depth), vec3((cell.x + 1.) * pitch.x - whi * .5, (cell.y + 1.) * pitch.y - vhi * .5, 0.));
        if (hit >= 0. && hit <= leave + 1.e-4 && (best < 0. || hit < best)) { best = hit; bestN = ctNormal; bestKind = 1.; bestLot = vec4(0.); }
      }
      if (block.w >= 2.) for (int side = 0; side < 2; side++) for (int level = 0; level < ${STACK_LEVELS}; level++) {
        if (float(level) >= stack.y) break;
        float top = -float(level) * stack.x;
        if (low > top) continue;
        float lp = cell.x + float(side), cp = lp * pitch.x, wp = (side == 0 ? wlo : whi) * .5;
        float m0 = floor(cell.y * pitch.y / ${f(SLOT)}), m1 = floor((cell.y + 1.) * pitch.y / ${f(SLOT)});
        for (int i = 0; i < ${CELL_SLOTS}; i++) {
          float m = m0 + float(i);
          if (m > m1) break;
          if (ctUnit(seed, 71, 0, int(lp), int(m), level) >= ${f(BRIDGE_FILL)}) continue;
          float c = (m + .5 + .4 * (ctUnit(seed, 72, 0, int(lp), int(m), level) - .5)) * ${f(SLOT)}, w = 5. + 7. * ctUnit(seed, 73, 0, int(lp), int(m), level);
          float hit = ctBox(o, d, vec3(cp - wp, c - w, top - ${f(BRIDGE_THICK)}), vec3(cp + wp, c + w, top));
          if (hit >= 0. && hit <= leave + 1.e-4 && (best < 0. || hit < best)) { best = hit; bestN = ctNormal; bestKind = 2.; bestLot = vec4(0., 0., 0., top); }
        }
        float lq = cell.y + float(side), cq = lq * pitch.y, wq = (side == 0 ? vlo : vhi) * .5;
        m0 = floor(cell.x * pitch.x / ${f(SLOT)}); m1 = floor((cell.x + 1.) * pitch.x / ${f(SLOT)});
        for (int i = 0; i < ${CELL_SLOTS}; i++) {
          float m = m0 + float(i);
          if (m > m1) break;
          if (ctUnit(seed, 71, 1, int(lq), int(m), level) >= ${f(BRIDGE_FILL)}) continue;
          float c = (m + .5 + .4 * (ctUnit(seed, 72, 1, int(lq), int(m), level) - .5)) * ${f(SLOT)}, w = 5. + 7. * ctUnit(seed, 73, 1, int(lq), int(m), level);
          float hit = ctBox(o, d, vec3(c - w, cq - wq, top - ${f(BRIDGE_THICK)}), vec3(c + w, cq + wq, top));
          if (hit >= 0. && hit <= leave + 1.e-4 && (best < 0. || hit < best)) { best = hit; bestN = ctNormal; bestKind = 2.; bestLot = vec4(0., 0., 0., top); }
        }
      }
    }
    if (uCtLanes > .5 && grid.w != grid.z && block.w >= 2.) {
      float until = best >= 0. ? min(leave, best) : leave;
      for (int side = 0; side < 2; side++) for (int band = 0; band < ${LANES.bands}; band++) {
        float h = ${f(LANES.first)} + ${f(LANES.step)} * float(band);
        for (int axis = 0; axis < 2; axis++) {
          float line = (axis == 0 ? cell.x : cell.y) + float(side);
          if (mod(line, range.x) != 0.) continue;
          float centre = line * (axis == 0 ? pitch.x : pitch.y), oa = axis == 0 ? o.x : o.y, da = axis == 0 ? d.x : d.y, ob = axis == 0 ? o.y : o.x, db = axis == 0 ? d.y : d.x;
          float A = da * da + d.z * d.z;
          if (A < 1.e-9) continue;
          float ts = -((oa - centre) * da + (o.z - h) * d.z) / A;
          if (ts < t || ts >= until) continue;
          float dmin = length(vec2(oa + da * ts - centre, o.z + d.z * ts - h));
          float r = ${f(LANES.size)} + ${LANES.spread} * ts;
          if (dmin > 5. * r) continue;
          float x = clamp(ts / ${f(LANES.far)}, 0., 1.), w = x * x * (3. - 2. * x);
          float heading = mod(line + float(band), 2.) == 0. ? 1. : -1.;
          float run = ((ob + db * ts) * heading - ${f(LANES.speed)} * uCtTime) / ${f(LANES.spacing)} + ctUnit4(seed, 81, axis, int(line), band);
          float off = (fract(run) - .5) * ${f(LANES.spacing)}, blob = exp(-(off * off) / ${f(2 * LANES.length * LANES.length)});
          float glow = mix(blob, ${LANE_MEAN}, w) * exp(-(dmin * dmin) / (2. * r * r)) * (${f(LANES.size)} / r);
          if (heading * db < 0.) ctLanes.x += glow; else ctLanes.y += glow;
        }
      }
    }
    if (best >= 0.) { ctNormal = bestN; ctLot = bestLot; ctKind = bestKind; return best; }
    if (o.z + d.z * leave < -depth) return -1.;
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
  float best = -1., bestKind = 0.;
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
      best = t + start; bestLot = ctLot; bestKind = ctKind; ctDistrict = k;
      bestN = vec3(m.x * ctNormal.x + m.z * ctNormal.y, m.y * ctNormal.x + m.w * ctNormal.y, ctNormal.z);
    }
  }
  ctNormal = bestN; ctLot = bestLot; ctKind = bestKind;
  return best;
}
`;

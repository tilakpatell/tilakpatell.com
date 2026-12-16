// The walk through a district's lot table, in GLSL: the same steps as walk.js's
// `castDistrict`, reading the table pack.js wrote. Held to it in a browser by
// tests/walk-gpu.mjs. WebGL2 (GLSL ES 3.00).
import { LANES, LANE_MEAN } from './decks.js';
import { TOWER_TIERS } from './districts.js';
import { HUB_SLOTS, TRENCH_SLOTS } from './hubs.js';
import { TIERS } from './massing.js';
import { BRIDGES, LOTS_WIDE, LOT_TEXELS } from './pack.js';

// The most blocks a ray walks and the most lots it tests in one block.
export const WALK_BLOCKS = 96;
export const BLOCK_LOTS = 96;
// The most bridges a ray tests in one cell.
export const CELL_BRIDGES = 64;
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
uniform vec4 uCtLook[${count}];   // age, 1 where people live, lamps (0 sodium, 1 mercury, 2 LED), kind (pack.js lookOf)
uniform vec4 uCtHub[${HUB_SLOTS}];      // hubs.js packHubs: x, y in the visitor's frame, the megatower's foot, its height (0: none)
uniform vec4 uCtHubB[${HUB_SLOTS}];     // the basin's radius, the hub's id
uniform vec4 uCtTrench[${TRENCH_SLOTS}];  // the two hubs a trench joins: x0, y0, x1, y1
uniform vec4 uCtTrenchW[${TRENCH_SLOTS}]; // half its width, its depth, its id
uniform float uCtLanes;           // 1 when the city's traffic flies in lanes
uniform float uCtTime;

// hash.js's mix and hash, for the one thing hashed a pixel: a lane's phase.
uint ctMix(uint h) { h ^= h >> 16; h *= 0x7feb352du; h ^= h >> 15; h *= 0x846ca68bu; h ^= h >> 16; return h; }
uint ctStep(uint h, int n) { return ctMix(h ^ uint(n)) + 0x85ebca6bu; }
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
// (a building, its roof's plant, a block's solid under the surface, a bridge),
// or -1; sets ctNormal (grid frame), ctLot (id 0..1, height, storeys, the top
// met), ctKind (0 a building, 1 a block's solid, 2 a bridge, 3 plant), ctRect
// and ctSpan (the box met: its corners in the grid frame, its bottom and top),
// and adds to ctLanes (toward, away) the light of the lanes passed on the way.
vec4 ctLot; float ctKind; vec2 ctLanes; vec4 ctRect; vec2 ctSpan;
vec4 ctFetch(int texel) { return texelFetch(uCtLots, ivec2(texel % ${LOTS_WIDE}, texel / ${LOTS_WIDE}), 0); }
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
    vec4 bestLot = vec4(0.), bestRect = vec4(0.);
    vec2 bestSpan = vec2(0.);
    vec2 at = cell - range.yz;
    vec4 block = vec4(0.);
    if (at.x >= 0. && at.y >= 0. && at.x < size.x && at.y < size.y) block = texelFetch(uCtDir, ivec2(at) + ivec2(0, int(size.z)), 0);
    int first = int(block.x), bridges = int(floor(block.y / ${f(BRIDGES)})), count = int(block.y) - bridges * ${BRIDGES};
    if (block.z > 0. && low < block.z) {
      int row = 0;
      for (int m = 0; m < ${BLOCK_LOTS}; m++) {
        if (row >= count) break;
        int texel = (first + row) * ${LOT_TEXELS};
        vec4 rect = ctFetch(texel), ta = ctFetch(texel + 1), tb = ctFetch(texel + 2), more = ctFetch(texel + 3);
        for (int tier = 0; tier < ${TIERS}; tier++) {
          vec2 it = tier == 0 ? ta.xy : tier == 1 ? ta.zw : tier == 2 ? tb.xy : tb.zw;
          if (it.y <= 0.) break;
          float hit = ctBox(o, d, vec3(rect.xy + it.x, 0.), vec3(rect.zw - it.x, it.y));
          if (hit >= 0. && hit <= leave + 1.e-4 && (best < 0. || hit < best)) {
            best = hit; bestN = ctNormal; bestKind = 0.; bestLot = vec4(more.xyz, it.y);
            bestRect = vec4(rect.xy + it.x, rect.zw - it.x); bestSpan = vec2(0., it.y);
          }
        }
        // The plant on its roof, in the rows after it; looked at only when the
        // ray passes through the lot's box up to the plant's top.
        int plantRows = int(mod(more.w, 4.));
        if (plantRows > 0 && ctBox(o, d, vec3(rect.xy, 0.), vec3(rect.zw, floor(more.w / 4.))) >= 0.) {
          for (int r = 1; r <= 2; r++) {
            if (r > plantRows) break;
            int pt = (first + row + r) * ${LOT_TEXELS};
            vec4 ra = ctFetch(pt), rb = ctFetch(pt + 1), zz = ctFetch(pt + 2);
            for (int b = 0; b < 2; b++) {
              vec4 rr = b == 0 ? ra : rb; vec2 z = b == 0 ? zz.xy : zz.zw;
              if (z.y <= z.x) continue;
              float hit = ctBox(o, d, vec3(rr.xy, z.x), vec3(rr.zw, z.y));
              if (hit >= 0. && hit <= leave + 1.e-4 && (best < 0. || hit < best)) { best = hit; bestN = ctNormal; bestKind = 3.; bestLot = vec4(more.xyz, z.y); bestRect = rr; bestSpan = z; }
            }
          }
        }
        row += 1 + plantRows;
      }
    }
    float wlo = mod(cell.x, range.x) == 0. ? grid.w : grid.z, whi = mod(cell.x + 1., range.x) == 0. ? grid.w : grid.z;
    float vlo = mod(cell.y, range.x) == 0. ? grid.w : grid.z, vhi = mod(cell.y + 1., range.x) == 0. ? grid.w : grid.z;
    if (stack.y > 0. && low <= 0.) {
      if (mod(block.w, 4.) >= 2.) {
        vec3 lo = vec3(cell.x * pitch.x + wlo * .5, cell.y * pitch.y + vlo * .5, -depth), hi = vec3((cell.x + 1.) * pitch.x - whi * .5, (cell.y + 1.) * pitch.y - vhi * .5, 0.);
        float hit = ctBox(o, d, lo, hi);
        if (hit >= 0. && hit <= leave + 1.e-4 && (best < 0. || hit < best)) { best = hit; bestN = ctNormal; bestKind = 1.; bestLot = vec4(0.); bestRect = vec4(lo.xy, hi.xy); bestSpan = vec2(lo.z, 0.); }
      }
      // The bridges the table holds for this cell, after its lots.
      for (int m = 0; m < ${CELL_BRIDGES}; m++) {
        if (m >= bridges) break;
        int texel = (first + count + m) * ${LOT_TEXELS};
        vec4 rect = ctFetch(texel), ta = ctFetch(texel + 1);
        float under = ctFetch(texel + 2).x;
        if (low > ta.y) continue;
        float hit = ctBox(o, d, vec3(rect.xy, under), vec3(rect.zw, ta.y));
        if (hit >= 0. && hit <= leave + 1.e-4 && (best < 0. || hit < best)) { best = hit; bestN = ctNormal; bestKind = 2.; bestLot = vec4(0., 0., 0., ta.y); bestRect = rect; bestSpan = vec2(under, ta.y); }
      }
    }
    if (uCtLanes > .5 && grid.w != grid.z && mod(block.w, 4.) >= 2.) {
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
    if (best >= 0.) { ctNormal = bestN; ctLot = bestLot; ctKind = bestKind; ctRect = bestRect; ctSpan = bestSpan; return best; }
    if (o.z + d.z * leave < -depth) return -1.;
    t = leave;
    if (tp < tq) cell.x += stepc.x; else cell.y += stepc.y;
  }
  return -1.;
}

// The ray (o, d) in the visitor's flat frame (x, y on the ground in metres from
// the point under the visitor, z up) against every near district's table: the
// first building met, or -1. Sets ctNormal (the visitor's frame), ctLot,
// ctKind, ctRect and ctSpan (in that district's grid frame) and ctDistrict. A district is walked only where the ray is over its reach.
int ctDistrict;
float ctNear(vec3 o, vec3 d, float reach) {
  float best = -1., bestKind = 0.;
  vec3 bestN = vec3(0.); vec4 bestLot = vec4(0.), bestRect = vec4(0.); vec2 bestSpan = vec2(0.);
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
      best = t + start; bestLot = ctLot; bestKind = ctKind; bestRect = ctRect; bestSpan = ctSpan; ctDistrict = k;
      bestN = vec3(m.x * ctNormal.x + m.z * ctNormal.y, m.y * ctNormal.x + m.w * ctNormal.y, ctNormal.z);
    }
  }
  ctNormal = bestN; ctLot = bestLot; ctKind = bestKind; ctRect = bestRect; ctSpan = bestSpan;
  return best;
}

// The ray (o, d) in the visitor's frame against the megatowers round it, each a
// stack of cylinders (hubs.js castTower): t or -1. On a hit sets ctNormal,
// ctKind 4, ctLot (the hub's id, the tower's height, its storeys, the tier's
// top), ctRect (the axis x, y, the tier's radius, the tier) and ctSpan.
float ctTowers(vec3 o, vec3 d) {
  float best = -1.;
  for (int h = 0; h < ${HUB_SLOTS}; h++) {
    vec4 hub = uCtHub[h];
    if (hub.w <= 0.) continue;
    vec2 oc = o.xy - hub.xy;
    float A = dot(d.xy, d.xy), B = dot(oc, d.xy);
    for (int k = 0; k < ${TOWER_TIERS}; k++) {
      float r = hub.z * (1. - float(k) / ${f(TOWER_TIERS + 1)}), top = hub.w * pow(float(k + 1) / ${f(TOWER_TIERS)}, .8);
      float C = dot(oc, oc) - r * r, r0 = -1.e30, r1 = 1.e30, z0 = -1.e30, z1 = 1.e30;
      if (A < 1.e-12) { if (C >= 0.) continue; }
      else { float disc = B * B - A * C; if (disc < 0.) continue; float q = sqrt(disc); r0 = (-B - q) / A; r1 = (-B + q) / A; }
      if (abs(d.z) < 1.e-12) { if (o.z < 0. || o.z > top) continue; }
      else { float a = -o.z / d.z, b = (top - o.z) / d.z; z0 = min(a, b); z1 = max(a, b); }
      float enter = max(max(r0, z0), 0.), leave = min(r1, z1);
      if (enter > leave || (best >= 0. && enter >= best)) continue;
      best = enter;
      vec2 at = oc + d.xy * enter;
      ctNormal = r0 >= z0 ? vec3(at / r, 0.) : vec3(0., 0., d.z < 0. ? 1. : -1.);
      ctLot = vec4(uCtHubB[h].y, hub.w, floor(hub.w / 4.2), top); ctKind = 4.; ctRect = vec4(hub.xy, r, float(k)); ctSpan = vec2(0., top);
    }
  }
  return best;
}

// Everything built round the visitor: the near districts' tables and the
// megatowers. The march's one call (Astra's, later).
float ctHit(vec3 o, vec3 d, float reach) {
  float t = ctNear(o, d, reach);
  int k = ctDistrict; vec3 n = ctNormal; vec4 lot = ctLot, rect = ctRect; vec2 span = ctSpan; float kind = ctKind;
  float tt = ctTowers(o, d);
  if (tt >= 0. && (t < 0. || tt < t)) { ctDistrict = 0; return tt; }
  ctDistrict = k; ctNormal = n; ctLot = lot; ctRect = rect; ctSpan = span; ctKind = kind;
  return t;
}
`;

// The city's far twin, in GLSL: districts.js's rules at the scale of a
// district, so any direction on the planet says what district it is in, of
// what kind and value, with no table: the city beyond the near districts round
// a visitor, from 2 km up, from 60 km and from orbit. The cube lattice, the
// wander of its borders, the hubs and their value, a district's kind, the
// basins and the trenches, with the same integer hashes as hash.js, so the two
// agree district for district (tests/far-gpu.mjs). It gives the two terms a
// planet's surface needs from orbit: the city's tone by day (cfTone) and its
// light by night (cfLights). WebGL2 (GLSL ES 3.00); needs glsl.js's ctMix.
import { CAPITAL_FALLOFF, CAPITAL_REACH, HUB_REACH, HUB_SHARE, KINDS, LAWS, kindByValue } from './districts.js';
import { PLATE_SLOPE } from './ground.js';
import { JITTER } from './lattice.js';

const f = (x) => (Number.isInteger(x) ? `${x}.` : `${x}`);
const SALT = { hub: 11, hubAt: 12, warp: 21, kind: 31, pattern: 32, edge: 41 };
const K = Object.fromEntries(KINDS.map((k, n) => [k, n]));
const TONE = KINDS.map((k) => LAWS[k].tone);
const MEDIAN = KINDS.map((k) => (LAWS[k].built ? LAWS[k].median : 0));
const HOMES = KINDS.map((k) => (LAWS[k].homes ? 1 : 0));
const SLOPES = KINDS.map((k) => PLATE_SLOPE[k]);
const BUILT = KINDS.map((k) => (LAWS[k].built ? 1 : 0));

// What a district is on average when it is under a pixel: kindByValue averaged
// over its hash, for each band of the land's value its thresholds cut (to 0.02,
// 0.3, 0.5, 0.72, above) and for the planet's polar caps and the rest. `tone` is
// the expected albedo; `homes`, `offices` and `built` weigh the lit windows and
// the lamps as cfLights does, so the mean is the mean of what is drawn near.
export const BANDS = [0.01, 0.2, 0.4, 0.6, 0.85];
const lightsFactor = (kind) => 0.4 + 0.6 * Math.min(LAWS[kind].median / 60, 1.5);
export const MEANS = BANDS.flatMap((v) => [false, true].map((polar) => {
  let tone = 0, homes = 0, offices = 0, built = 0;
  const n = 2000;
  for (let i = 0; i < n; i++) {
    const kind = kindByValue(v, (i + 0.5) / n, polar), law = LAWS[kind];
    tone += law.tone / n;
    if (law.built) { built += 1 / n; if (law.homes) homes += lightsFactor(kind) / n; else offices += lightsFactor(kind) / n; }
  }
  return { tone, homes, offices, built };
}));

export const cityFarGLSL = () => `
uniform highp uint uCfSeed;  // the world's city seed
uniform float uCfNs;         // sectors a face edge
uniform float uCfRadius;     // the planet's radius, metres
uniform float uCfFloor;      // the land's value where no hub reaches (profile.floor)
uniform vec4 uCfCapital;     // the capital's direction, 1 when there is one

const float CF_TONE[${TONE.length}] = float[](${TONE.map(f).join(', ')});
const float CF_MEDIAN[${MEDIAN.length}] = float[](${MEDIAN.map(f).join(', ')});
const float CF_HOMES[${HOMES.length}] = float[](${HOMES.map(f).join(', ')});
const float CF_QUARTER = .78539816;
const vec4 CF_MEANS[${MEANS.length}] = vec4[](${MEANS.map((m) => `vec4(${[m.tone, m.homes, m.offices, m.built].map((x) => x.toFixed(6)).join(', ')})`).join(', ')});

// hash.js's hash and unit over any number of integers, a step at a time.
uint cfStart() { return 0x9e3779b9u; }
uint cfStep(uint h, uint n) { return ctMix(h ^ n) + 0x85ebca6bu; }
uint cfStepI(uint h, int n) { return cfStep(h, uint(n)); }
float cfUnit(uint h) { return float(ctMix(h) >> 8) / 16777216.; }
float cfSigned(uint h) { return float(ctMix(h) >> 8) / 8388608. - 1.; }
uint cfPoint(ivec3 p) { return cfStepI(cfStepI(cfStepI(cfStepI(cfStart(), p.x), p.y), p.z), int(uCfSeed)); }

// lattice.js: a face's axes, a direction's face and coordinates, a cube point's direction.
ivec4 cfAxes(int face) { int a = face / 2; return ivec4(a, (a + 1) % 3, (a + 2) % 3, (face & 1) == 1 ? 1 : -1); }
vec3 cfFace(vec3 d, float n) { // face, s, t
  vec3 ad = abs(d); int a = ad.x >= ad.y && ad.x >= ad.z ? 0 : ad.y >= ad.z ? 1 : 2;
  int face = a * 2 + (d[a] > 0. ? 1 : 0); ivec4 ax = cfAxes(face); float m = abs(d[a]);
  return vec3(float(face), clamp((atan(d[ax.y] / m) / CF_QUARTER + 1.) * .5 * n, 0., n), clamp((atan(d[ax.z] / m) / CF_QUARTER + 1.) * .5 * n, 0., n));
}
vec3 cfCubePoint(int face, float s, float t, float n) { ivec4 ax = cfAxes(face); vec3 p = vec3(0.); p[ax.x] = ax.w > 0 ? n : 0.; p[ax.y] = s; p[ax.z] = t; return p; }
float cfWarp(float c, float n) { return c <= 0. ? -1. : c >= n ? 1. : tan(CF_QUARTER * (2. * c / n - 1.)); }
vec3 cfCubeDir(vec3 p, float n) { return normalize(vec3(cfWarp(p.x, n), cfWarp(p.y, n), cfWarp(p.z, n))); }
float cfAngle(vec3 a, vec3 b) { return atan(length(cross(a, b)), dot(a, b)); }

// districts.js's hubAt: a hub on a sector corner, or none (weight 0).
struct CfHub { vec3 dir; float weight, reach, falloff, basin, tower, foot, mega; };
CfHub cfHubAt(ivec3 p) {
  CfHub h; h.weight = 0.;
  uint base = cfPoint(p), hub = cfStepI(base, ${SALT.hub});
  if (cfUnit(hub) >= ${f(HUB_SHARE)}) return h;
  float reach = ${f(HUB_REACH)} * 1.5707963 / uCfNs, jr = ${f(JITTER)} * 1.5707963 / uCfNs / 1.7320508;
  uint at = cfStepI(base, ${SALT.hubAt});
  h.dir = normalize(cfCubeDir(vec3(p), uCfNs) + vec3(cfSigned(cfStepI(at, 1)), cfSigned(cfStepI(at, 2)), cfSigned(cfStepI(at, 3))) * jr);
  h.weight = .55 + .45 * cfUnit(cfStepI(hub, 1)); h.reach = reach; h.falloff = reach * (.2 + .12 * cfUnit(cfStepI(hub, 2)));
  h.mega = cfUnit(cfStepI(hub, 3)) < .7 ? 1. : 0.; h.basin = 1100. + 300. * cfUnit(cfStepI(hub, 4));
  h.tower = 1200. + 800. * cfUnit(cfStepI(hub, 5)); h.foot = 180. + 80. * cfUnit(cfStepI(hub, 6));
  return h;
}
// A sector's four corners, in turn round it.
void cfCorners(vec3 d, out ivec3 c[4]) {
  vec3 ft = cfFace(d, uCfNs); int face = int(ft.x); float i = min(uCfNs - 1., floor(ft.y)), j = min(uCfNs - 1., floor(ft.z));
  c[0] = ivec3(cfCubePoint(face, i, j, uCfNs)); c[1] = ivec3(cfCubePoint(face, i + 1., j, uCfNs)); c[2] = ivec3(cfCubePoint(face, i + 1., j + 1., uCfNs)); c[3] = ivec3(cfCubePoint(face, i, j + 1., uCfNs));
}
float cfCut(float t) { return t >= 1. ? 0. : (1. - t * t) * (1. - t * t); }

// districts.js's valueAt, a planet-wide city.
float cfValue(vec3 d) {
  ivec3 c[4]; cfCorners(d, c);
  float sum = 0.;
  for (int k = 0; k < 4; k++) { CfHub h = cfHubAt(c[k]); if (h.weight <= 0.) continue; float a = cfAngle(d, h.dir); sum += h.weight * exp(-a / h.falloff) * cfCut(a / h.reach); }
  if (uCfCapital.w > .5) { float km = cfAngle(d, uCfCapital.xyz) * uCfRadius / 1000.; sum += exp(-km / ${f(CAPITAL_FALLOFF)}) * cfCut(km / ${f(CAPITAL_REACH)}); }
  return clamp(uCfFloor + (1. - uCfFloor) * sum, 0., 1.);
}

// districts.js's wander: the lattice's borders as gentle curves.
float cfSmooth(float x) { return x * x * (3. - 2. * x); }
vec3 cfWander(vec3 d) {
  float nd = uCfNs * 32., cell = 1.5707963 / nd, k = 1. / (3. * cell), amp = .3 * cell;
  vec3 x = d * k, X = floor(x), q = vec3(cfSmooth(x.x - X.x), cfSmooth(x.y - X.y), cfSmooth(x.z - X.z));
  vec3 o;
  for (int a = 0; a < 3; a++) {
    float c[8];
    for (int n = 0; n < 8; n++) { ivec3 at = ivec3(X) + ivec3(n & 1, (n >> 1) & 1, (n >> 2) & 1); c[n] = cfSigned(cfStepI(cfStepI(cfPoint(at), ${SALT.warp}), a)); }
    o[a] = mix(mix(mix(c[0], c[1], q.x), mix(c[2], c[3], q.x), q.y), mix(mix(c[4], c[5], q.x), mix(c[6], c[7], q.x), q.y), q.z);
  }
  return normalize(d + amp * o);
}

// A district: its kind's place in KINDS, its value, its id as 0..1, its centre
// and its axes, and the kind of what the direction is on (-1 a district, else
// 1 a hub's basin, 2 a trench) with how far into it (metres).
struct CfDistrict { int kind; float value, id, on, into, edge, depth; uint hid; vec3 centre, e1, e2; };
CfDistrict cfDistrict(vec3 d) {
  CfDistrict r; float nd = uCfNs * 32.;
  vec3 ft = cfFace(cfWander(d), nd); int face = int(ft.x); float i = min(nd - 1., floor(ft.y)), j = min(nd - 1., floor(ft.z));
  // How far to the district's nearest border, where its arterial runs (metres, near enough for the far view).
  vec2 fr = ft.yz - vec2(i, j); r.edge = min(min(fr.x, 1. - fr.x), min(fr.y, 1. - fr.y)) * 1.5707963 / nd * uCfRadius;
  r.centre = cfCubeDir(cfCubePoint(face, i + .5, j + .5, nd), nd);
  vec3 east = cfCubeDir(cfCubePoint(face, i + 1., j + .5, nd), nd), west = cfCubeDir(cfCubePoint(face, i, j + .5, nd), nd);
  vec3 e = east - west; r.e1 = normalize(e - dot(e, r.centre) * r.centre); r.e2 = cross(r.centre, r.e1);
  uint id = ctMix(cfStepI(cfStepI(cfStepI(cfStepI(cfStart(), face), int(i)), int(j)), int(uCfSeed)));
  r.hid = id; r.id = float(id >> 8) / 16777216.;
  r.value = cfValue(r.centre);
  float h = cfUnit(cfStep(cfStep(cfStart(), id), ${SALT.kind}u)), v = r.value;
  int kind;
  if (v <= .02) kind = ${K.none};
  else if (abs(asin(r.centre.y)) > 62. * .01745329 && h < .5) kind = ${K.heat};
  else if (v > .72) kind = h < .015 ? ${K.park} : ${K.core};
  else if (v > .5) kind = h < .015 ? ${K.park} : h < .1 ? ${K.port} : h < .6 ? ${K.high} : ${K.mid};
  else if (v > .3) kind = h < .015 ? ${K.park} : h < .18 ? ${K.works} : h < .3 ? ${K.heat} : h < .64 ? ${K.mid} : ${K.old};
  else kind = h < .3 ? ${K.works} : h < .55 ? ${K.old} : ${K.low};
  r.kind = kind; r.on = -1.; r.into = 0.; r.depth = 0.;
  // A hub's basin or a trench takes the ground first, as cityAt has it.
  ivec3 c[4]; cfCorners(d, c);
  CfHub hubs[4];
  for (int k = 0; k < 4; k++) { hubs[k] = cfHubAt(c[k]); if (hubs[k].weight > 0. && cfAngle(d, hubs[k].dir) * uCfRadius < hubs[k].basin) { r.on = 1.; r.into = cfAngle(d, hubs[k].dir) * uCfRadius; return r; } }
  for (int k = 0; k < 4; k++) {
    CfHub a = hubs[k], b = hubs[(k + 1) % 4];
    if (a.weight <= 0. || b.weight <= 0.) continue;
    ivec3 p = c[k], q = c[(k + 1) % 4];
    bool first = p.x != q.x ? p.x < q.x : p.y != q.y ? p.y < q.y : p.z < q.z;
    ivec3 lo = first ? p : q, hi = first ? q : p;
    uint eh = ctMix(cfStepI(cfStepI(cfStepI(cfStepI(cfStepI(cfStepI(cfStepI(cfStepI(cfStart(), lo.x), lo.y), lo.z), hi.x), hi.y), hi.z), int(uCfSeed)), ${SALT.edge}));
    float half_ = 250. + 750. * float(eh >> 8) / 16777216.;
    vec3 n = cross(a.dir, b.dir);
    float off = abs(asin(dot(d, n) / length(n))) * uCfRadius, span = cfAngle(a.dir, b.dir);
    if (off < half_ && cfAngle(d, a.dir) <= span && cfAngle(d, b.dir) <= span) { r.on = 2.; r.into = half_ - off; r.depth = 150. + 350. * float(eh & 255u) / 255.; return r; }
  }
  return r;
}

// ground.js's districtOf, for the ground under a city (the terrain lane's
// cityGround): the district's id, how much of it is built, its kind's place in
// KINDS, its centre, the steepest its plates may lean, what the direction is on
// (-1 a district, 1 a hub's basin, 2 a trench) and the trench's depth.
const float CF_SLOPE[${SLOPES.length}] = float[](${SLOPES.map(f).join(', ')});
const float CF_BUILT[${BUILT.length}] = float[](${BUILT.map(f).join(', ')});
struct CfGround { uint id; float built; int kind; vec3 centre; float plateSlopeMax, on, depth; };
CfGround cfDistrictOf(vec3 d) {
  CfDistrict r = cfDistrict(d);
  CfGround o; o.id = r.hid; o.built = CF_BUILT[r.kind]; o.kind = r.kind; o.centre = r.centre;
  o.plateSlopeMax = CF_SLOPE[r.kind]; o.on = r.on; o.depth = r.depth;
  return o;
}

// The two terms a planet's surface takes from the city seen whole: its tone by
// day (the albedo of a district as LAWS has it) and its light by night (the
// radiance of its lit windows and lamps, seen from far above, for a share of
// windows lit in homes and in offices).
float cfTone(CfDistrict r) { return r.on > 1.5 ? .07 : r.on > .5 ? .09 : CF_TONE[r.kind] * (.92 + .16 * r.id); }
// The same two, as their mean over the districts of the value's band, for where districts are under a pixel.
vec4 cfMean(CfDistrict r) { float v = r.value; int band = v <= .02 ? 0 : v <= .3 ? 1 : v <= .5 ? 2 : v <= .72 ? 3 : 4; return CF_MEANS[band * 2 + (abs(asin(r.centre.y)) > 62. * .01745329 ? 1 : 0)]; }
float cfMeanTone(CfDistrict r) { return cfMean(r).x; }
float cfMeanLights(CfDistrict r, vec2 litShare) { vec4 m = cfMean(r); return 2.5e-4 * (m.y * litShare.x + m.z * litShare.y) + 6.e-5 * m.w; }
float cfLights(CfDistrict r, vec2 litShare) {
  if (r.on > .5) return 1.2e-4;
  float built = CF_MEDIAN[r.kind] > 0. ? 1. : 0., share = mix(litShare.y, litShare.x, CF_HOMES[r.kind]);
  // Taller districts show more lit wall to a far eye; every built one has its streets' lamps.
  return built * (share * 2.5e-4 * (.4 + .6 * min(CF_MEDIAN[r.kind] / 60., 1.5)) + 6.e-5);
}
`;

// The uniforms cityFarGLSL reads, for a grid `g` (districts.js's gridOf).
export const farUniforms = (g) => ({
  uCfSeed: [g.seed >>> 0], uCfNs: [g.ns], uCfRadius: [g.radius], uCfFloor: [g.profile.floor ?? 0.32],
  uCfCapital: g.capital ? [...g.capital.direction, 1] : [0, 0, 1, 0],
});

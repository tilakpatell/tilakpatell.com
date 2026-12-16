// The city inside Astra's march: what a planet's shader includes and calls when
// its world has a city, under the switch elevated('city') at the call site the
// Astra coordinator agrees (the proposal: after intersectTerrain in shader.js's
// main, the city's colour taken in place of the ground's and Astra's own air
// put over it). Astra's ray is in planet radii from the planet's middle; the
// city's frame is metres on the plane touching the planet under the eye (the
// nearest district's axes), so only the ray's direction crosses per pixel and
// the eye's place is set on the CPU, in double precision.
import { districtAt } from './districts.js';
import { cityFarGLSL, farUniforms } from './far.js';
import { cityWalkGLSL } from './glsl.js';
import { packHubs } from './hubs.js';
import { nearDistricts, packNear } from './pack.js';
import { cityShadeGLSL, exposureOf } from './shade.js';

// How many districts' tables the program holds round the eye.
export const CITY_COUNT = 9;

export const cityAstraGLSL = (count = CITY_COUNT) => `
${cityWalkGLSL(count)}
${cityFarGLSL()}
${cityShadeGLSL(count)}
uniform vec3 uCaE1, uCaE2, uCaUp; // the city frame's axes in Astra's planet frame
uniform vec3 uCaEye;              // the eye in the city's frame, metres (set on the CPU)
uniform float uCaMetres;          // metres an Astra unit: the planet's radius
uniform float uCaOn;              // 1 where the world in view has a city

// Whether the last cityMarch met something built, and its colour before the air.
bool caMet; vec3 caCol;
vec3 caDir(vec3 rd) { return normalize(vec3(dot(rd, uCaE1), dot(rd, uCaE2), dot(rd, uCaUp))); }

// Astra's ray (ro, rd) and the t of its ground (planet radii): the t of what the
// city has standing nearer than the ground, or tHit when nothing does.
float cityMarch(vec3 ro, vec3 rd, float tHit) {
  caMet = false;
  if (uCaOn < .5) return tHit;
  vec3 d = caDir(rd);
  float tm = tHit * uCaMetres;
  ctLanes = vec2(0.);
  float t = ctHit(uCaEye, d, 14000.);
  if (t >= 0. && t < tm) {
    caMet = true;
    caCol = csBuilt(uCaEye, d, t, ctNormal, ctLot, ctRect, ctSpan, ctKind, ctDistrict);
    return t / uCaMetres;
  }
  // The far city's relief, while the eye is low enough to see it stand up.
  float tf = uCaEye.z < 3.e4 ? csFarRelief(uCaEye, d, min(tm, 2.e5)) : -1.;
  if (tf > 0.) { caMet = true; caCol = csFarBuilding(uCaEye, d, tf); return tf / uCaMetres; }
  return tHit;
}

// The ground where the city stands, in place of Astra's own colour at a ground hit (tHit, planet radii):
// its streets, squares and basins near, its far districts' tone, grid and lights beyond, with the city's
// own shadows; Astra's air goes over it as over its ground. 'col' (Astra's) is kept where there is no city.
vec3 cityGround(vec3 col, vec3 rd, float tHit, vec3 tint) {
  if (uCaOn < .5) return col;
  vec3 d = caDir(rd); float tm = tHit * uCaMetres, s;
  vec3 pc = uCaEye + d * tm;
  csFloor(uCaEye, d);
  if (csFloorKind > .5 && csFloorKind < 1.5) { csFloorT = tm; csFloorG = pc.xy - uCtHub[csFloorK].xy; return csGround(uCaEye, d, tm, s) * tint; }
  bool near = false; int gk = 0; float best = 1.e30; vec2 gp = vec2(0.);
  for (int i = 0; i < ${count}; i++) {
    vec4 m = uCtTurn[i]; vec2 q = vec2(m.x * pc.x + m.y * pc.y + uCtAt[i].x, m.z * pc.x + m.w * pc.y + uCtAt[i].y);
    float r = length(q);
    if (r < uCtDirSize[i].w * .5) near = true;
    if (r < best) { best = r; gk = i; gp = q; }
  }
  if (near) { csFloorT = tm; csFloorK = gk; csFloorG = gp; csFloorShaft = 0.; csFloorN = vec3(0., 0., 1.); csFloorKind = 0.; return csGround(uCaEye, d, tm, s) * tint; }
  return csFarGround(uCaEye, d, tm) * tint;
}
`;

// What the program needs for an eye at `eye` (a unit direction from the
// planet's middle) `altitude` metres over the city's ground (the terrain's
// height under it, `ground` metres over the sphere, is the city's datum):
// `{ packed, uniforms }`, the near districts' tables (two float textures, as
// pack.js packNear) and every uniform the walk, the far twin, the shading and
// the adapter read. `sun` is Astra's light, toward the sun in the planet's
// frame; `litShare` the share of windows lit in homes and offices at the hour.
export function cityForAstra(g, eye, { altitude, count = 9, sun, litShare = [0.4, 0.27], wet = 0, glow = [0, 0, 0], pixel = 0.0012, time = 0 }) {
  const near = nearDistricts(g, eye, count, districtAt), packed = packNear(near, g);
  const first = near[0].district, hubs = packHubs(g, eye, first.e1, first.e2);
  const up = eye, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], { e1, e2 } = hubs.frame;
  return {
    near,
    packed,
    uniforms: {
      ...packed.uniforms, ...hubs.uniforms, ...farUniforms(g),
      uCtLanes: [g.profile.skylanes ? 1 : 0], uCtTime: [time],
      uCsSun: [dot(sun, e1), dot(sun, e2), dot(sun, up)], uCsLit: [litShare[0], litShare[1], wet, time], uCsGlow: glow, uCsMirror: [1], uCsPixel: [pixel], uCsRise: [g.profile.rise ?? 1],
      uCsEyeDir: eye, uCsE1: hubs.frame.e1, uCsE2: hubs.frame.e2,
      uCaE1: e1, uCaE2: e2, uCaUp: up, uCaEye: [0, 0, altitude], uCaMetres: [g.radius], uCaOn: [1],
    },
    exposure: exposureOf(dot(sun, up)),
  };
}

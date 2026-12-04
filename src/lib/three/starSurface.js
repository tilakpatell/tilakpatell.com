// A star's surface: a ball that boils. Granules as fine as rice in the
// star's own colour with darker, redder lanes between them, wide cells that
// turn over slowly, a few spots, and a limb that darkens and reddens; it is
// its own light (no sun lights a sun), bright enough that its tops bloom. One
// material a star, on any unit sphere, so it costs the one draw a plain ball
// did; every star's text is the same, so they share the one program.
//
// From far off the pattern is finer than a pixel and fades to its mean, and
// the whole disc burns brighter, so it blooms as the flat disc it takes over
// from did (the far layer's).
//
// createStarMaterial({ colour, seed, glow = 3 }) → THREE.ShaderMaterial; its uniforms:
//   uTime (starTime's seconds: the boil; a clock that stands still leaves a still star), uColor (the
//   colour, linear), uGlow, uSeed (whole numbers: its own stretch of the noise)
// starTime(t) → the seconds its uTime takes, from any clock (kept small: see below)
// starSeed(text) → [x, y, z]: whole numbers from a star's id, the same every time
// STAR_SURFACE: its numbers (the granules' and cells' frequencies a radius, how fast it boils)
// STAR_VERT, STAR_FRAG: the two stages

import * as THREE from 'three';
import { NOISE } from './noiseGlsl';
import { PLASMA_FLOW } from './plasmaFlow';

export const STAR_SURFACE = Object.freeze({ cells: 3.2, granules: 22, grain: 64, spots: 2.1, boil: 0.02, far: [6, 30], wrap: 3600 });

// A shared clock counts seconds from long ago: added to a point on the ball,
// a number that size leaves a 32-bit float no room for the point, and the
// noise breaks into slabs. The boil reads the clock within an hour (at the
// hour it starts again, the one frame in 3,600 seconds its pattern jumps).
export const starTime = (t) => {
  const x = Number(t) || 0;
  return ((x % STAR_SURFACE.wrap) + STAR_SURFACE.wrap) % STAR_SURFACE.wrap;
};

export function starSeed(text) {
  let h = 2166136261;
  const s = String(text);
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h >>>= 0;
  return [h & 0xff, (h >>> 8) & 0xff, (h >>> 16) & 0xff];
}

export const STAR_VERT = /* glsl */ `
varying vec3 vObj;
varying vec3 vW;
varying vec3 vN;
varying float vFar;
uniform vec2 uFar;
void main() {
  vObj = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * position);
  // how far off it is seen from, in its own radii
  float away = length(cameraPosition - modelMatrix[3].xyz) / max(length(modelMatrix[0].xyz), 1e-6);
  vFar = smoothstep(uFar.x, uFar.y, away);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const f = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));
export const STAR_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uColor;
uniform float uGlow;
varying vec3 vObj;
varying vec3 vW;
varying vec3 vN;
varying float vFar;
${NOISE}
${PLASMA_FLOW}
void main() {
  vec3 n = normalize(vObj);
  vec3 P = plasmaPoint(n, plasmaTurn(n.y, uTime + uSeed.x));
  float foot = max(length(dFdx(P)), length(dFdy(P)));
  float t = uTime * ${f(STAR_SURFACE.boil)};
  // the slow flow everything rides on
  vec3 w = vec3(noise(P * 1.7 + t), noise(P * 1.7 + 5.2 - t), noise(P * 1.7 + 9.1 + t * 0.5));
  vec3 q = P + w * 0.16;
  float cells = fbm(q * ${f(STAR_SURFACE.cells)} + vec3(0.0, t * 1.5, 0.0), 3.0);
  // the granules: two layers sliding against each other boil, where one alone would only drift
  float gk = 1.0 - smoothstep(0.1, 0.45, foot * ${f(STAR_SURFACE.granules)});
  float gran = 0.0;
  if (gk > 0.0) gran = (noise(q * ${f(STAR_SURFACE.granules)} + vec3(t * 5.0, 0.0, 0.0)) + noise(q * ${f(STAR_SURFACE.granules * 1.31)} + 7.0 - vec3(0.0, t * 5.0, 0.0))) * 0.5 * gk;
  float fk = 1.0 - smoothstep(0.1, 0.45, foot * ${f(STAR_SURFACE.grain)});
  float fine = 0.0;
  if (fk > 0.0) fine = noise(q * ${f(STAR_SURFACE.grain)} - t * 9.0) * fk;
  // a few spots, cooler and dark, that wander slowly
  float spot = smoothstep(0.34, 0.5, fbm(P * ${f(STAR_SURFACE.spots)} + 31.7 + t * 0.2, 3.0));
  float heat = 0.5 + 0.6 * cells + 0.34 * gran + 0.12 * fine;
  vec3 lanes = uColor * vec3(0.72, 0.46, 0.38) * 0.42;
  vec3 tops = mix(uColor, vec3(1.0, 0.96, 0.9), 0.12);
  vec3 col = mix(lanes, tops, smoothstep(0.12, 0.82, heat));
  // (where it boils over: these are what blooms from close in)
  col += tops * smoothstep(0.78, 1.15, heat) * 0.6;
  col *= 1.0 - 0.8 * spot;
  // the limb: darker, and redder
  float mu = clamp(dot(normalize(vN), normalize(cameraPosition - vW)), 0.0, 1.0);
  col *= 0.38 + 0.62 * pow(mu, 0.5);
  col *= mix(vec3(1.0, 0.68, 0.5), vec3(1.0), smoothstep(0.0, 0.6, mu));
  // from far off it burns as one light, in its own colour; close in it is
  // held under that, so the tone map leaves its colour and only its tops bloom
  col = mix(col * 0.62, uColor, vFar * 0.85);
  gl_FragColor = vec4(col * uGlow, 1.0);
  #include <colorspace_fragment>
}`;

export function createStarMaterial({ colour = '#ffffff', seed = [0, 0, 0], glow = 3 } = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colour) },
      uGlow: { value: glow },
      uSeed: { value: new THREE.Vector3(seed[0], seed[1], seed[2]) },
      uFar: { value: new THREE.Vector2(STAR_SURFACE.far[0], STAR_SURFACE.far[1]) },
    },
    toneMapped: false,
    fog: false,
  });
}

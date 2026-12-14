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
// With `corona` the same one draw is the star and the light round it: the
// ball is drawn out past STAR_CORONA.reach of its radii, from inside, and each
// pixel works out where its line of sight meets the star. Where it does, the
// surface, at the surface's own depth; where it passes by, the corona, added
// over what is behind it: a bright skin at the limb, a glow that thins with
// height, and streamers that turn slowly. The limb is an edge a pixel soft,
// where the ball's own was a stair. Without it a star is a planet-sized ball
// with weather.
//
// STAR_CALM: { [class]: 0 … 1 } how still a star of a class is: a white dwarf's and a neutron star's faces
//   are all but even and hot, their halos hard; every other class boils (0)
// createStarMaterial({ colour, seed, glow = 3, corona = false, streamers = true, calm = 0 }) → THREE.ShaderMaterial; its uniforms:
//   uTime (starTime's seconds: the boil; a clock that stands still leaves a still star), uColor (the
//   colour, linear), uGlow, uSeed (whole numbers: its own stretch of the noise), uCalm (a uniform, so a
//   still star is the same program)
//   with corona: transparent (its glow added, its surface whole), drawn from inside, its depth written
//   a pixel at a time; on starShell()'s geometry, never a plain unit ball. streamers: false leaves the
//   corona an even glow (a phone's tier: one program more, the noise over its whole area not paid for)
// starShell() → the unit shell a corona'd star is drawn on (shared; its bounds reach the corona's edge)
// STAR_CORONA: { reach (radii the light reaches to), shell (the mesh's, a little past it), fade (the height its
//   last fade to nothing starts at) }
// starTime(t) → the seconds its uTime takes, from any clock (kept small: see below)
// starSeed(text) → [x, y, z]: whole numbers from a star's id, the same every time
// STAR_SURFACE: distance fade and clock period
// STAR_VERT, STAR_FRAG: the two stages

import * as THREE from 'three';
import { ASTRA_FLARE, ASTRA_FUSION, starNoise } from './astraFusion';
import { PLASMA_FLOW } from './plasmaFlow';

export const STAR_SURFACE = Object.freeze({ far: [6, 30], wrap: 3600 });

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
const STAR_HEAD = /* glsl */ `
uniform float uTime;
uniform vec3 uColor;
uniform float uGlow;
uniform float uCalm;
varying vec3 vObj;
varying vec3 vW;
varying vec3 vN;
varying float vFar;
uniform vec3 uSeed;
${ASTRA_FUSION}
${PLASMA_FLOW}
// the surface where the line of sight meets it: P the point on the ball its flow has carried there,
// foot how much of the ball a pixel covers there, mu how square on it is seen
vec3 starSurfaceAt(vec3 P, float foot, float mu) {
  // A compact remnant is much quieter and hotter. Resolve the photosphere
  // only while it can affect this pixel, then match the distant marker.
  if (vFar >= 1.0) return uColor;
  vec3 disc = astraFusion(P, mu, foot, uTime, uSeed, uColor, -1.0) * 0.5;
  vec3 surface = mix(disc, uColor * (0.8 + 0.2 * mu), uCalm);
  return mix(surface, uColor, vFar);
}`;
export const STAR_FRAG = /* glsl */ `${STAR_HEAD}
void main() {
  float mu = clamp(dot(normalize(vN), normalize(cameraPosition - vW)), 0.0, 1.0);
  vec3 n = normalize(vObj);
  vec3 P = plasmaPoint(n, plasmaTurn(n.y, uTime + uSeed.x));
  gl_FragColor = vec4(starSurfaceAt(P, max(length(dFdx(P)), length(dFdy(P))), mu) * uGlow, 1.0);
  #include <colorspace_fragment>
}`;

// The corona's half. The shell's far side is what is drawn (so a ship inside
// the corona still sees it), and the pixel's line of sight is followed to the
// star: `near` is how far along it comes nearest the middle, `miss` by how
// much. The depth written is the surface's where it is met, and the middle's
// where it is passed, so a planet in front covers star and corona alike and
// one behind is covered by the star and only lit over by the corona.
export const STAR_CALM = Object.freeze({ 'white dwarf': 0.75, neutron: 1 });
export const STAR_CORONA = Object.freeze({ reach: 2.125, shell: 2.25, fade: 0.25 });
export const STAR_CORONA_VERT = /* glsl */ `
varying vec3 vW;
varying vec3 vMid;
varying float vR;
varying float vFar;
uniform vec2 uFar;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vMid = modelMatrix[3].xyz;
  vR = length(modelMatrix[0].xyz);
  float away = length(cameraPosition - vMid) / max(vR, 1e-6);
  vFar = smoothstep(uFar.x, uFar.y, away);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
export const STAR_CORONA_FRAG = /* glsl */ `
uniform mat4 projectionMatrix;
varying vec3 vMid;
varying float vR;
${STAR_HEAD.replace('varying vec3 vObj;\n', '').replace('varying vec3 vN;\n', '')}
${ASTRA_FLARE}
float depthAt(vec3 p) {
  vec4 c = projectionMatrix * viewMatrix * vec4(p, 1.0);
  return clamp(0.5 * c.z / c.w + 0.5, 0.0, 1.0);
}
void main() {
  vec3 d = normalize(vW - cameraPosition);
  vec3 to = vMid - cameraPosition;
  float near = dot(to, d);
  if (near <= 0.0) discard;
  vec3 by = cameraPosition + d * near - vMid; // (from the middle to the line of sight's nearest point)
  float miss = length(by);
  float soft = max(fwidth(miss), vR * 1e-4);
  float on = 1.0 - smoothstep(vR - soft, vR + soft, miss);
  vec3 col = vec3(0.0);
  vec3 at = cameraPosition + d * near;
  // where the line of sight meets the ball (its edge, for one that passes by), and how much of the
  // ball a pixel covers there: worked out for every pixel, since a slope taken inside a branch is no slope
  float m = min(miss, vR);
  vec3 hit = at - d * sqrt(max(vR * vR - m * m, 0.0));
  vec3 n = normalize(hit - vMid);
  vec3 P = plasmaPoint(n, plasmaTurn(n.y, uTime + uSeed.x));
  float foot = max(length(dFdx(P)), length(dFdy(P)));
  if (on > 0.0) {
    col = starSurfaceAt(P, foot, clamp(dot(n, -d), 0.0, 1.0)) * on;
    if (on > 0.5) at = hit;
  }
  // the light round it, by its height over the limb in the star's radii
  float h = max(miss / vR - 1.0, 0.0);
  float edge = 1.0 - smoothstep(${f(STAR_CORONA.fade)}, ${f(STAR_CORONA.reach - 1)}, h);
  vec3 q = by / max(miss, 1e-6);
  vec3 corona = vec3(0.0);
  if (on < 1.0 && edge > 0.0) {
    #ifdef STREAMERS
    corona = astraCorona(q, h, uColor, uTime + uSeed.z);
    #else
    corona = astraFlare(0.0, h, uColor);
    #endif
    // The shell and disc share uGlow. Scale the rim back to the same
    // radiance as the separately drawn coronas on the named stars.
    corona *= edge * (1.0 - on) * mix(1.0, 0.5, vFar) * (1.0 + 1.2 * uCalm) / 3.0;
  }
  gl_FragColor = vec4((col + corona) * uGlow, on);
  gl_FragDepth = depthAt(at);
  #include <colorspace_fragment>
}`;

// A shell every corona'd star shares: a ball out past the corona's reach (its flat faces dip
// inside their corners' radius, so the corners sit a little further out than the light goes).
let shell = null;
export function starShell() {
  if (!shell) {
    shell = new THREE.SphereGeometry(STAR_CORONA.shell, 24, 12);
    shell.computeBoundingSphere();
  }
  return shell;
}

export function createStarMaterial({ colour = '#ffffff', seed = [0, 0, 0], glow = 3, corona = false, streamers = true, calm = 0 } = {}) {
  return new THREE.ShaderMaterial({
    ...(corona && streamers ? { defines: { STREAMERS: 1 } } : {}),
    vertexShader: corona ? STAR_CORONA_VERT : STAR_VERT,
    fragmentShader: corona ? STAR_CORONA_FRAG : STAR_FRAG,
    uniforms: {
      uTerrainNoise: { value: starNoise() },
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colour) },
      uGlow: { value: glow },
      uCalm: { value: calm },
      uSeed: { value: new THREE.Vector3(seed[0], seed[1], seed[2]) },
      uFar: { value: new THREE.Vector2(STAR_SURFACE.far[0], STAR_SURFACE.far[1]) },
    },
    toneMapped: false,
    fog: false,
    // (the corona is added over what is behind it and the surface covers it: colour as it is, alpha
    // the surface's cover. From inside the shell, so a ship in the corona still sees the star)
    ...(corona ? { transparent: true, side: THREE.BackSide, depthWrite: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor } : {}),
  });
}

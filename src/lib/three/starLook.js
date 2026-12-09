// A sky's stars, drawn: the GLSL every world's star points share, so a star
// that is a place looks the same over the universe map and over the Star
// Wars galaxy. The numbers are lib/space/starSky.js's (how bright and how
// big for the light that arrives, how it shimmers); a world's own vertex
// shader works out which way its star lies and how much of its light
// arrives, and hands both to starOut.
//
// A star is a small round light with a soft edge, never a lit square: it is
// drawn at least three pixels across with its light's middle where the star
// truly is, so it moves a part of a pixel at a time as the ship turns (a
// one-pixel point hops from pixel to pixel and the sky crawls), and one too
// small for the pixels is dimmed rather than widened, so a softer frame
// keeps its stars as points. Its core is never narrower than about two
// thirds of a pixel, so it is a soft round point and not one hard pixel.
// Its colour is starSky.js's starHue: a faint star near white and a bright
// one in its own colour, as the eye sees them (the whole told-apart tint
// made a sky of saturated orange pinpoints). The biggest have a halo and a
// cross of spikes, as a lens gives a bright star. Its light wavers a little in its own time
// (uLive 0 holds it still: reduced motion), and the one the nose is on
// (uFocus, its place in the buffer) is brighter and beats (held bright,
// not beating, at uLive 0). Boosting, it takes the Starlight shift
// (./starShift.js): it's drawn where its light is now seen, bunched ahead,
// bluer there and redder round the rim (none until a world shares the
// shift's uniforms with it and sets them).
//
// starDefines(radius) → the defines STAR_OUT and STAR_FRAG need (radius: how far out the points sit)
// STAR_UNIFORMS → GLSL: uDpr, uTime, uLive, uFocus
// STAR_OUT → GLSL for a vertex shader: void starOut(vec3 dir, float stops, vec3 tint, float seed, float fade),
//   which sets the varyings, gl_PointSize and gl_Position (`dir` a unit way in the points' own frame)
// STAR_FRAG → the fragment shader
// starUniforms() → { uDpr, uTime, uLive, uFocus, uStarBeta, uStarFwd }, fresh (the shift's at rest)

import * as THREE from 'three';
import { SHIMMER, SKY_STAR } from '../space/starSky';
import { STAR_SHIFT_GLSL } from './starShift';

const glsl = (n) => (Number.isInteger(n) ? `${n}.0` : `${n}`);

export const starDefines = (radius) => ({
  STAR_R: glsl(radius),
  STAR_B0: glsl(SKY_STAR.bright[0]),
  STAR_B1: glsl(SKY_STAR.bright[1]),
  STAR_B2: glsl(SKY_STAR.bright[2]),
  STAR_S0: glsl(SKY_STAR.size[0]),
  STAR_S1: glsl(SKY_STAR.size[1]),
  STAR_S2: glsl(SKY_STAR.size[2]),
  STAR_BIG0: glsl(SKY_STAR.big[0]),
  STAR_BIG1: glsl(SKY_STAR.big[1]),
  STAR_SAT0: glsl(SKY_STAR.sat[0]),
  STAR_SAT1: glsl(SKY_STAR.sat[1]),
  STAR_AMP: glsl(SHIMMER.amp),
  STAR_W0: glsl(SHIMMER.rate[0]),
  STAR_W1: glsl(SHIMMER.rate[1]),
  STAR_HUE: glsl(SHIMMER.hue),
});

export const STAR_UNIFORMS = /* glsl */ `
uniform float uDpr;
uniform float uTime;
uniform float uLive;
uniform float uFocus;`;

export const STAR_OUT = /* glsl */ `
${STAR_SHIFT_GLSL}
varying vec3 vColor;
varying float vBig;
varying float vPx;
varying float vWant;
void starOut(vec3 dir, float stops, vec3 tint, float seed, float fade) {
  float bright = clamp(STAR_B0 + STAR_B1 * stops, 0.0, STAR_B2) * fade;
  float size = clamp(STAR_S0 + STAR_S1 * max(stops, 0.0), STAR_S0, STAR_S2);
  // its colour: toward white by how faint it is (lib/space/starSky.js's starHue)
  vec3 hue = mix(vec3((tint.r + tint.g + tint.b) / 3.0), tint, mix(STAR_SAT0, STAR_SAT1, smoothstep(0.0, STAR_B2, bright)));
  // the one the nose is on: brighter, bigger, and beating
  float focus = 1.0 - step(0.5, abs(float(gl_VertexID) - uFocus));
  float beat = focus * (0.75 + 0.25 * sin(uTime * 6.0) * uLive);
  bright = max(bright, 0.6 * focus) * (1.0 + 0.9 * beat);
  size = mix(size, max(size, STAR_BIG1), focus);
  float big = smoothstep(STAR_BIG0, STAR_BIG1, size);
  // its waver (lib/space/starSky.js's shimmerAt): two slow sines of its own
  float a = fract(seed * 7.31 + 0.17);
  float b = fract(seed * 13.7 + 0.61);
  float w1 = mix(STAR_W0, STAR_W1, a);
  float lean = (0.6 * sin(uTime * w1 + seed * 40.0) + 0.4 * sin(uTime * w1 * (1.618 + 0.4 * b) + b * 40.0)) * uLive;
  vec3 c = hue * (1.0 + STAR_HUE * lean * vec3(1.0, 0.0, -1.0));
  vColor = max(c, 0.0) * bright * (1.0 + 1.6 * big) * (1.0 + STAR_AMP * lean);
  vBig = big;
  vWant = size * uDpr;
  vPx = max(vWant, 3.0) * (1.0 + 2.2 * big);
  gl_PointSize = vPx;
  // (the boost's Starlight shift: where its light is now seen, and its colour there)
  vec4 mv = modelViewMatrix * vec4(dir * STAR_R, 1.0);
  mv.xyz = starlit(mv.xyz);
  vColor *= starTint(mv.xyz);
  vec4 p = projectionMatrix * mv;
  // (one with no light is not drawn at all)
  gl_Position = bright > 0.0 ? vec4(p.xy, p.w * 0.99999, p.w) : vec4(2.0, 2.0, 2.0, 1.0);
}`;

export const STAR_FRAG = /* glsl */ `
varying vec3 vColor;
varying float vBig;
varying float vPx;
varying float vWant;
void main() {
  vec2 q = (gl_PointCoord - 0.5) * vPx; // pixels from where the star is
  float r = length(q);
  // its light: as wide as the star, never narrower than the pixels can carry,
  // and dimmed by what the widening spread
  float natural = 0.2 * vWant;
  float sigma = max(natural, 0.65);
  float unit = vPx / (1.0 + 2.2 * vBig); // (the core's width: the sprite is wider for a halo)
  float core = exp(-r * r / (2.0 * sigma * sigma)) * min(1.0, natural / 0.65 + 0.4) * (1.0 - smoothstep(0.38, 0.5, r / unit));
  float d = r / unit;
  float halo = exp(-d * 3.2) * 0.22 * vBig;
  float spikes = (exp(-abs(q.x / unit) * 26.0) + exp(-abs(q.y / unit) * 26.0)) * exp(-d * 2.4) * 0.5 * vBig;
  gl_FragColor = vec4(vColor * (core + (halo + spikes) * smoothstep(1.6, 1.1, d)), 1.0);
  #include <colorspace_fragment>
}`;

export const starUniforms = () => ({ uDpr: { value: 1 }, uTime: { value: 0 }, uLive: { value: 1 }, uFocus: { value: -1 }, uStarBeta: { value: 0 }, uStarFwd: { value: new THREE.Vector3(0, 0, -1) } });

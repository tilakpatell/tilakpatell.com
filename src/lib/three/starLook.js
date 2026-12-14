// A sky's stars, drawn: the GLSL every world's star points share, so a star
// that is a place looks the same over the universe map and over the Star
// Wars galaxy. The numbers are lib/space/starSky.js's (how bright and how
// big for the light that arrives); a world's own vertex
// shader works out which way its star lies and how much of its light
// arrives, and hands both to starOut.
//
// A star is a point of light in a vacuum, as Astra draws one (its render.js):
// two Gaussians, exp(-25 r²) + 0.13 exp(-5.5 r²) across its sprite, steady,
// with no halo, no spikes and no waver, since there is no air or lens out
// here to make them. A sprite is STAR_SPRITE times the star's size, so the
// smallest is Astra's smallest (3.1 pixels) and its core a third of a pixel.
// A core narrower than the pixels can carry is drawn STAR_WIDTH wide and
// dimmed by the share of that width it truly covers (starProfile), so its
// summed light is the same wherever in a pixel it lies: it neither hops
// from pixel to pixel as the ship turns nor is fattened to be seen. Its
// colour is starSky.js's starHue: a faint star near white and a bright one
// in its own colour. The one the nose is on (uFocus, its place in the
// buffer) is brighter and beats, an aim cue and not a twinkle (held bright,
// not beating, at uLive 0: reduced motion).
//
// STAR_WIDTH → the narrowest core drawn, its e-folding radius in pixels
// STAR_SPRITE → how many times a star's size its sprite is across
// STAR_PROFILE → GLSL: float starProfile(vec2 p, float across), the light at `p` pixels from a star whose
//   sprite is `across` pixels wide (the catalogue's stars draw by it too: universe/sky/catalogDraw.js)
// starQuad(across) → GLSL: the point size that holds that profile whole
// starDefines(radius) → the defines STAR_OUT and STAR_FRAG need (radius: how far out the points sit)
// STAR_UNIFORMS → GLSL: uDpr, uTime, uLive, uFocus
// STAR_OUT → GLSL for a vertex shader: void starOut(vec3 dir, float stops, vec3 tint, float seed, float fade),
//   which sets the varyings, gl_PointSize and gl_Position (`dir` a unit way in the points' own frame)
// STAR_FRAG → the fragment shader
// starUniforms() → { uDpr, uTime, uLive, uFocus }, fresh

import { SKY_STAR } from '../space/starSky';

export const STAR_WIDTH = 0.75;
export const STAR_SPRITE = 3.9;
// (the quad that holds the widest a narrow core is drawn: its light under a thousandth at the edge)
const STAR_QUAD = Math.ceil(5.3 * STAR_WIDTH);

export const STAR_PROFILE = /* glsl */ `
float starProfile(vec2 p, float across) {
  // Astra's two widths, as e-folding radii squared in pixels
  vec2 natural = across * across / vec2(100.0, 22.0);
  vec2 width = max(vec2(${(STAR_WIDTH * STAR_WIDTH).toFixed(4)}), natural);
  vec2 lobes = natural / width * exp(-dot(p, p) / width);
  return lobes.x + 0.13 * lobes.y;
}`;
export const starQuad = (across) => `max(${across}, ${STAR_QUAD.toFixed(1)})`;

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
  STAR_SPRITE: glsl(STAR_SPRITE),
});

export const STAR_UNIFORMS = /* glsl */ `
uniform float uDpr;
uniform float uTime;
uniform float uLive;
uniform float uFocus;`;

export const STAR_OUT = /* glsl */ `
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
  // (steady: seed is each star's own, kept for a world that tells its stars apart)
  vColor = max(hue, 0.0) * bright * (1.0 + 1.6 * big);
  vBig = big;
  vWant = size * uDpr * STAR_SPRITE;
  vPx = ${starQuad('vWant')};
  gl_PointSize = vPx;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(dir * STAR_R, 1.0);
  // (one with no light is not drawn at all)
  gl_Position = bright > 0.0 ? vec4(p.xy, p.w * 0.99999, p.w) : vec4(2.0, 2.0, 2.0, 1.0);
}`;

export const STAR_FRAG = /* glsl */ `
varying vec3 vColor;
varying float vBig;
varying float vPx;
varying float vWant;
${STAR_PROFILE}
void main() {
  vec2 p = (gl_PointCoord - 0.5) * vPx; // pixels from where the star is
  gl_FragColor = vec4(vColor * starProfile(p, vWant), 1.0);
  #include <colorspace_fragment>
}`;

export const starUniforms = () => ({ uDpr: { value: 1 }, uTime: { value: 0 }, uLive: { value: 1 }, uFocus: { value: -1 } });

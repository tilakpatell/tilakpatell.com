// The live stars, drawn: ./stars.js's catalogue as one set of points, each
// star's way and light worked out in the vertex shader from where the ship
// is in the lattice (starFrame), so the stars are the place's own with
// nothing made again as it flies: no buffer is written after the first, and
// a cruise slides the near stars past the far ones.
//
// A star is a small round light with a soft edge, never a lit square: it
// is drawn at least three pixels across with its light's middle where the
// star truly is, so it moves a part of a pixel at a time as the ship turns
// (a one-pixel point hops from pixel to pixel and the sky crawls), and one
// too small for the pixels is dimmed rather than widened, so a softer frame
// keeps its stars as points. The biggest have the halo and the spikes the
// sky's stars always had.
//
// starCount({ small, level }) → how many (the galaxy's sky's own numbers a tier)
// createStarField({ small, level }) → { points, count, setRatio(r), setVantage({ core, near, side, inside }),
//   setPlace([x, y, z]), dispose() }

import * as THREE from 'three';
import { skyMaterial } from './shaders';
import { STAR_LOOK, starCatalogue, starFrame } from './stars';

const SKY_R = 5200 * 0.98; // (just inside the band's sphere: galaxy/sky.js's stars' own)
const COUNT = { ultra: 12000, high: 12000, mid: 7000, low: 3000 };
export const starCount = ({ small = false, level = null } = {}) => (small ? COUNT.low : (COUNT[level] ?? COUNT.mid));

const glsl = (n) => (Number.isInteger(n) ? `${n}.0` : `${n}`);

export const STAR_VERT = /* glsl */ `
attribute vec4 aLook; // its colour, and its luminosity
attribute vec2 aKind; // 1 in the disc, and a number of its own
uniform vec3 uCam;    // the ship's place in its cell, 0 … 1
uniform vec3 uCell;   // and which cell
uniform vec3 uCore;
uniform float uNear;
uniform float uSide;
uniform float uInside;
uniform float uDpr;
varying vec3 vColor;
varying float vBig;
varying float vPx;
varying float vWant;
void main() {
  // the nearest copy of the star: the lattice goes on for ever
  vec3 w = position - uCam + 0.5;
  vec3 cell = floor(w) + uCell;
  vec3 rel = fract(w) - 0.5;
  // (a disc star's height is its own: the disc is level with the ship, as the band is)
  if (aKind.x > 0.5) {
    rel.y = position.y - 0.5;
    cell.y = 0.0;
  }
  float d = max(length(rel), 1e-5);
  vec3 dir = rel / d;
  float toward = clamp(mix(dot(dir, uCore) * 0.5 + 0.5, 1.0, uInside), 0.0, 1.0);
  float gain = (1.0 + STAR_HEART * uNear * toward * toward * toward) * mix(1.0, STAR_EMPTY + (1.0 - STAR_EMPTY) * pow(toward, 1.6), uSide);
  // (each cell's stars of their own brightness: the next cell's sky is not this one's again)
  float roll = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719)) + aKind.y * 43.17) * 43758.5453);
  float s = log2(max(aLook.w * exp2((roll - 0.5) * 1.6) * gain * STAR_LIGHT / (d * d), 1e-4));
  float fade = (1.0 - smoothstep(STAR_FAR0, STAR_FAR1, d)) * smoothstep(STAR_NEAR0, STAR_NEAR1, d);
  float bright = clamp(STAR_B0 + STAR_B1 * s, 0.0, STAR_B2) * fade;
  float size = clamp(STAR_S0 + STAR_S1 * max(s, 0.0), STAR_S0, STAR_S2);
  float big = smoothstep(STAR_BIG0, STAR_BIG1, size);
  vec3 tint = mix(aLook.rgb, aLook.rgb * vec3(1.0, 0.84, 0.62), STAR_WARM * uNear * toward * toward);
  // (their tints told apart: the blue ones bluer, the gold ones more gold)
  float l = dot(tint, vec3(0.3333));
  vColor = max(mix(vec3(l), tint, 1.7), 0.0) * bright * (1.0 + 1.6 * big);
  vBig = big;
  vWant = size * uDpr;
  vPx = max(vWant, 3.0) * (1.0 + 2.2 * big);
  gl_PointSize = vPx;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(dir * ${glsl(SKY_R)}, 1.0);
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
  float sigma = max(natural, 0.55);
  float unit = vPx / (1.0 + 2.2 * vBig); // (the core's width: the sprite is wider for a halo)
  float core = exp(-r * r / (2.0 * sigma * sigma)) * min(1.0, natural / 0.55 + 0.3) * (1.0 - smoothstep(0.35, 0.5, r / unit));
  float d = r / unit;
  float halo = exp(-d * 3.2) * 0.22 * vBig;
  float spikes = (exp(-abs(q.x / unit) * 26.0) + exp(-abs(q.y / unit) * 26.0)) * exp(-d * 2.4) * 0.5 * vBig;
  gl_FragColor = vec4(vColor * (core + (halo + spikes) * smoothstep(1.6, 1.1, d)), 1.0);
  #include <colorspace_fragment>
}`;

export function createStarField({ small = false, level = null } = {}) {
  const count = starCount({ small, level });
  const cat = starCatalogue(count);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(cat.at, 3));
  geometry.setAttribute('aLook', new THREE.BufferAttribute(cat.look, 4));
  geometry.setAttribute('aKind', new THREE.BufferAttribute(cat.kind, 2));
  const L = STAR_LOOK;
  const material = skyMaterial({
    name: 'sky.stars',
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    defines: {
      STAR_FAR0: glsl(L.far[0]),
      STAR_FAR1: glsl(L.far[1]),
      STAR_NEAR0: glsl(L.near[0]),
      STAR_NEAR1: glsl(L.near[1]),
      STAR_LIGHT: glsl(L.light),
      STAR_B0: glsl(L.bright[0]),
      STAR_B1: glsl(L.bright[1]),
      STAR_B2: glsl(L.bright[2]),
      STAR_S0: glsl(L.size[0]),
      STAR_S1: glsl(L.size[1]),
      STAR_S2: glsl(L.size[2]),
      STAR_BIG0: glsl(L.big[0]),
      STAR_BIG1: glsl(L.big[1]),
      STAR_HEART: glsl(L.heart),
      STAR_WARM: glsl(L.warm),
      STAR_EMPTY: glsl(L.empty),
    },
    uniforms: {
      uCam: { value: new THREE.Vector3() },
      uCell: { value: new THREE.Vector3() },
      uCore: { value: new THREE.Vector3(1, 0, 0) },
      uNear: { value: 0 },
      uSide: { value: 0 },
      uInside: { value: 0 },
      uDpr: { value: 1 },
    },
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthTest: true,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = -19;
  const u = material.uniforms;
  let gone = false;
  return {
    points,
    count,
    setRatio(r) {
      u.uDpr.value = r;
    },
    setVantage({ core, near, side, inside }) {
      if (gone) return;
      u.uCore.value.set(core[0], core[1], core[2]);
      u.uNear.value = near;
      u.uSide.value = side;
      u.uInside.value = inside;
    },
    setPlace(point) {
      if (gone) return;
      const f = starFrame(point);
      u.uCam.value.set(f.cam[0], f.cam[1], f.cam[2]);
      u.uCell.value.set(f.cell[0], f.cell[1], f.cell[2]);
    },
    dispose() {
      if (gone) return;
      gone = true;
      geometry.dispose();
      material.dispose();
    },
  };
}

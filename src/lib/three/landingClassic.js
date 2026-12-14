// A ship you flew in on, landed into a world live (./landing.js, which draws it), on the classic
// renderer: its puffs and its furrow in three’s own GLSL (Dot Matrix). The same smoke, earth and cloud,
// the same furrow, as ./landingNodes.js’s TSL for a world on the node renderer (Hogwarts, the Shire),
// kept apart from it so a node world reaches no ShaderMaterial (runtime/shading.test.js).
//
//   drawLanding({ scene, renderer, landing, outcome, ground, url, tier }) → ./landing.js’s drawLandingWith in CLASSIC
//   CLASSIC: { puffs(tile), furrow(tile) }, the look; its puffs’ `edge` uniform (0, over 0 solid where
//     thicker than that) is the world’s to set
//   classicWith({ smoke, dust, cloud, furrow }) → the same look, its puffs in the colours given ('#rrggbb' each,
//     the top of a puff; its foot a shade of it, as CLASSIC's are), as uniforms (`smokeTop`, `dustTop`,
//     `cloudTop`), for a world whose arrival comes in its own colours,
//     each puff thinned to nothing as it comes within `near` ([from, to] m) of the eye (`near`);
//     CLASSIC's own puffs keep their colours baked in; its furrow in `furrow` ('#rrggbb', the
//     noise's top, its foot a share of it), CLASSIC's brown when none is given
//   FALCON_URL: the ship’s model

import * as THREE from 'three';
import { drawLandingWith } from './landing';

export { FALCON_URL } from './landing';

const PUFF_VERT = /* glsl */ `
attribute vec4 aAt;
attribute vec4 aLook;
varying vec2 vUv;
varying vec4 vLook;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vLook = aLook;
  float c = cos(aLook.y);
  float s = sin(aLook.y);
  vec2 turned = vec2(position.x * c - position.y * s, position.x * s + position.y * c);
  vec4 mvPosition = modelViewMatrix * vec4(aAt.xyz, 1.0);
  mvPosition.xy += turned * aAt.w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const PUFF_FRAG = /* glsl */ `
uniform sampler2D tile;
uniform float edge;
varying vec2 vUv;
varying vec4 vLook;
#include <fog_pars_fragment>
void main() {
  vec2 q = (vUv - 0.5) * 2.0;
  float cloud = texture2D(tile, q * 0.4 + vec2(vLook.w * 7.31, vLook.w * 3.17)).r;
  float body = 1.0 - smoothstep(0.2, 1.0, length(q) + cloud * 0.5);
  float top = q.y * 0.5 + 0.5;
  vec3 smoke = mix(vec3(0.08, 0.08, 0.085), vec3(0.34, 0.34, 0.36), top);
  vec3 dust = mix(vec3(0.3, 0.24, 0.17), vec3(0.62, 0.53, 0.4), top);
  vec3 white = mix(vec3(0.7, 0.73, 0.78), vec3(1.0), top);
  vec3 colour = mix(mix(smoke, dust, min(vLook.z, 1.0)), white, max(vLook.z - 1.0, 0.0)) * (cloud * 0.4 + 0.8);
  float a = body * vLook.x;
  if (edge > 0.0) {
    if (a < edge) discard;
    a = 1.0;
  }
  gl_FragColor = vec4(colour, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// (the same puffs, their colours the world's: each a uniform, its foot a share of its top, as near
// CLASSIC's own as one colour can say)
const FOOT = { smoke: 0.55, dust: 0.5, cloud: 0.75 }; // (smoke's foot not far under its top: a grey column, not a black blot)
// (and thinned near the eye, `near` metres to none: a chase camera sits behind a wreck, in its smoke)
const PUFF_VERT_TINTED = PUFF_VERT.replace('varying vec4 vLook;', 'varying vec4 vLook;\nvarying float vEye;').replace('gl_Position = projectionMatrix * mvPosition;', 'gl_Position = projectionMatrix * mvPosition;\n  vEye = -mvPosition.z;');
const PUFF_FRAG_TINTED = PUFF_FRAG.replace('uniform float edge;', 'uniform float edge;\nuniform vec3 smokeTop;\nuniform vec3 dustTop;\nuniform vec3 cloudTop;\nuniform vec2 near;\nvarying float vEye;')
  .replace('float a = body * vLook.x;', 'float a = body * vLook.x * smoothstep(near.x, near.y, vEye);')
  .replace('vec3 smoke = mix(vec3(0.08, 0.08, 0.085), vec3(0.34, 0.34, 0.36), top);', `vec3 smoke = mix(smokeTop * ${FOOT.smoke.toFixed(2)}, smokeTop, top);`)
  .replace('vec3 dust = mix(vec3(0.3, 0.24, 0.17), vec3(0.62, 0.53, 0.4), top);', `vec3 dust = mix(dustTop * ${FOOT.dust.toFixed(2)}, dustTop, top);`)
  .replace('vec3 white = mix(vec3(0.7, 0.73, 0.78), vec3(1.0), top);', `vec3 white = mix(cloudTop * ${FOOT.cloud.toFixed(2)}, cloudTop, top);`);

// the noise tile read where a shader would read it (repeating, between its texels)
function noiseAt(data, n, u, v) {
  const x = (((u % 1) + 1) % 1) * n - 0.5;
  const y = (((v % 1) + 1) % 1) * n - 0.5;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const at = (i, j) => data[(((j % n) + n) % n) * n + (((i % n) + n) % n)] / 255;
  return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
}

const smoothstep = (a, b, x) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

// the furrow's map: its earth's shade at each texel (`shade(k)` → [r, g, b] 0..1, k the noise's
// grain there), its alpha its ragged edge
function furrowMap(tile, shade) {
  const { data, width: n } = tile.image;
  const LONG = 128;
  const ACROSS = 32;
  const px = new Uint8Array(LONG * ACROSS * 4);
  for (let j = 0; j < ACROSS; j++) {
    const v = (j + 0.5) / ACROSS;
    for (let i = 0; i < LONG; i++) {
      const u = (i + 0.5) / LONG;
      const grain = noiseAt(data, n, u, v * 0.9);
      const fine = noiseAt(data, n, u * 4 + 0.37, v * 2.3 + 0.61);
      const k = grain * 0.6 + fine * 0.4;
      const edge = 1 - smoothstep(0.5, 1, Math.abs(v * 2 - 1) + (grain - 0.5) * 0.6 + (fine - 0.5) * 0.3);
      px.set([...shade(k), edge].map((c) => Math.round(c * 255)), (j * LONG + i) * 4);
    }
  }
  const map = new THREE.DataTexture(px, LONG, ACROSS, THREE.RGBAFormat, THREE.UnsignedByteType);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.repeat.set(1 / 7, 1);
  return map;
}

const furrowLit = (map) => {
  map.needsUpdate = true;
  return new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
};

// (a tinted furrow's earth: its colour at the noise's top, a share of it at its foot, as CLASSIC's is)
const FURROW_FOOT = 0.6;
const HEX = /^#[0-9a-f]{6}$/i;

export const CLASSIC = {
  // (`edge` over 0: a puff solid where it’s thicker than that and gone where it isn’t, a sprite that
  // thins by shrinking, for a world that draws in flat shades; the world’s to set)
  puffs(tile) {
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { edge: { value: 0 } }]);
    uniforms.tile = { value: tile }; // (after the merge, which would copy the texture)
    return new THREE.ShaderMaterial({ uniforms, vertexShader: PUFF_VERT, fragmentShader: PUFF_FRAG, transparent: true, depthWrite: false, fog: true });
  },
  // the furrow’s earth baked once into a map, seven of its scales long and across it (the same two
  // reads of the noise as the node look’s, the finer one four times along the coarse one), lit as the
  // world’s ground is
  furrow(tile) {
    return furrowLit(furrowMap(tile, (k) => [0.07 + 0.13 * k, 0.045 + 0.095 * k, 0.028 + 0.057 * k]));
  },
};

export function classicWith({ smoke = '#575759', dust = '#9e8766', cloud = '#ffffff', furrow = null, near = [4, 26] } = {}) {
  const top = (hex) => new THREE.Color(hex); // (sRGB in, the working colour out, as the shader mixes)
  return {
    ...CLASSIC,
    puffs(tile) {
      const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { edge: { value: 0 } }]);
      uniforms.tile = { value: tile };
      uniforms.smokeTop = { value: top(smoke) };
      uniforms.dustTop = { value: top(dust) };
      uniforms.cloudTop = { value: top(cloud) };
      uniforms.near = { value: new THREE.Vector2(near[0], near[1]) };
      return new THREE.ShaderMaterial({ uniforms, vertexShader: PUFF_VERT_TINTED, fragmentShader: PUFF_FRAG_TINTED, transparent: true, depthWrite: false, fog: true });
    },
    // (its furrow in the colour given, its bytes sRGB as the hex is; none given, CLASSIC's brown)
    furrow: HEX.test(furrow ?? '')
      ? (tile) => {
          const c = [1, 3, 5].map((i) => parseInt(furrow.slice(i, i + 2), 16) / 255);
          const map = furrowMap(tile, (k) => c.map((v) => v * (FURROW_FOOT + (1 - FURROW_FOOT) * k)));
          map.colorSpace = THREE.SRGBColorSpace;
          return furrowLit(map);
        }
      : CLASSIC.furrow,
  };
}

export const drawLanding = (o) => drawLandingWith(CLASSIC, o);

// Walt and Jesse's RV, from the driver's seat: the 1986 Fleetwood Bounder of
// Breaking Bad, a Class A motorhome. Classic WebGL/GLSL backend over the
// shared RV builders (./rvCore.js, ./rvNodesKit.js, ./rvNodesCab.js,
// ./rvNodesCoach.js, ./rvNodesOutside.js, ./rvNodesWings.js).
//
// The cab's floor is y = 0, a metre above the road; you sit on the left,
// looking down −z. Units are metres.

import * as THREE from 'three';
import { dress } from '../../rickmorty/wardrobe/wear';
import { glowTexture } from '../kitCore';
import { glassMat, glowSprite } from '../kit';
import { sky as starField } from '../space';
import { DESERT_SUN } from './rvCabDetail';
import { SKY } from './rvCabHero';
import { DUSK_SINK, GROUND_TILE } from './rvNodesKit';
import { buildRv, prefetchRv } from './rvCore';

// ── the sky ──

// The sky: the photographed evening sky (range-compressed in the file, as
// the games store it), sinking as the sun goes down; the dusk after it, the
// night, the sun itself, far ranges along the horizon, and the haze the
// land fades into. `uLift` is the RV rising: the far ranges go, and the
// land's haze (LAND_FRAG, below the horizon) is all that's left of the ground.
const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const SKY_FRAG = /* glsl */ `
uniform sampler2D uPhoto;
uniform sampler2D uPhotoDusk;
uniform float uHasPhoto;
uniform float uHasDusk;
uniform float uShift;
uniform float uSink;
uniform float uDusk;
uniform float uNight;
uniform float uSunK;
uniform float uLift;
uniform vec3 uTint;
uniform vec3 uSun;
uniform vec3 uSunCol;
uniform vec3 uHaze;
varying vec3 vDir;
// a rendered sky, a whole panorama (the horizon across its middle), the sun
// sunk by \`sink\` degrees
vec3 photo(sampler2D map, vec3 d, float sink) {
  float el = degrees(asin(clamp(d.y, -1.0, 1.0))) + sink;
  float u = atan(d.z, d.x) / 6.2831853 + 0.5 + uShift;
  float v = 1.0 - (90.0 - clamp(el, -11.0, 90.0)) / ${SKY.span.toFixed(2)};
  vec3 l = pow(texture2D(map, vec2(u, clamp(v, 0.002, 0.998))).rgb, vec3(2.2));
  return l / max(vec3(1.0) - l, vec3(0.004));
}
float ridge(float a) {
  return 0.004 + 0.011 * (0.5 + 0.3 * sin(a * 3.0 + 1.3) + 0.16 * sin(a * 7.0 + 2.1) + 0.08 * abs(sin(a * 19.0 + 0.4)) + 0.04 * abs(sin(a * 43.0 + 2.7)));
}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec2 dir = normalize(d.xz + vec2(1e-5));
  float toward = max(dot(dir, normalize(uSun.xz)), 0.0);
  vec3 day = uHasPhoto > 0.5 ? photo(uPhoto, d, uSink) * uTint : mix(vec3(0.95, 0.66, 0.42), vec3(0.24, 0.38, 0.66), smoothstep(0.0, 0.5, h));
  // dusk: the afterglow low where the sun went, violet over it, blue up high
  // (rendered, the sun just down, sinking on with the evening; else painted)
  vec3 glow = mix(vec3(0.42, 0.16, 0.12), vec3(1.15, 0.42, 0.13), pow(toward, 3.0));
  vec3 dusk = mix(glow, vec3(0.16, 0.11, 0.27), smoothstep(0.0, 0.2, h));
  dusk = mix(dusk, vec3(0.03, 0.045, 0.12), smoothstep(0.12, 0.65, h));
  if (uHasDusk > 0.5) dusk = photo(uPhotoDusk, d, uSink - ${DUSK_SINK.toFixed(2)}) * mix(vec3(1.0), uTint, 0.3) * 0.55;
  vec3 night = mix(vec3(0.028, 0.04, 0.09) + vec3(0.05, 0.022, 0.018) * pow(toward, 4.0), vec3(0.003, 0.005, 0.016), smoothstep(0.0, 0.4, h));
  vec3 c = mix(day, mix(day * 0.22, dusk, 0.85), uDusk);
  c = mix(c, night, uNight);
  float sd = max(dot(d, normalize(uSun)), 0.0);
  c += uSunCol * uSunK * (smoothstep(0.99993, 0.99997, sd) * 26.0 + pow(sd, 900.0) * 3.0 + pow(sd, 60.0) * 0.35 + pow(sd, 8.0) * 0.1);
  // far ranges along the horizon, then the haze
  float a = atan(d.x, -d.z);
  float rh = ridge(a);
  float keep = 1.0 - uLift;
  c = mix(c, uHaze * 0.8, (1.0 - smoothstep(rh - 0.0015, rh + 0.0015, h)) * keep);
  c = mix(c, uHaze, (1.0 - smoothstep(-0.004, 0.07, h)) * 0.55 * keep);
  // from up high: the air along the horizon, faintly lit, over the dark land
  c += vec3(0.012, 0.02, 0.05) * uLift * exp(-max(h, 0.0) * 26.0);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// Everything below the horizon, in the land's own haze: the colour the ground
// fades to with distance. Drawn over the sky and its stars and under the
// land, so wherever the ground ends (its edge, the far end of the view) there
// is no seam, and no star shows through from under the world. As the RV
// rises (`uLift`) the haze stands a little higher: the air along the horizon.
const LAND_FRAG = /* glsl */ `
uniform vec3 uHaze;
uniform float uLift;
varying vec3 vDir;
void main() {
  float h = normalize(vDir).y;
  float a = 1.0 - smoothstep(-0.004 - 0.012 * uLift, 0.002 + 0.06 * uLift, h);
  gl_FragColor = vec4(uHaze, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// Distance haze over the land's materials, in linear light before the tone
// mapping, the colour shared (it follows the time of day). `rush`: the
// surface is one that scrolls under you (the ground, the road).
function hazy(mat, haze, key, extra, { rush = false } = {}) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uHaze = haze.color;
    s.uniforms.uHazeK = haze.k;
    s.uniforms.uRush = haze.rush;
    extra?.(s);
    // what rushes by under the wheels is read from a coarser copy of its
    // picture the faster it goes (the blur of speed), so its grain doesn't
    // crawl or strobe from frame to frame in the time-lapse
    if (rush) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#ifdef USE_MAP\n  diffuseColor *= texture2D( map, vMapUv, uRush );\n#endif');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uHaze;\nuniform float uHazeK;\nuniform float uRush;')
      .replace(
        '#include <tonemapping_fragment>',
        `float hz = 1.0 - exp(-length(vViewPosition) * uHazeK);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, hz * hz * (3.0 - 2.0 * hz));
        #include <tonemapping_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => `rv-haze-${key}${rush ? '-rush' : ''}`;
  return mat;
}

function groundMacro(macro) {
  return (s) => {
    s.uniforms.uMacro = { value: macro };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uMacro;').replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      #ifdef USE_MAP
        diffuseColor.rgb *= mix(0.74, 1.14, texture2D(uMacro, vMapUv * ${(GROUND_TILE / 280).toFixed(5)}).r) * mix(0.9, 1.06, texture2D(uMacro, vMapUv * ${(GROUND_TILE / 38).toFixed(5)}).g);
      #endif`,
    );
  };
}

function makeTown(townPts, townCol, small) {
  const townGeo = new THREE.BufferGeometry();
  townGeo.setAttribute('position', new THREE.Float32BufferAttribute(townPts, 3));
  townGeo.setAttribute('color', new THREE.Float32BufferAttribute(townCol, 3));
  return new THREE.Points(townGeo, new THREE.PointsMaterial({ map: glowTexture(), size: small ? 5 : 7, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
}

const BACKEND = {
  std: (o) => new THREE.MeshStandardMaterial(o),
  basic: (o) => new THREE.MeshBasicMaterial(o),
  glassMat,
  glowSprite,
  starField,
  dress,
  makeUniform: (v) => ({ value: v }),
  makeTexUniform: (t) => ({ value: t }),
  skyMaterial: (u) => new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, uniforms: u, side: THREE.BackSide, depthWrite: false }),
  landMaterial: (u) => new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: LAND_FRAG, uniforms: u, side: THREE.BackSide, transparent: true, depthWrite: false }),
  hazy,
  groundMacro,
  makeTown,
  sunColor: DESERT_SUN,
};

export function prefetch() {
  return prefetchRv();
}

export async function build(opts) {
  return buildRv(opts, BACKEND);
}

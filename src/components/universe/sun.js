// Astra's solar photosphere, with the active regions from the site's
// Solar System Scope map, at the light Astra gives it: the disc is as hot
// as its granules and its limb make it, and the map's last pass rolls it
// off. Round it, the light the limb itself throws: three falls hugging the
// edge and the limb's own aureole rolled off with them, even all the way
// round, so space is near black a radius out. Nothing is
// drawn on: no rays, no streamers (a camera that holds the photosphere
// never holds the corona, a millionth as bright; `streamers` is there for
// an eclipse and is nought). The wide glare is the lens's (lib/three/flare).
//
// buildSun(T) → { group, update(t, camera) }

import * as THREE from 'three';
import { ASTRA_CORONA, ASTRA_FUSION, starNoise } from '../../lib/three/astraFusion';
import { PLASMA_FLOW } from '../../lib/three/plasmaFlow';
import { CORONA, SUN } from './layout';
import { AUREOLE, LIMB, fitCorona, solarSurface } from './solarLimb';

// 3D simplex noise (Ashima Arts / Stefan Gustavson, MIT)
export const NOISE_GLSL = `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 10.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;
  vec4 m = max(0.5 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 105.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}`;

const SURFACE_VERT = `
varying vec3 vPos;
varying vec3 vN;
varying vec3 vView;
varying vec2 vUv;
void main() {
  vUv = uv;
  vPos = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

const SURFACE_FRAG = `
uniform sampler2D uMap;
uniform float uHasMap;
uniform float uTime;
uniform float uHeat;
varying vec3 vPos;
varying vec3 vN;
varying vec3 vView;
varying vec2 vUv;
${PLASMA_FLOW}
${ASTRA_FUSION}
void main() {
  vec3 n = normalize(vPos);
  float turn = plasmaTurn(n.y, uTime);
  vec3 p = plasmaPoint(n, turn);
  float foot = max(length(dFdx(p)), length(dFdy(p)));
  float mu = clamp(dot(normalize(vN), normalize(vView)), 0.0, 1.0);
  vec2 st = vUv + vec2(turn / 6.2831853, 0.0);
  float solar = uHasMap > 0.5 ? texture2D(uMap, st).r : 0.585;
  vec3 col = astraFusion(p, mu, foot, uTime, vec3(0.0), vec3(1.0), solar);
  // Upgrade scalar limb to 3-channel RGB Pierce-Slaughter quadratic law (matches sunNodes.js)
  float oldLimb = 0.18 + 0.82 * pow(max(0.001, mu), 0.38);
  float dLimb = 1.0 - mu;
  vec3 rgbLimb = vec3(1.0) - vec3(${LIMB.u.join(', ')}) * dLimb - vec3(${LIMB.v.join(', ')}) * (dLimb * dLimb);
  col *= rgbLimb / max(oldLimb, 0.05);
  gl_FragColor = vec4(col * uHeat, 1.0);
  #include <colorspace_fragment>
}`;

// alt: the height over the limb, in the sun's radii. The two tight falls are
// Astra's (120 and 34 to the radius); its third is drawn in to 9, its far one
// (0.77) is gone and the aureole rolls off at 2.5, since over the whole map
// they stood as a muddy brown disc round the Sun. uStreamers puts Astra's
// moving field back on the near falls alone, where a streamer is short.
const CORONA_FRAG = `
uniform float uTime;
uniform float uReach;
uniform float uStreamers;
uniform vec3 uColor;
varying vec2 vUv;
${ASTRA_CORONA}
void main() {
  vec2 c = (vUv * 2. - 1.) * uReach;
  float r = length(c);
  if (r < .97 || r >= uReach) discard;
  float alt = max(0., r - 1.);
  float field = uStreamers > 0. ? uStreamers * astraGranules(vec3(c / r, 0.) * 11. + .018 * uTime, 0.) : 0.;
  float ag = ${AUREOLE.g};
  float fwd = pow(((1.0 - ag) * (1.0 - ag)) / max(1.0 + ag * ag - 2.0 * ag * cos(alt * ${AUREOLE.turn}), 1e-4), 1.5);
  vec3 col = uColor * (.56 * exp(-alt * 120.) + (1. + .63 * field) * .46 * exp(-alt * (34. - 22. * field))
    + .21 * exp(-alt * 9.) + fwd * ${AUREOLE.light} * exp(-alt * 2.5));
  // (over the disc's last pixels it comes in from nothing: the limb stays the darkest of the disc, and its edge is
  // softened by the light beside it)
  col *= smoothstep(.97, 1., r);
  col *= 1. - smoothstep(uReach * 0.55, uReach, r);
  gl_FragColor = vec4(col, 1.);
}`;

export const CORONA_COLOUR = Object.freeze([1, 0.34, 0.054]); // Astra's mapped solar plasma, in linear light
// Astra's photosphere as Astra lights it: 1. It was 1.5, which with the lens's bloom over it left the disc one flat
// orange, its granules and its limb both past white.
const HEAT = 1;
const REACH = CORONA.reach; // the corona's reach, in the sun's radii (layout.js: the stations' ring is set by it)

export function buildSun(T = {}) {
  const group = new THREE.Group();
  group.position.set(...SUN.at);
  const surfaceMat = new THREE.ShaderMaterial({
    vertexShader: SURFACE_VERT,
    fragmentShader: SURFACE_FRAG,
    uniforms: { uTerrainNoise: { value: starNoise() }, uMap: { value: T.sun ?? null }, uHasMap: { value: T.sun ? 1 : 0 }, uTime: { value: 0 }, uHeat: { value: HEAT } },
  });
  const surface = solarSurface(SUN.r, T.small, surfaceMat);
  const coronaMat = new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: CORONA_FRAG,
    uniforms: { uTerrainNoise: { value: starNoise() }, uTime: { value: 0 }, uReach: { value: REACH }, uStreamers: { value: T.streamers ?? 0 }, uColor: { value: new THREE.Color(...CORONA_COLOUR) } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const corona = new THREE.Mesh(new THREE.PlaneGeometry(SUN.r * REACH * 2, SUN.r * REACH * 2), coronaMat);
  corona.renderOrder = 1;
  group.add(surface, corona);
  return {
    group,
    update(t, camera) {
      surface.rotation.y = t * 0.03;
      surfaceMat.uniforms.uTime.value = t;
      coronaMat.uniforms.uTime.value = t;
      if (camera) fitCorona(corona, camera, SUN.r);
    },
  };
}

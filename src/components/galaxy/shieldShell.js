// The second Death Star's shield bubble on the classic renderer (its node
// twin, line for line, is ./nodes/shieldShell.js; ./shieldBeam.js builds the
// bubble and its beam round either). All but clear face on. Edge on it is a
// thin, crisp rim (a Fresnel term to the 14th power) that shimmers as two slow
// waves cross it. A fine lattice of hexagons shows only near that rim, where
// a ship struck it (a flash and a ring running out from there), and where
// Endor's beam feeds it. The hexagons sit on a cube's faces, so no pole
// pinches them, and are anti-aliased by their own footprint: where a cell
// shrinks below a few pixels its lines fade to their average, not to moiré.
//
// uniforms: uOn (0..1, the shield up), uHit (1 at a strike, dying away),
// uHitAt (where, on the unit sphere; 0,0,0 for all round), uFeed (where the
// beam meets it, on the unit sphere), uT (the shimmer's phase, 0..2π)

import * as THREE from 'three';
import { SHIELD_CELLS } from './shieldBeam';

export const shieldUniforms = () => ({
  uOn: { value: 1 },
  uHit: { value: 0 },
  uT: { value: 0 },
  uHitAt: { value: new THREE.Vector3() },
  uFeed: { value: new THREE.Vector3(0, -1, 0) },
});

const VERT = `varying vec3 vN; varying vec3 vP; varying vec3 vW;
void main() {
  vP = position;
  vN = normalize(mat3(modelMatrix) * position);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = `uniform float uOn; uniform float uHit; uniform float uT; uniform vec3 uHitAt; uniform vec3 uFeed;
varying vec3 vN; varying vec3 vP; varying vec3 vW;
void main() {
  vec3 P = normalize(vP);
  float e = clamp(1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vW))), 0.0, 1.0);
  vec3 a = abs(P);
  vec2 q = (a.x > a.y && a.x > a.z ? P.yz / a.x : a.y > a.z ? P.xz / a.y : P.xy / a.z) * ${SHIELD_CELLS.toFixed(1)};
  vec2 r = vec2(1.0, 1.7320508);
  vec2 g1 = mod(q, r) - r * 0.5;
  vec2 g2 = mod(q - r * 0.5, r) - r * 0.5;
  vec2 gv = abs(dot(g1, g1) < dot(g2, g2) ? g1 : g2);
  float y = 0.5 - max(dot(gv, vec2(0.5, 0.8660254)), gv.x);
  float w = fwidth(y);
  float line = (1.0 - smoothstep(0.0, w + 0.03, y)) * min(1.0, 0.05 / (w + 0.02));
  float sh = 0.7 + 0.3 * sin(dot(P, vec3(5.0, 8.0, 3.0)) * 2.0 - uT * 3.0) * sin(dot(P, vec3(-7.0, 3.0, 9.0)) * 3.0 + uT * 2.0);
  float rim = (pow(e, 14.0) * 0.6 + pow(e, 5.0) * 0.05 + e * e * 0.006) * sh;
  float edge = smoothstep(0.62, 0.97, e);
  float d = length(P - uHitAt);
  float x = (d - (1.0 - uHit) * 0.45) * 16.0;
  float hit = uHit * (exp(-d * d * 30.0) + 0.6 * exp(-x * x));
  float df = length(P - uFeed);
  float feed = exp(-df * df * 260.0);
  float cells = line * (edge * 0.09 * sh + hit * 0.8 + feed * 0.25);
  vec3 c = vec3(0.42, 0.78, 1.0) * (rim + cells + hit * 0.06 + feed * 0.05 + uHit * e * e * 0.05) * uOn;
  gl_FragColor = vec4(c, 1.0);
}`;

export function shieldMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: shieldUniforms(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

// An engine's exhaust: a thin plume of light laid behind it as it flies,
// in its ship's colour with a white-hot core along its middle, soft at its
// edges, narrow at the nozzle, swelling a little, then thinning to nothing,
// longer the faster it goes, up to a flame's length (`length`, in map units:
// seen from behind and above, anything longer runs off the bottom of the
// screen). Rick's cruiser's ripples like portal plasma and
// sheds sparks of portal green when it boosts.
// It always turns its face to the camera (so it never shows as a flat strip
// edge-on or end-on) and is gone well before it reaches the camera (by
// four fifths of the way from its engine to the lens, so riding close
// behind, it never fills the screen). One draw a plume; a ship has one for
// each engine.
//
// Boosting (`stretch` above 1), it draws out longer, a little wider and
// hotter, as an afterburner's flame does.
//
// With `cap` ({ length, peak }: engines.js's capPlume, for the ship you
// fly), the plume is never longer than cap.length at any stretch, and its
// middle never brighter than cap.peak (linear luminance): the boost draws it
// out, but doesn't brighten it. Without (the galaxy's), as it always was.
//
// createTrail({ width, life, length, wobble, sparks, cap }) → { mesh, setColors(color, core),
//   update(dt, t, nozzle, amount, camera, stretch, aft?), clear(), dispose() }
// (mesh carries the sparks too, as a child)
// `nozzle`, `camera` and the optional unit stern direction `aft` share the mesh’s parent space.

import * as THREE from 'three';
import { animateTrailSparks, createTrailRibbon } from './trailRibbon.js';


const VERT = `
attribute float aFade;
attribute float aSide;
attribute float aAlong;
uniform vec3 uCam;
varying float vFade;
varying float vSide;
varying float vAlong;
varying float vDist;
void main() {
  vFade = aFade;
  vSide = aSide;
  vAlong = aAlong;
  vDist = distance(position, uCam);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = `
uniform vec3 uColor;
uniform vec3 uCore;
uniform float uTime;
uniform float uWobble;
varying float vFade;
varying float vSide;
varying float vAlong;
varying float vDist;
void main() {
  // 1 down the middle, 0 at the edges (clamped: with multisampling a pixel at
  // the edge can be shaded from just outside it, and pow() below zero is NaN)
  float across = clamp(1.0 - abs(vSide), 0.0, 1.0);
  float body = across * across * (3.0 - 2.0 * across);
  float core = pow(across, 7.0) * (1.0 - vAlong);
  // a flicker running back along it (busier for the plasma)
  float flick = 0.82 + 0.18 * sin(vAlong * (24.0 + 30.0 * uWobble) - uTime * (34.0 + 20.0 * uWobble));
  float near = smoothstep(0.45, 1.5, vDist); // gone before it reaches the camera
  vec3 c = (uColor * body + uCore * core) * vFade * vFade * flick * near;
  gl_FragColor = vec4(c, 1.0);
}`;

const SPARK_VERT = `
attribute float aLife;
uniform float uDpr;
varying float vLife;
void main() {
  vLife = aLife;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = clamp(uDpr * (0.9 + aLife * 1.6) * (5.0 / -mv.z), 0.0, 6.0 * uDpr);
  gl_Position = projectionMatrix * mv;
}`;
const SPARK_FRAG = `
uniform vec3 uColor;
varying float vLife;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d) * vLife * vLife;
  gl_FragColor = vec4(uColor * a, 1.0);
}`;

// sparks: a few motes shed at the nozzle, drifting and dying (in the parent's space)
function sparkCloud(count) {
  const pos = new Float32Array(count * 3);
  const lifeAttr = new Float32Array(count);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aLife', new THREE.BufferAttribute(lifeAttr, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    vertexShader: SPARK_VERT,
    fragmentShader: SPARK_FRAG,
    uniforms: { uColor: { value: new THREE.Color() }, uDpr: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  return animateTrailSparks(points, geo);
}

export function createTrail(look = {}) {
  const { wobble = 0, sparks = 0 } = look;
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uColor: { value: new THREE.Color() },
      uCore: { value: new THREE.Color() },
      uCam: { value: new THREE.Vector3() },
      uTime: { value: 0 },
      uWobble: { value: wobble },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true, // (added light: one pass draws the same as two)
  });
  return createTrailRibbon(look, mat, sparks ? sparkCloud(sparks) : null);
}

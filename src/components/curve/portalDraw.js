// Rick's portal, drawn: the show's green goo, a disc swirling in two flat
// greens with a bright lip, its edge wobbling, grown from nothing as it
// opens (travel.js's portalOpen) and turned to face the way it was shot (its normal, the ship's nose).
//
// createPortalDraw(parent) → { show(portal, k, t), hide(), dispose() }

import * as THREE from 'three';
import { PORTAL } from './travel';

const FACE = new THREE.Vector3(0, 0, 1);
const AXIS = new THREE.Vector3();

const VERT = 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FRAG = `
uniform float uTime;
uniform vec3 uGoo;
uniform vec3 uDeep;
uniform vec3 uLip;
varying vec2 vUv;
void main() {
  float r = length(vUv);
  float th = atan(vUv.y, vUv.x);
  float edge = 0.9 + 0.05 * sin(th * 7.0 + uTime * 4.0) + 0.03 * sin(th * 13.0 - uTime * 6.0);
  float w = fwidth(r);
  float disc = 1.0 - smoothstep(edge - w, edge + w, r);
  float swirl = sin(th * 2.0 + r * 10.0 - uTime * 5.0);
  float ws = fwidth(swirl);
  vec3 col = mix(uDeep, uGoo, smoothstep(-ws, ws, swirl));
  float lip = smoothstep(edge - 0.12 - w, edge - 0.12 + w, r);
  col = mix(col, uLip, lip);
  col = mix(col, vec3(1.0), (1.0 - smoothstep(0.1 - w, 0.1 + w, r)) * 0.7);
  gl_FragColor = vec4(col, disc);
  #include <colorspace_fragment>
}`;

export function createPortalDraw(parent) {
  const geo = new THREE.PlaneGeometry(PORTAL.r * 2.4, PORTAL.r * 2.4);
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { uTime: { value: 0 }, uGoo: { value: new THREE.Color('#7dff9a') }, uDeep: { value: new THREE.Color('#1fae4e') }, uLip: { value: new THREE.Color('#e8ffd8') } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const disc = new THREE.Mesh(geo, mat);
  disc.name = 'curve-portal';
  disc.visible = false;
  parent.add(disc);
  return {
    show(portal, k, t) {
      disc.visible = k > 0.001;
      disc.position.set(...portal.at);
      disc.quaternion.setFromUnitVectors(FACE, AXIS.set(...portal.normal));
      disc.scale.setScalar(Math.max(k, 0.001));
      mat.uniforms.uTime.value = t;
    },
    hide() {
      disc.visible = false;
    },
    dispose() {
      parent.remove(disc);
      geo.dispose();
      mat.dispose();
    },
  };
}

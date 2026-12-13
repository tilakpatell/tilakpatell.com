import * as THREE from 'three';
import { RICK_PORTAL_GLSL, RICK_PORTAL_OUTPUT, RICK_PORTAL_REACH } from './rickPortal';

// Centre the face on the plane, with one nominal lip radius on either side
// of the centre and space beyond it for the splash and glow.
export function createRickPortalMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      ${RICK_PORTAL_GLSL}
      void main() {
        gl_FragColor = rickPortal((vUv * 2.0 - 1.0) * ${RICK_PORTAL_REACH}, uTime);
        ${RICK_PORTAL_OUTPUT}
      }`,
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

// Rick's portal, drawn: the show's green goo, a disc swirling in two flat
// greens with a bright lip, its edge wobbling, grown from nothing as it
// opens (travel.js's portalOpen) and turned to face the way it was shot (its normal, the ship's nose).
//
// createPortalDraw(parent) → { show(portal, k, t), hide(), onScreen(camera), dispose() }

import * as THREE from 'three';
import { PORTAL } from './travel';

const FACE = new THREE.Vector3(0, 0, 1);
const AXIS = new THREE.Vector3();
const AT = new THREE.Vector3();
// its edge out from its middle, in the disc’s own units (FRAG’s 0.9 of the
// plane’s half-width, PORTAL.r * 1.2)
const EDGE = 0.9 * 1.2 * PORTAL.r;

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
  // Keep the light in the rig between jumps so opening a portal needs no
  // new lighting variant to compile. Its spill only reaches nearby hulls.
  const spill = new THREE.PointLight('#9bff59', 0, 18);
  parent.add(disc, spill);
  return {
    show(portal, k, t) {
      disc.visible = k > 0.001;
      disc.position.set(...portal.at);
      spill.position.copy(disc.position);
      spill.intensity = 42 * k;
      disc.quaternion.setFromUnitVectors(FACE, AXIS.set(...portal.normal));
      disc.scale.setScalar(Math.max(k, 0.001));
      mat.uniforms.uTime.value = t;
    },
    hide() {
      spill.intensity = 0;
      disc.visible = false;
    },
    // Where it shows as `camera` sees it, for the crossing home to take it up
    // there (hyperspace3d/crossing.js’s frameOf): its middle, and the screen’s
    // pictures of its own x and y out to its edge (which a disc seen from
    // behind has mirrored), in half-heights of the view, x right and y up;
    // null while it’s not shown, or not all before the camera.
    onScreen(camera) {
      if (!disc.visible) return null;
      disc.updateMatrixWorld();
      camera.updateMatrixWorld();
      const seen = (x, y) => {
        AT.set(x, y, 0).applyMatrix4(disc.matrixWorld).project(camera);
        return Math.abs(AT.z) <= 1 ? [AT.x * camera.aspect, AT.y] : null;
      };
      const at = seen(0, 0);
      const x = seen(EDGE, 0);
      const y = seen(0, EDGE);
      if (!at || !x || !y) return null;
      return { at, x: [x[0] - at[0], x[1] - at[1]], y: [y[0] - at[0], y[1] - at[1]] };
    },
    dispose() {
      parent.remove(disc, spill);
      spill.dispose();
      geo.dispose();
      mat.dispose();
    },
  };
}

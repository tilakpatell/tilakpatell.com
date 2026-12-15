// The picture's key and its shadow (./picture.js, ./pictureNodes.js): the
// world's one directional light casting over a square round what the camera
// follows, in the sun's own frame, held on whole texels so the shadows'
// edges stand still as it moves, and reaching down the sun's ray as far as
// the square's own ground. No shader here, so both renderers share it: each
// reads the same shadowMap switch and the light's own shadow.
//
//   BACK: metres the light stands back along its ray (the map's near stays at 1, so tall things up the ray still cast)
//   Its offsets are the plan's (pictureRules.js's keyOffsets): in texels of its square, at any scale.
//   createKey(renderer, sun, plan: pictureRules.js's shadowPlan, offset?: { normal, depth } in texels) →
//     { plan, follow(focus, dir, level), dispose() }

import * as THREE from 'three';
import { keyOffsets, snapTo } from './pictureRules';

// metres the light stands back from what it follows along its ray: over the tallest thing near it
export const BACK = 600;
const UP = new THREE.Vector3(0, 1, 0);
const NORTH = new THREE.Vector3(0, 0, 1);
export function createKey(renderer, sun, plan, offset = undefined) {
  const was = { enabled: renderer.shadowMap.enabled, type: renderer.shadowMap.type, cast: sun.castShadow };
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  sun.castShadow = true;
  sun.shadow.mapSize.set(plan.size, plan.size);
  const cam = sun.shadow.camera;
  cam.left = cam.bottom = -plan.span;
  cam.right = cam.top = plan.span;
  cam.near = 1;
  cam.far = BACK + plan.span * 2;
  cam.updateProjectionMatrix();
  // (the offsets in texels of the square: the depth's again whenever the map's far moves)
  const offsets = () => Object.assign(sun.shadow, keyOffsets(plan, cam.near, cam.far, offset));
  offsets();
  sun.shadow.radius = plan.size >= 4096 ? 4 : 3;
  const frame = new THREE.Matrix4();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const zero = new THREE.Vector3();
  const centre = new THREE.Vector3();
  return {
    plan,
    // the square round `focus` in the sun's own frame, on whole texels, reaching down its ray to the ground
    // (`level`: there is ground under it, so the map reaches down the ray to it; in space, twice the square)
    follow(focus, dir, level = true) {
      frame.lookAt(dir, zero, Math.abs(dir.y) > 0.99 ? NORTH : UP);
      right.setFromMatrixColumn(frame, 0);
      up.setFromMatrixColumn(frame, 1);
      centre.copy(right).multiplyScalar(snapTo(focus.dot(right), plan.texel)).addScaledVector(up, snapTo(focus.dot(up), plan.texel)).addScaledVector(dir, focus.dot(dir));
      sun.target.position.copy(centre);
      sun.position.copy(centre).addScaledVector(dir, BACK);
      sun.target.updateMatrixWorld();
      const far = BACK + (level ? Math.min(3000, plan.span / Math.max(0.08, dir.y)) : plan.span * 2) + 200;
      if (Math.abs(cam.far - far) > 50) {
        cam.far = far;
        cam.updateProjectionMatrix();
        offsets();
      }
    },
    dispose() {
      renderer.shadowMap.enabled = was.enabled;
      renderer.shadowMap.type = was.type;
      sun.castShadow = was.cast;
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    },
  };
}


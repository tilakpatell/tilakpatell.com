// A floor’s mirror on the classic renderer: the scene drawn once more from
// under the floor, the camera turned over in the floor’s plane, into a
// picture the floor’s materials read where they are smooth (./room.js). A
// real reflection of what stands on the deck, as it is this frame: the ship,
// a lamp, a lit sign; not a cube’s guess. Its mips are what a rough plate
// blurs it by. The method is the owner’s reference station’s (its kit.js’s
// Planar, itself after three’s Reflector), for one level plane.
//
// The node renderer’s is to be three’s own reflector node; that twin is not written yet.
//
//   mirrorPose(eye, forward, up, y) → { eye, look, up }: the camera turned over in the plane at height y (pure)
//   createMirror({ y, scale, every, uniforms? }) → {
//     target: the picture’s render target;  hide: [Object3D], what is left out of it (the floors themselves,
//       anything that is not there to be mirrored)
//     setSize(width, height): the drawn size, of which the picture is `scale`
//     render(renderer, scene, camera) → whether it drew: skipped with the eye under the floor, and on the
//       frames between its draws (`every`)
//     dispose() }
//     uniforms: ./room.js’s PLANAR_U; its strength is this file’s to set (1 once a picture is in, nought
//     while the picture itself is drawn)

import * as THREE from 'three';
import { PLANAR_U } from './room';

const LIFT = 0.002; // metres over the floor the mirror’s clip plane stands: nothing under the floor is in the picture

export function mirrorPose(eye, forward, up, y = 0) {
  const over = (p) => [p[0], 2 * y - p[1], p[2]];
  const flip = (d) => [d[0], -d[1], d[2]];
  const at = over(eye);
  const f = flip(forward);
  return { eye: at, look: [at[0] + f[0], at[1] + f[1], at[2] + f[2]], up: flip(up) };
}

export function createMirror({ uniforms = PLANAR_U, y = 0, scale = 0.5, every = 1 } = {}) {
  const target = new THREE.WebGLRenderTarget(64, 64, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const cam = new THREE.PerspectiveCamera();
  const eye = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const up = new THREE.Vector3();
  const plane = new THREE.Plane();
  const clip = new THREE.Vector4();
  const q = new THREE.Vector4();
  const normal = new THREE.Vector3(0, 1, 0);
  const point = new THREE.Vector3(0, y + LIFT, 0);
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  let frame = 0;
  let drawn = false;
  uniforms.tPlanar.value = target.texture;
  const mirror = {
    target,
    hide: [],
    setSize(width, height) {
      const w = Math.max(64, Math.floor(width * scale));
      const h = Math.max(64, Math.floor(height * scale));
      if (target.width !== w || target.height !== h) target.setSize(w, h);
    },
    render(renderer, scene, camera) {
      camera.updateMatrixWorld();
      eye.setFromMatrixPosition(camera.matrixWorld);
      if (eye.y <= y + 0.01) {
        uniforms.uPlanarStrength.value = 0;
        return false;
      }
      if (drawn && frame++ % every) return false;
      forward.set(0, 0, -1).transformDirection(camera.matrixWorld);
      up.set(0, 1, 0).transformDirection(camera.matrixWorld);
      const pose = mirrorPose(eye.toArray(), forward.toArray(), up.toArray(), y);
      cam.position.fromArray(pose.eye);
      cam.up.fromArray(pose.up);
      cam.lookAt(pose.look[0], pose.look[1], pose.look[2]);
      cam.near = camera.near;
      cam.far = camera.far;
      cam.updateMatrixWorld();
      cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
      cam.projectionMatrix.copy(camera.projectionMatrix);
      // (where a point of the world falls on the picture: read by the floor’s materials)
      uniforms.uPlanarMatrix.value.copy(bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      // the near plane laid on the floor (Lengyel’s oblique frustum), so nothing under it leaks into the picture
      plane.setFromNormalAndCoplanarPoint(normal, point).applyMatrix4(cam.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const pm = cam.projectionMatrix.elements;
      q.set((Math.sign(clip.x) + pm[8]) / pm[0], (Math.sign(clip.y) + pm[9]) / pm[5], -1, (1 + pm[10]) / pm[14]);
      clip.multiplyScalar(2 / clip.dot(q));
      pm[2] = clip.x;
      pm[6] = clip.y;
      pm[10] = clip.z + 1;
      pm[14] = clip.w;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      const shown = mirror.hide.map((o) => o.visible);
      for (const o of mirror.hide) o.visible = false;
      const was = renderer.getRenderTarget();
      // (the lamps’ shadows are the frame’s own draw: this pass reads the maps as they stand)
      const shadows = renderer.shadowMap.autoUpdate;
      const due = renderer.shadowMap.needsUpdate;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = false;
      uniforms.uPlanarStrength.value = 0;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, cam);
      renderer.setRenderTarget(was);
      renderer.shadowMap.autoUpdate = shadows;
      renderer.shadowMap.needsUpdate = due;
      mirror.hide.forEach((o, i) => {
        o.visible = shown[i];
      });
      uniforms.uPlanarStrength.value = 1;
      drawn = true;
      return true;
    },
    dispose() {
      uniforms.uPlanarStrength.value = 0;
      uniforms.tPlanar.value = null;
      target.dispose();
    },
  };
  return mirror;
}

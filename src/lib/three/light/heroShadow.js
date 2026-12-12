// The key's shadow from the one ship you fly, on itself (classic renderer):
// the directional light's orthographic shadow box framed round the ship's
// bounding sphere where three's shadow camera already looks, so the light's
// own position and target are left as whoever sets them has them. The box
// moves with the ship, not snapped to texels: a moving ship's own shadow
// stays still on it that way. The design: docs/superpowers/specs/2026-12-11-space-light-design.md (C).
//
//   shadowBounds(lightPos, targetPos, centre, r) → { left, right, top, bottom, near, far }
//       the box, in the view of a camera at lightPos looking at targetPos (as
//       three's DirectionalLightShadow places it), round a sphere
//   createHeroShadow(light, { size, radius }) → { fit(centre, r), setSize(n), size }

import * as THREE from 'three';

const eye = new THREE.Object3D();
const at = new THREE.Vector3();

export function shadowBounds(lightPos, targetPos, centre, r) {
  eye.position.copy(lightPos);
  // (three's shadow camera: up +y, looking at the target)
  eye.up.set(0, 1, 0);
  eye.lookAt(targetPos);
  eye.updateMatrixWorld(true);
  at.copy(centre).applyMatrix4(eye.matrixWorld.clone().invert());
  // (Object3D.lookAt turns an object's +z toward the target; a camera's −z.
  // A camera's view is the object's turned half round y: x and z flip)
  const x = -at.x;
  const y = at.y;
  const depth = at.z; // (along the way the camera looks)
  return { left: x - r, right: x + r, bottom: y - r, top: y + r, near: depth - r, far: depth + r };
}

export function createHeroShadow(light, { size = 2048, radius = 4 } = {}) {
  light.castShadow = true;
  light.shadow.mapSize.set(size, size);
  light.shadow.radius = radius;
  light.shadow.bias = -0.0004;
  const lp = new THREE.Vector3();
  const tp = new THREE.Vector3();
  const me = {
    size,
    // frame the box round a sphere (world space)
    fit(centre, r) {
      const cam = light.shadow.camera;
      // (the light as it stands now, as the shadow pass will read it: it may have moved since it was last drawn)
      light.updateMatrixWorld();
      light.target.updateMatrixWorld();
      lp.setFromMatrixPosition(light.matrixWorld);
      tp.setFromMatrixPosition(light.target.matrixWorld);
      const b = shadowBounds(lp, tp, centre, r * 1.05);
      cam.left = b.left;
      cam.right = b.right;
      cam.top = b.top;
      cam.bottom = b.bottom;
      cam.near = b.near;
      cam.far = b.far;
      cam.updateProjectionMatrix();
      light.shadow.normalBias = (2 * r) / me.size;
    },
    // a sharper or a softer map, at once (nothing recompiles: the old one's freed)
    setSize(n) {
      if (n === me.size) return;
      me.size = n;
      light.shadow.mapSize.set(n, n);
      light.shadow.map?.dispose();
      light.shadow.map = null;
    },
  };
  return me;
}

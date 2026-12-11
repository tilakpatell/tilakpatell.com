// The Curve’s gun portals use the same face as the great Rift. Flight sets
// their pose and opening, and hands the lip’s place and clock to the ride home.
//
// createPortalDraw(parent) → { show(portal, k, t), hide(), onScreen(camera), dispose() }

import * as THREE from 'three';
import { RICK_PORTAL_REACH } from '../../lib/three/rickPortal';
import { createRickPortalMaterial } from '../../lib/three/rickPortalMaterial';
import { PORTAL } from './travel';

const FACE = new THREE.Vector3(0, 0, 1);
const AXIS = new THREE.Vector3();
const AT = new THREE.Vector3();
// The lip projected for the crossing. The rest of the face’s quad holds its glow.
const EDGE = 1.08 * PORTAL.r;

export function createPortalDraw(parent) {
  const size = 2 * EDGE * RICK_PORTAL_REACH;
  const geo = new THREE.PlaneGeometry(size, size);
  const mat = createRickPortalMaterial();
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
      parent.remove(disc);
      geo.dispose();
      mat.dispose();
    },
  };
}

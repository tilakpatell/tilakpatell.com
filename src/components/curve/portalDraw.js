// The Curve’s gun portals use the same face as the great Rift. Flight sets
// their pose and opening, and hands the lip’s place and clock to the ride home.
// The portal home shows a goo tunnel down through its face (portalTunnel.js),
// asked for by `deep`: not while the ship is still coming out of it (the
// tube would run round the ship hidden in the goo).
//
// createPortalDraw(parent) → { show(portal, k, t, deep), hide(), onScreen(camera), dispose() }

import * as THREE from 'three';
import { RICK_PORTAL_REACH } from '../../lib/three/rickPortal';
import { createRickPortalMaterial } from '../../lib/three/rickPortalMaterial';
import { createPortalFunnelGeometry } from '../../lib/three/portal/geometry';
import { createPortalTunnel } from './portalTunnel';
import { PORTAL } from './travel';

const FACE = new THREE.Vector3(0, 0, 1);
const AXIS = new THREE.Vector3();
const AT = new THREE.Vector3();
// The lip projected for the crossing. The rest of the face’s quad holds its glow.
const EDGE = 1.08 * PORTAL.r;

export function createPortalDraw(parent) {
  const geo = createPortalFunnelGeometry({ radius: EDGE * RICK_PORTAL_REACH, rings: 32, segs: 56, depth: 0.24 });
  const mat = createRickPortalMaterial({ light: true });
  const disc = new THREE.Mesh(geo, mat);
  disc.name = 'curve-portal';
  disc.visible = false;
  const tunnel = createPortalTunnel(EDGE);
  disc.add(tunnel.mesh);
  // Keep the light in the rig between jumps so opening a portal needs no
  // new lighting variant to compile. Its spill only reaches nearby hulls.
  const spill = new THREE.PointLight('#9bff59', 0, 18);
  parent.add(disc, spill);
  return {
    show(portal, k, t, deep = false) {
      disc.visible = k > 0.001;
      tunnel.mesh.visible = deep;
      tunnel.set(t);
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
      tunnel.mesh.visible = false;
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
      tunnel.dispose();
      geo.dispose();
      mat.dispose();
    },
  };
}

// Rick’s portal, one fluid on both renderers: lib/three/portal/face.js against
// faceNodes.js (the face on its funnel with its drops, seen square on and at
// a slant, before its atlas has come and with it, green and blue, in a surge
// with lightning) and tunnel.js against tunnelNodes.js (the wall flown
// through, to the far mouth’s light).
import * as THREE from 'three';
import * as FO from '../../../src/lib/three/portal/face.js';
import * as FN from '../../../src/lib/three/portal/faceNodes.js';
import { createPortalTunnelMaterial } from '../../../src/lib/three/portal/tunnel.js';
import { createPortalTunnelNodeMaterial } from '../../../src/lib/three/portal/tunnelNodes.js';
import { createPortalTunnelGeometry } from '../../../src/lib/three/portal/geometry.js';
import { loadPortalSwirl, loadPortalTunnel } from '../../../src/lib/three/portal/assets.js';

const face = (F, { atlas = false, slant = false, blue = false, surge = false, light = false } = {}) => async ({ scene, camera }) => {
  if (atlas) await loadPortalSwirl('high');
  camera.position.set(slant ? 2.1 : 0, slant ? 0.6 : 0, slant ? 2.2 : 3.1);
  camera.lookAt(0, 0, 0);
  scene.background = new THREE.Color(0x05070a);
  const p = F.createPortalFace({ lip: 1, blue, light, seed: 2.3, level: 'high', atlas });
  p.update(1.25, 1, surge ? { surge: 0.8, arc: 1, strike: 3, burp: 0.3 } : {});
  scene.add(p.mesh);
};

const tunnel = (make, { atlas = false } = {}) => async ({ scene, camera }) => {
  if (atlas) await loadPortalTunnel('high');
  camera.position.set(0, 0, -2);
  camera.lookAt(0, 0, -60);
  const t = make({ level: 'high', len: 150, rad: 4.6, mouth: 140, atlas });
  t.update(1.25, {});
  scene.add(new THREE.Mesh(createPortalTunnelGeometry({ rad: 4.6, len: 150 }), t.material));
};

export default {
  'portal:face': { node: face(FN), classic: face(FO) },
  'portal:face:slant': { node: face(FN, { slant: true }), classic: face(FO, { slant: true }) },
  'portal:face:atlas': { node: face(FN, { atlas: true }), classic: face(FO, { atlas: true }) },
  'portal:face:atlas:slant': { node: face(FN, { atlas: true, slant: true }), classic: face(FO, { atlas: true, slant: true }) },
  'portal:face:atlas:light': { node: face(FN, { atlas: true, light: true }), classic: face(FO, { atlas: true, light: true }) },
  'portal:face:blue': { node: face(FN, { atlas: true, blue: true }), classic: face(FO, { atlas: true, blue: true }) },
  'portal:face:surge': { node: face(FN, { atlas: true, surge: true }), classic: face(FO, { atlas: true, surge: true }) },
  'portal:tunnel': { node: tunnel(createPortalTunnelNodeMaterial), classic: tunnel(createPortalTunnelMaterial) },
  'portal:tunnel:atlas': { node: tunnel(createPortalTunnelNodeMaterial, { atlas: true }), classic: tunnel(createPortalTunnelMaterial, { atlas: true }) },
};

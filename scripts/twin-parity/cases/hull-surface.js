// The Star Destroyer's paint layer's twin (src/lib/three/hullSurfaceNodes.js
// against hullSurface.js): a slab of hull a few hundred metres long in the
// file's paint, levelled by the map's light, its fields, plates and grime,
// and two marks a hit left.
import * as THREE from 'three';
import * as SO from '../../../src/lib/three/hullSurface.js';
import * as SN from '../../../src/lib/three/hullSurfaceNodes.js';

const slab = (S, { scars = true } = {}) => ({ scene, camera }) => {
  scene.background = new THREE.Color(0x000000);
  camera.position.set(260, 170, 300);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  camera.far = 4000;
  camera.updateProjectionMatrix();
  const root = new THREE.Group();
  const geo = new THREE.BoxGeometry(320, 40, 480, 8, 2, 12);
  const colours = new Float32Array(geo.attributes.position.count * 3).fill(0.58);
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  const paint = new THREE.MeshStandardMaterial({ name: 'Painted alloy', color: new THREE.Color(0.45, 0.45, 0.46), vertexColors: true, roughness: 0.55, metalness: 0.3 });
  root.add(new THREE.Mesh(geo, paint));
  scene.add(root);
  S.plateHull(root, { white: 0.84 });
  if (scars) {
    S.scar(root, { kind: 'scorch', at: [40, 20, 60], size: 30 });
    S.scar(root, { kind: 'hole', at: [-90, 20, -120], size: 18 });
  }
};
export default {
  'hull-surface': { node: slab(SN), classic: slab(SO) },
};

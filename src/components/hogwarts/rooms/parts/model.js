// A model (a glTF's scene) stood at many places at once: each of its drawn
// parts an instanced mesh, its own place in the model kept, so a model is a
// draw a material however many of it stand in the room. A per-place colour
// multiplies the model's own (the owlery's owls are one owl, recoloured).
//
//   standModel(scene, places, { colours, material }) → { group, meshes, place(i, { at, ry, s }), dispose() }
//     places: [{ at: [x, y, z], ry, s }]   colours: [hex] a place, or none
//     material(m) → a material in place of the model's own m (made once a part; freed with the rest)
//     place: moves one of them (the matrices marked for upload)
//   modelUrl(name, tier) → the file for a tier: low takes the light cut (world/heroes.js)

import * as THREE from 'three';
import { fileOf } from '../../world/heroes';

export const modelUrl = (name, tier) => fileOf(name, tier === 'low' ? 'lo' : 'mid');

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export function standModel(scene, places, { colours = null, material = null } = {}) {
  const group = new THREE.Group();
  group.name = 'model';
  const meshes = [];
  const made = [];
  scene.updateMatrixWorld(true);
  const root = new THREE.Matrix4().copy(scene.matrixWorld).invert();
  const parts = [];
  scene.traverse((o) => {
    if (!o.isMesh) return;
    parts.push({ geometry: o.geometry, material: o.material, local: new THREE.Matrix4().multiplyMatrices(root, o.matrixWorld) });
  });
  const at = (t, local) => {
    _e.set(0, t.ry ?? 0, 0, 'YXZ');
    _q.setFromEuler(_e);
    _p.set(...t.at);
    const s = t.s ?? 1;
    _s.set(...(Array.isArray(s) ? s : [s, s, s]));
    return _m.compose(_p, _q, _s).multiply(local);
  };
  for (const part of parts) {
    const mat = material ? material(part.material) : part.material;
    if (mat !== part.material) made.push(mat);
    const mesh = new THREE.InstancedMesh(part.geometry, mat, places.length);
    places.forEach((t, i) => mesh.setMatrixAt(i, at(t, part.local)));
    if (colours) colours.forEach((c, i) => mesh.setColorAt(i, new THREE.Color(c)));
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.userData.local = part.local;
    group.add(mesh);
    meshes.push(mesh);
  }
  return {
    group,
    meshes,
    place(i, t) {
      for (const mesh of meshes) {
        mesh.setMatrixAt(i, at(t, mesh.userData.local));
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      for (const mesh of meshes) mesh.dispose();
      for (const m of made) m.dispose();
    },
  };
}

// A thing built in code from many shapes, a mesh a shape (a gun in the hand
// is nineteen: universe/guns/kit.js), drawn as one mesh a material: the
// shapes that stand still within it are joined where they stand, so it costs
// a draw a material and not a draw a shape, twice over where it casts a
// shadow. What it looks like does not change: the same triangles, the same
// materials, in the same places.
//
// Only what is safely still is joined: a plain mesh with one material, no
// children, shown, with the attributes the others of its material have. A
// skinned or instanced mesh, a hidden one, one with children (something
// hangs off it), or one `keep` names (a part the owner moves or recolours
// by itself: a saber's blade) is left where it is. A material with one
// shape is left too: there is nothing to save. The shapes' own geometries
// are not freed here: whoever made them still owns them.
//
//   mergeStill(root, { keep }) → { meshes, dispose() }
//     meshes: the joined ones, children of `root`; dispose(): their geometries

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4();
const _inv = new THREE.Matrix4();
const signature = (g) => `${Object.keys(g.attributes).sort().join(',')}|${g.index ? 'i' : 'n'}|${Object.keys(g.morphAttributes ?? {}).length}`;

export function mergeStill(root, { keep = null } = {}) {
  root.updateWorldMatrix(true, true);
  _inv.copy(root.matrixWorld).invert();
  const byMaterial = new Map(); // material → [mesh]
  root.traverse((o) => {
    if (o === root || !o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.isBatchedMesh) return;
    if (Array.isArray(o.material) || o.children.length || !o.visible || keep?.(o)) return;
    // (hidden by something above it: not ours to show)
    for (let p = o.parent; p && p !== root; p = p.parent) if (!p.visible) return;
    if (!byMaterial.has(o.material)) byMaterial.set(o.material, []);
    byMaterial.get(o.material).push(o);
  });
  const meshes = [];
  for (const [material, list] of byMaterial) {
    // (the shapes whose geometry is laid out as the first one's: the rest stay)
    const same = list.filter((o) => signature(o.geometry) === signature(list[0].geometry));
    if (same.length < 2) continue;
    const parts = same.map((o) => o.geometry.clone().applyMatrix4(_m.multiplyMatrices(_inv, o.matrixWorld)));
    const geometry = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    if (!geometry) continue;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'still';
    mesh.castShadow = same.some((o) => o.castShadow);
    mesh.receiveShadow = same.some((o) => o.receiveShadow);
    mesh.renderOrder = same[0].renderOrder;
    mesh.layers.mask = same[0].layers.mask;
    for (const o of same) o.removeFromParent();
    root.add(mesh);
    meshes.push(mesh);
  }
  return {
    meshes,
    dispose() {
      for (const m of meshes) m.geometry.dispose();
    },
  };
}

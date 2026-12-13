// The town's street and yard trees on High and Ultra: the Nature MegaKit's
// (public/kit/naturemega/, Quaternius, CC0, already the galaxy's
// and other worlds') in place of the soft lumps of leaves city.js builds, which read
// as bubbles from above: a broad tree is one of three common trees, a tall
// one a pine, each as its LOD1 (a thousand to two thousand triangles, leaves
// cut out of a map, lit as one crown), one instanced draw a part a model.
// The lumps stand until the kit's trees are in, and stand for good on Mid
// and Low, or if the kit won't load. 1.4 MB (commontree.glb and pine.glb).
//
//   createKitTrees({ trees, y, scale }) → { group, ready: Promise<boolean>, dispose() }
//   treeModel(tree, i) → the kit's model name for a tree of plan.js's

import * as THREE from 'three';
import { loadKit } from '../../../lib/three/kit';

const BROAD = ['CommonTree_1', 'CommonTree_2', 'CommonTree_5'];
const TALL = ['Pine_2', 'Pine_5'];
// plan.js's tree sizes (0.75 to 1.6) times the kit's 7 to 9 m: a street
// tree of 6 to 15 m, the size the valley's cottonwoods and elms grow to
const SCALE = 1.05;

export const treeModel = (t, i) => (t.kind === 1 ? TALL[i % TALL.length] : BROAD[i % BROAD.length]);

export function createKitTrees({ trees, y = 0, scale = SCALE } = {}) {
  const kit = loadKit('naturemega', { puffs: false });
  const group = new THREE.Group();
  group.name = 'abq kit trees';
  const made = [];
  let gone = false;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  const byModel = new Map();
  trees.forEach((t, i) => {
    const name = treeModel(t, i);
    if (!byModel.has(name)) byModel.set(name, []);
    byModel.get(name).push({ x: t.x, z: t.z, yaw: i * 2.39, s: t.s * scale });
  });
  const ready = kit.manifest
    .then(() =>
      Promise.all(
        [...byModel].map(async ([name, items]) => {
          const parts = await kit.lod1(name);
          if (gone) return;
          for (const part of parts) {
            const mesh = new THREE.InstancedMesh(part.geometry, part.material, items.length);
            items.forEach((it, i) => mesh.setMatrixAt(i, m.compose(p.set(it.x, y, it.z), q.setFromAxisAngle(UP, it.yaw), s.setScalar(it.s)).multiply(part.local)));
            mesh.computeBoundingSphere();
            made.push(mesh);
            group.add(mesh);
          }
        }),
      ),
    )
    .then(() => !gone && made.length > 0)
    .catch(() => false);
  return {
    group,
    ready,
    dispose() {
      gone = true;
      for (const x of made) x.dispose();
      group.removeFromParent();
      kit.dispose();
    },
  };
}

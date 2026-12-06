// A figure's skinned meshes drawn only where the figure is in view. A
// skinned mesh's own bounds are its bind pose's, wherever its bones have
// since taken it, so every loader on the site switches its culling off
// (`frustumCulled = false`): and then every figure of a world is drawn every
// frame, behind the camera as much as in front of it, and into every cascade
// of the sun's shadow however far from it. Here each of a figure's skinned
// meshes takes one sphere round the whole figure instead, big enough for any
// pose its clips or a fall put it in, fixed to the figure's root (the meshes
// of an armature do not move under it: the bones do), so the renderer's own
// frustum test, the camera's and each shadow cascade's, leaves it out when
// the figure is out of view.
//
//   boundFigure(root, { centre, radius }) → how many meshes it bounded
//     centre ([x, y, z]) and radius in the root's own units; a mesh bounded
//     before is left as it is, so calling again after a cut is swapped onto
//     the figure bounds only the new meshes

import * as THREE from 'three';

const _c = new THREE.Vector3();
const _inv = new THREE.Matrix4();
const MARK = 'figureBound';

export function boundFigure(root, { centre = [0, 0, 0], radius = 1 } = {}) {
  let n = 0;
  let fresh = false;
  root.traverse((o) => {
    if (!o.isSkinnedMesh || o.userData[MARK]) return;
    if (!fresh) {
      root.updateWorldMatrix(true, true);
      fresh = true;
    }
    // (the sphere in the mesh's own space: the renderer takes it through the mesh's world matrix)
    _inv.copy(o.matrixWorld).invert();
    _c.fromArray(centre).applyMatrix4(root.matrixWorld).applyMatrix4(_inv);
    const k = root.matrixWorld.getMaxScaleOnAxis() / (o.matrixWorld.getMaxScaleOnAxis() || 1);
    o.boundingSphere = new THREE.Sphere(_c.clone(), radius * k);
    o.frustumCulled = true;
    o.userData[MARK] = true;
    n++;
  });
  return n;
}

// An area of Cybertron's world ready on the graphics chip before it's
// shown, and the change's own shaders kept so each change finds them made.
//
//   readyArea({ renderer, scene, camera, target, draw, alive }) → Promise:
//       the scene's pictures sent a slice a frame, every shader made for
//       `target` (the post's buffer, where the scene is drawn), then one
//       frame drawn whole out of sight by `draw`, what's hidden too, which
//       makes what only a draw makes (the shadow pass's depth shaders, the
//       post's own): lib/three/gpuWork's prepareScene, given PREPARE_MS and
//       no longer. Before this the world was shown after four seconds
//       whether its shaders were made or not (15 made in one 1.6 s frame in
//       Iacon on a cold load, software GL), a bridge crossed readied
//       nothing, and what wasn't ready was left out of the first frames
//       seen: 38 materials in Iacon at High.
//   keptChange(forms) → a change from robot to vehicle that's never shown
//       (chunks.js's makeTransformer; its dispose() lets it go). chunks.js
//       makes a material a part at every change and frees them after, so
//       their shaders were made again each time, in the middle of the
//       change (4 a change, and 6 frames drawn without the parts they were
//       for). Kept here, the warm-up makes them with the rest and every
//       change after finds them made. A shader is its material's and its
//       attributes' names, not its triangles: one triangle of each part is
//       enough to keep it.

import * as THREE from 'three';
import { prepareScene } from '../../../lib/three/gpuWork';
import { makeTransformer } from './chunks';

// (an area's warm-up is given this long under the fade, no longer: on a
// chip that slow the frame guard readies what's left behind the frames)
export const PREPARE_MS = 12000;

export function readyArea({ renderer, scene, camera, target, draw, alive }) {
  return Promise.race([prepareScene({ renderer, roots: [scene], scene, camera, target, render: draw, alive }).catch(() => {}), new Promise((done) => setTimeout(done, PREPARE_MS))]);
}

export function keptChange(forms) {
  const kept = makeTransformer(forms.robot, { ...forms.vehicle, kind: 'vehicle' });
  kept.group.visible = false;
  kept.group.traverse((o) => {
    if (!o.isMesh) return;
    const one = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(o.geometry.attributes)) one.setAttribute(name, new THREE.BufferAttribute(a.array.slice(0, a.itemSize * 3), a.itemSize));
    o.geometry.dispose();
    o.geometry = one;
  });
  return kept;
}

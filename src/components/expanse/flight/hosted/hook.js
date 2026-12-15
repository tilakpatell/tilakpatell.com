// The site's things in Astra's frame: what the flight draws in the hook
// Astra calls before its edge resolve (src/astra/render.js's host hook,
// `beforeResolve`). The frame Astra drew has its colour and a cleared depth;
// the flight's scene is drawn into it as it is, with the leaves to depth
// alone (./depth.js), so its ship, figures, wonders and landmarks are hidden
// by Astra's hills and by each other, and no sky of its own is drawn over
// Astra's.
//
// The flight's chart is flat where Astra's sphere falls away (./frame.js's
// dropAt): a thing standing off from the eye is let down by the fall at
// where it stands while it is drawn, and put back after, so a landmark on
// a far hill stands on the hill Astra draws. The leaves fall per vertex in
// their own shader.
//
//   hostedHook({ scene, camera, radius, roots }) → hook(gl) (roots: the groups whose children stand
//     on the ground, each child let down as one; the scene's own children too)
//   fallOf(child, eye, radius) → metres the thing at `child`'s world place is let down

import * as THREE from 'three';
import { dropAt } from './frame';

const at = new THREE.Vector3();
// (under a centimetre nothing is moved: the ship, the walker and all round them)
const LEAST = 0.01;

export function fallOf(child, eye, radius) {
  child.getWorldPosition(at);
  return dropAt(at.x - eye.x, at.z - eye.z, radius);
}

export function hostedHook({ scene, camera, radius, roots = [] }) {
  const moved = [];
  return (gl) => {
    const eye = camera.getWorldPosition(new THREE.Vector3());
    for (const group of [scene, ...roots])
      for (const c of group.children) {
        if (c.isCamera || c.isLight || roots.includes(c) || c.material?.name === 'flight-ground-hosted') continue;
        const fall = fallOf(c, eye, radius);
        if (fall < LEAST) continue;
        c.position.y -= fall;
        c.updateMatrixWorld(true);
        moved.push([c, fall]);
      }
    const background = scene.background;
    scene.background = null;
    const clear = gl.autoClear;
    gl.autoClear = false;
    gl.clearDepth();
    try {
      gl.render(scene, camera);
    } finally {
      gl.autoClear = clear;
      scene.background = background;
      for (const [c, fall] of moved) {
        c.position.y += fall;
        c.updateMatrixWorld(true);
      }
      moved.length = 0;
    }
  };
}

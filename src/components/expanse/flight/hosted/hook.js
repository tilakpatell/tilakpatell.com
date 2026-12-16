// The site's things in Astra's frame: what the flight draws in the hook
// Astra calls before its edge resolve (src/astra/render.js's host hook,
// `beforeResolve`). The flight's scene is drawn into the frame Astra drew as
// it is, so its ship, figures, wonders and landmarks are hidden by Astra's
// hills and by each other, and no sky of its own is drawn over Astra's.
//
// Where Astra wrote its depth between the flight camera's planes (its
// elevation 'host-depth': the frame's `depth`, ./astra.js), that depth is
// kept: Astra's own ground, trees and stones, pixel for pixel, hide what
// stands behind them, and the leaves are not drawn. Otherwise the depth is
// cleared and the leaves are drawn to it alone (./depth.js), a copy of
// Astra's hills in 4 or 8 m triangles.
//
// The flight's chart is flat where Astra's sphere falls away (./frame.js's
// dropAt): a thing standing off from the eye is let down by the fall at
// where it stands while it is drawn, and put back after, so a landmark on
// a far hill stands on the hill Astra draws. The leaves fall per vertex in
// their own shader.
//
//   hostedHook({ scene, camera, radius, roots, screen }) → hook(gl, frame) (screen: ./depth.js's hostedScreen,
//     updated from the frame before the scene is drawn) (roots: the groups whose children
//     stand on the ground, each child let down as one; the scene's own children too; frame: the one
//     Astra drew, its `depth` the planes it wrote its depth between, when it did, and its `groundDepth`
//     the ground's depth as a texture, { texture, planes, size }, for a pass that reads it)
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

// (whether Astra wrote its depth between this camera's planes, so it is kept and the leaves are not drawn)
export const keepsDepth = (frame, camera) => Boolean(frame?.depth && frame.depth[0] === camera.near && frame.depth[1] === camera.far);

export function hostedHook({ scene, camera, radius, roots = [], screen = null }) {
  const moved = [];
  const hidden = [];
  return (gl, frame) => {
    const eye = camera.getWorldPosition(new THREE.Vector3());
    const keep = keepsDepth(frame, camera);
    // (the sun's shadow on Astra's ground, read from its depth where it kept it: ./depth.js's hostedScreen)
    screen?.update(frame, camera);
    for (const group of [scene, ...roots])
      for (const c of group.children) {
        if (c.material?.name === 'flight-ground-hosted') {
          if (keep && c.visible) hidden.push(c);
          continue;
        }
        if (c.isCamera || c.isLight || roots.includes(c)) continue;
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
    if (!keep) gl.clearDepth();
    for (const c of hidden) c.visible = false;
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
      for (const c of hidden) c.visible = true;
      hidden.length = 0;
    }
  };
}

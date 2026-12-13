// How often a room’s figures are posed: each one’s animator stepped every
// frame near and on screen, every second frame further off, every fourth at
// the far end of the hall, not at all out of view (its last pose held; the
// meshes are culled there already, so the bones were posed for nothing).
// lib/three/animBudget.js’s rule, with the frustum test the cast needs.
//
//   createCastBudget({ tier, near = 14, far = 50, max }) → { frame(camera), rate(group, height, keep) }
//   frame(camera): once a room’s step, before any figure is ticked; with no
//     camera every figure is stepped every frame, as before the budget.
//   rate(group, height, keep) → 0 | 0.25 | 0.5 | 1: the share of frames the
//     figure standing at `group` (its feet), `height` tall, is stepped on,
//     for its animator’s update(dt, { lodRate }). Whoever is close enough to
//     be spoken to (TALK, the speakers’ reach) or is speaking (`keep`) is
//     stepped every frame while on screen, whatever the share.
//
// A figure coming back into view does not leap: the animator lets the time
// it missed at rate 0 go (animator.js’s update).
import * as THREE from 'three';
import { createAnimBudget } from '../../../lib/three/animBudget';

// m: play/speakers.js’s findSpeaker reaches 4.5 m
export const TALK = 4.5;
// figures at full rate a frame, by tier (Middle-earth’s are 48, 20 and 8;
// a Hogwarts room has fewer figures, each nearer and larger on screen)
const MAX = { ultra: 48, high: 48, mid: 24, low: 16 };

export function createCastBudget({ tier = 'high', near = 14, far = 50, max = MAX[tier] ?? 24 } = {}) {
  const budget = createAnimBudget({ near, far, max });
  const frustum = new THREE.Frustum();
  const pm = new THREE.Matrix4();
  const sphere = new THREE.Sphere();
  const p = new THREE.Vector3();
  const eye = { position: new THREE.Vector3() };
  let seeing = false;
  return {
    frame(camera) {
      budget.frame();
      seeing = Boolean(camera);
      if (!camera) return;
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      eye.position.setFromMatrixPosition(camera.matrixWorld);
    },
    rate(group, height = 1.8, keep = false) {
      if (!seeing) return 1;
      // (the middle of the body, and wide enough for an arm out, a hat or a robe’s hem)
      group.getWorldPosition(p);
      p.y += height * 0.5;
      sphere.set(p, height * 0.9);
      if (!frustum.intersectsSphere(sphere)) return 0;
      if (keep || p.distanceToSquared(eye.position) <= TALK * TALK) return 1;
      return budget.rate(p, eye, true);
    },
  };
}

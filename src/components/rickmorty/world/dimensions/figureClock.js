// How often each of a place's figures is posed. A place stands up to fifteen
// (its people, its crowd, its hunters), and ./stage.js stepped every one's
// animator every frame, in view or not: the meshes behind the camera are
// culled, so their bones were posed for nothing. Each one's brain (../npc.js:
// where it walks, whom it sees) still runs every frame; only its animator
// takes a share (lib/three/animBudget.js's rule, with the frustum test the
// cast needs, as Hogwarts' rooms and Middle-earth's towns have it):
//
//   on screen and near   every frame
//   on screen, further   every second, and far off every fourth
//   off screen           every fourth (OUT): its feet still keep some time
//                        with the ground it covers, for a shadow thrown
//                        into view and for the frame it walks back in
//
// A hunter, a duellist and whoever Morty is talking to (`keep`) are posed
// every frame wherever they are. A figure coming back on screen is posed on
// that frame, before it's drawn, whatever its share was.
//
//   createFigureClock({ near = 12, far = 40, max }) → {
//     frame(camera)   once a frame, before any figure is asked about; with
//                     no camera every figure is posed every frame
//     rate(group, height, keep, mem) → 0.25 | 0.5 | 1, for the animator's
//                     update(dt, { lodRate }); group: the figure's (its
//                     feet), height: how tall it stands in the world, mem:
//                     an object of the figure's own, kept between frames
//     stats           { figures, steps }: how many were asked about this
//                     frame and how many are due a step on it (dev)
//   }
import * as THREE from 'three';
import { createAnimBudget } from '../../../../lib/three/animBudget';

export const OUT = 0.25;

export function createFigureClock({ near = 12, far = 40, max = 64 } = {}) {
  const budget = createAnimBudget({ near, far, max });
  const frustum = new THREE.Frustum();
  const pm = new THREE.Matrix4();
  const sphere = new THREE.Sphere();
  const p = new THREE.Vector3();
  const eye = { position: new THREE.Vector3() };
  const stats = { figures: 0, steps: 0 };
  let seeing = false;
  // (the animator's own sum, lib/three/animator.js's update: a step once the shares reach a whole)
  const due = (mem, rate) => {
    stats.figures++;
    mem.share = (mem.share ?? 0) + rate;
    if (mem.share >= 1) {
      mem.share -= 1;
      stats.steps++;
    }
    return rate;
  };
  return {
    stats,
    frame(camera) {
      budget.frame();
      stats.figures = 0;
      stats.steps = 0;
      seeing = Boolean(camera);
      if (!camera) return;
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      eye.position.setFromMatrixPosition(camera.matrixWorld);
    },
    rate(group, height = 1.8, keep = false, mem = {}) {
      if (!seeing) return due(mem, 1);
      if (keep) {
        mem.out = false;
        return due(mem, 1);
      }
      // (the middle of the body, and wide enough for an arm out or a hat)
      group.getWorldPosition(p);
      p.y += height * 0.5;
      sphere.set(p, height * 0.9);
      if (!frustum.intersectsSphere(sphere)) {
        mem.out = true;
        return due(mem, OUT);
      }
      if (mem.out) {
        mem.out = false;
        mem.share = 0;
        return due(mem, 1);
      }
      return due(mem, budget.rate(p, eye, true));
    },
  };
}

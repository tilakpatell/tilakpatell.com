// Bag End, inside: a scene of its own that Hobbiton’s stage draws in place
// of the Shire while you are in at the round door (../../nodes/stage.js’s
// `show`), so its fire and candles light only its rooms and nothing outside
// is drawn in here. Two rooms: the parlour (./parlour.js), where Gandalf
// waits by the fire and the Ring’s steps are played, and Bilbo’s study (the
// Red Book’s own room, ../../redbook/study.js), with the night through its
// round window, the candles on the desk and the Red Book on it
// (../../redbook/book3d.js), shut until you sit down to read it. The rooms
// are far apart in this scene; you go between them by the camera, as the
// steps send you (../rules.js’s RING_STEPS, then 'book').
//
//   buildBagEnd({ tier, size }) → { scene, mats, study, book, BOOK (where the book lies),
//     watch(camera), update(step, t, dt) → { at, look, fov, cut } (the camera; `cut` when it
//     changes rooms, or comes in), leave(), dispose() }

import * as THREE from 'three';
import { createMats, canvasMap } from '../../redbook/mats';
import { createStudy } from '../../redbook/study';
import { createBook } from '../../redbook/book3d';
import { envArt } from '../../redbook/palantir';
import { poseFor } from '../../redbook/rig';
import { disposeTree } from '../../nodes/stage';
import { buildParlour } from './parlour';

// where each room stands in the scene: the parlour at the old room’s place
// under the world, the study well away from it (its night outside runs
// 230 m north of its window)
export const INSIDE = new THREE.Vector3(0, -60, 0);
export const STUDY = new THREE.Vector3(300, -60 + 0.75, 0); // its desk top; its floor is 0.75 under
const FOG = { parlour: [8, 20], study: [2.6, 5.5] };

export function buildBagEnd({ tier = 'high', size = 1 } = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07080c);
  scene.fog = new THREE.Fog(0x0a0807, ...FOG.parlour);
  const made = [];
  const keep = (x) => (made.push(x), x);
  const mats = createMats();

  const env = keep(canvasMap(envArt(Math.round(512 * Math.max(0.5, size)))));
  env.mapping = THREE.EquirectangularReflectionMapping;
  const parlour = buildParlour({ mats, size, keep, env });
  parlour.group.position.copy(INSIDE);
  scene.add(parlour.group);

  const studyRoot = new THREE.Group();
  studyRoot.position.copy(STUDY);
  const study = createStudy({ mats, tier, size });
  const book = createBook({ mats, size, env });
  book.setThrough(0);
  book.setCover(0);
  studyRoot.add(study.group, book.group);
  scene.add(studyRoot);

  const cam = { at: new THREE.Vector3(), look: new THREE.Vector3(), fov: 50, cut: false };
  let camera = null;
  let room = null;
  return {
    scene,
    mats,
    study,
    book,
    BOOK: STUDY,
    // the camera this frame looks through, for the study's candles and window
    watch(c) {
      camera = c;
    },
    update(step, t, dt) {
      const inStudy = step === 'book';
      // (from one room to the other is a cut, never a glide through the dark between them)
      cam.cut = room !== (inStudy ? 'study' : 'parlour');
      room = inStudy ? 'study' : 'parlour';
      [scene.fog.near, scene.fog.far] = FOG[room];
      const c = parlour.update(step, t, dt);
      if (camera) study.tick(dt, { dread: 0, vision: 0, camera, view: 'look' });
      if (!inStudy && c) {
        cam.at.copy(c.at).add(INSIDE);
        cam.look.copy(c.look).add(INSIDE);
        cam.fov = 50;
        return cam;
      }
      // in the study, back in Bilbo's chair: the desk, the book on it, the window over it
      const pose = poseFor('room', camera?.aspect ?? 1.6);
      cam.at.set(...pose.at).add(STUDY);
      cam.look.set(...pose.look).add(STUDY);
      cam.fov = pose.fov;
      return cam;
    },
    // out at the door: the next time in is a cut
    leave() {
      room = null;
    },
    dispose() {
      book.dispose();
      study.dispose();
      disposeTree(scene);
      mats.dispose();
      for (const x of made) x.dispose();
    },
  };
}

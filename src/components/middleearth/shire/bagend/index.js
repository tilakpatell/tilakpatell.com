// Bag End, inside: a scene of its own that Hobbiton’s stage draws in place
// of the Shire while you are in at the round door (../../nodes/stage.js’s
// `show`), so its fire and candles light only its rooms and nothing outside
// is drawn in here. Two rooms: the parlour (./parlour.js), where Gandalf
// waits by the fire and the Ring’s steps are played, and Bilbo’s study. The
// rooms are far apart in this scene; you go between them by the camera, as
// the steps send you (../rules.js’s RING_STEPS, then 'book').
//
// The study is the Red Book’s own (../../redbook/module.js), built into this
// scene as its host (`host`): the room, the candles, the night through the
// round window with Gandalf at the gate and the Valar over him, the
// Palantír and the Ring on the desk, and the Red Book (../../redbook/book3d.js,
// ../../redbook/reader.js), shut until you sit down to it. Sat at the desk,
// it plays as the study page does: the book’s pages, pop-ups, toys and
// finds; the Ring held up, worn (the wraith-world, the moon-letters, the
// finds) or cast in the fire; the stone taken up, and the Eye in it; the
// head turned round the room, or out of the window. Its keep (`tp-redbook`)
// and its music are Middle-earth’s, shared with the study page.
//
//   buildBagEnd({ camera, size, reduced, onRead }) → { scene, mats, desk, read, BOOK,
//     watch(camera), update(step, t, dt) → { at, look, fov, cut } (the camera; `cut` when it
//     changes rooms, comes in, or the desk drives it), leave(), dispose() }
//   read: { open(page), start(), stop(), on, page, desk } (the desk: ../../redbook/module.js's
//     world: turn, goTo, tap, hover, drag, wearRing, holdRing, ringToFire, holdStone, setView, say)
//   onRead(type, data): the desk's events (module.js's header), 'seated' { on } among them

import * as THREE from 'three';
import { createMats, canvasMap } from '../../redbook/mats';
import redbook from '../../redbook/module';
import { engineNow } from '../../module';
import { envArt } from '../../redbook/palantir';
import { disposeTree } from '../../nodes/stage';
import { buildParlour } from './parlour';

// where each room stands in the scene: the parlour at the old room’s place
// under the world, the study well away from it (its night outside runs
// 230 m north of its window)
export const INSIDE = new THREE.Vector3(0, -60, 0);
export const STUDY = new THREE.Vector3(300, -60 + 0.75, 0); // its desk top; its floor is 0.75 under
const FOG = { parlour: [8, 20], study: [2.6, 5.5] };

export function buildBagEnd({ camera = null, size = 1, reduced = false, onRead = () => {} } = {}) {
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

  // the study, the Red Book's own, hosted here: its sound and its saves Middle-earth's, its events ours
  const rt = engineNow()?.rt ?? null;
  const hostRt = {
    audio: rt?.audio,
    saves: rt?.saves,
    gfx: rt?.gfx,
    events: { emit: (type, data) => onRead(type, data), on: () => () => {} },
  };
  const eye = camera ?? new THREE.PerspectiveCamera(50, 1.6, 0.05, 520);
  const desk = redbook.create(hostRt, { reduced, host: { scene, camera: eye, origin: STUDY, shut: true } });

  const read = {
    desk,
    get on() {
      return desk.seated;
    },
    get page() {
      return desk.page;
    },
    // open at a page at once (an address's ?read=), before sitting down to it
    open(id) {
      desk.set({ page: id });
    },
    start() {
      if (!desk.seated) desk.sit(true);
    },
    stop() {
      if (desk.seated) desk.sit(false);
    },
  };

  const cam = { at: new THREE.Vector3(), look: new THREE.Vector3(), fov: 50, cut: false };
  const ahead = new THREE.Vector3();
  let room = null;
  return {
    scene,
    mats,
    desk,
    read,
    BOOK: STUDY,
    watch() {},
    update(step, t, dt) {
      const inStudy = step === 'book';
      // (from one room to the other is a cut, never a glide through the dark between them)
      cam.cut = room !== (inStudy ? 'study' : 'parlour');
      room = inStudy ? 'study' : 'parlour';
      [scene.fog.near, scene.fog.far] = FOG[room];
      const c = parlour.update(step, t, dt);
      if (!inStudy && c) {
        cam.at.copy(c.at).add(INSIDE);
        cam.look.copy(c.look).add(INSIDE);
        cam.fov = 50;
        return cam;
      }
      // in the study the desk drives the camera, its own eased views (the
      // chair, the book, round the room, the window, the stone), handed on
      // as they are, every frame a cut
      if (typeof window !== 'undefined') desk.resize(window.innerWidth, window.innerHeight);
      desk.step(dt, null);
      cam.at.copy(eye.position);
      cam.look.copy(eye.position).add(eye.getWorldDirection(ahead));
      cam.fov = eye.fov;
      cam.cut = true;
      return cam;
    },
    // out at the door: the next time in is a cut, and you are up from the desk
    leave() {
      room = null;
      read.stop();
    },
    dispose() {
      desk.dispose();
      disposeTree(scene);
      mats.dispose();
      for (const x of made) x.dispose();
    },
  };
}

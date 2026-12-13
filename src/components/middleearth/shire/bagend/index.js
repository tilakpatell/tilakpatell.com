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
// At the desk you sit and read (the design’s lane 3): the book is a reader
// (../../redbook/reader.js), the same the study page holds, with its pop-ups,
// its leaves, its toys, its finds, its keep (`tp-redbook`, shared with the
// study page) and its music; the camera comes down over it, and goes back
// to Bilbo’s chair when you stand.
//
//   buildBagEnd({ tier, size, reduced, onRead }) → { scene, mats, study, reader, read, BOOK,
//     watch(camera), update(step, t, dt) → { at, look, fov, cut } (the camera; `cut` when it
//     changes rooms, or comes in), leave(), dispose() }
//   read: { open(page id | index), start(), stop(), turn(±1), goTo(index), tap(nx, ny) → what was touched, hover(nx, ny), on, page, state }
//   onRead(type, data): the reader's events ('page', 'cover', 'toy', 'met', 'found'), and 'read' { on }

import * as THREE from 'three';
import { createMats, canvasMap } from '../../redbook/mats';
import { createStudy } from '../../redbook/study';
import { createReader } from '../../redbook/reader';
import { createMusic, guarded } from '../../redbook/music';
import { KEEP, readKeep } from '../../redbook/keep';
import { pageFromAddress } from '../../redbook/book';
import { engineNow } from '../../module';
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

export function buildBagEnd({ tier = 'high', size = 1, reduced = false, onRead = () => {} } = {}) {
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
  // the book, read: its keep and its music are Middle-earth's (the world's saves and sound)
  const rt = engineNow()?.rt ?? null;
  rt?.saves?.register?.({ key: KEEP.key, version: KEEP.version });
  let kept = readKeep(rt?.saves?.get?.(KEEP.key, null) ?? null);
  const music = guarded(createMusic(rt, { on: true, reduced }));
  const reader = createReader({
    scene,
    mats,
    size,
    env,
    music,
    keep: {
      get: () => kept,
      set: (k) => {
        kept = k;
        rt?.saves?.set?.(KEEP.key, kept);
      },
    },
    tell: (type, data) => onRead(type, data),
    reduced,
  });
  // (shut on the desk until you sit down to it)
  reader.hold(true);
  reader.lay();
  studyRoot.add(study.group, reader.group);
  scene.add(studyRoot);
  let reading = false;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hit = (nx, ny) => {
    if (!camera) return null;
    ndc.set(nx, ny);
    ray.setFromCamera(ndc, camera);
    const o = ray.intersectObjects(reader.targets(true), false)[0]?.object ?? null;
    return reader.describe(o, true);
  };
  const read = {
    get on() {
      return reading;
    },
    get page() {
      return reader.page;
    },
    // (the checks': the book's own state, ../../redbook/book.js)
    get state() {
      return reader.state;
    },
    // open at a page at once (an address's ?read=), before sitting down to it
    open(id) {
      const i = typeof id === 'number' ? id : pageFromAddress(id);
      if (i != null) reader.set({ page: i });
    },
    start() {
      if (reading) return;
      reading = true;
      reader.hold(false);
      music.setOn(true);
      music.wake();
      onRead('read', { on: true });
    },
    stop() {
      if (!reading) return;
      reading = false;
      music.setOn(false);
      onRead('read', { on: false });
    },
    turn: (dir) => reading && reader.turn(dir),
    goTo: (i) => reading && reader.goTo(i),
    tap(nx, ny) {
      if (!reading) return null;
      music.wake();
      const d = hit(nx, ny);
      reader.play(d);
      return d;
    },
    hover: (nx, ny) => (reading ? hit(nx, ny) : null),
  };

  const cam = { at: new THREE.Vector3(), look: new THREE.Vector3(), fov: 50, cut: false };
  let camera = null;
  let room = null;
  return {
    scene,
    mats,
    study,
    reader,
    read,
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
      if (inStudy) {
        reader.step(dt, { vision: 0, camera, focal: camera ? (window.innerHeight / 2) / Math.tan((camera.fov * Math.PI) / 360) : 600, quiet: !reading });
        if (reading) music.update(dt, { vision: 0, dread: 0, stone: 0, eye: 0 });
      }
      if (!inStudy && c) {
        cam.at.copy(c.at).add(INSIDE);
        cam.look.copy(c.look).add(INSIDE);
        cam.fov = 50;
        return cam;
      }
      // in the study: back in Bilbo's chair (the desk, the book on it, the
      // window over it), or come down over the book to read it
      const pose = poseFor(reading ? 'book' : 'room', camera?.aspect ?? 1.6);
      cam.at.set(...pose.at).add(STUDY);
      cam.look.set(...pose.look).add(STUDY);
      // (reading, the book sits a little high in the frame, clear of the page's panel under it)
      // (and from the chair it sits clear of Bag End's panel)
      cam.look.y -= reading ? 0.035 : 0.08;
      cam.fov = pose.fov;
      return cam;
    },
    // out at the door: the next time in is a cut
    leave() {
      room = null;
      read.stop();
    },
    dispose() {
      music.dispose();
      reader.dispose();
      study.dispose();
      disposeTree(scene);
      mats.dispose();
      for (const x of made) x.dispose();
    },
  };
}

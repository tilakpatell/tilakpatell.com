// What the film script (scripts/cutscene-film.mjs) asks of Hogwarts, in development only: the
// world’s face for the film (lib/three/film.js’s filmFace, set as window.__FILM__) and the parts
// module.js also spreads into window.__HOGWARTS__. It reads the world and changes nothing of it,
// except to add the film’s sprites; the world’s own code is untouched.
//
//   filmOf({ world, grounds, scene, renderer, camera, wand, view }) → face, lib/three/film.js’s, with
//     open({ hour }) the grounds’ day held at `hour` and standing still, the wand put away; the
//       seconds of steps the grounds have taken (their hour went on from the opening hour at
//       rate × 1/60 an hour a second)
//     step(dt)  one step of the grounds, undrawn, nobody in them
//     view(at, look, fov)  module.js’s fixed view, the camera’s lens set to fov
//     settle() → Promise: the grounds’ near cells built and every pool and placed model loaded
//       (grounds.settle), the castle’s stone in, and the house’s look put on what came in. It yields
//       on a message channel and not a timer, so it runs under a page clock that stands still
//     act('station') → Promise: the arrival begun at the station, opened on its first shot, its
//       black put away (the film is the first shot as the world draws it, unveiled); act('opening')
//       → Promise: the arrival’s opening, waited for
//   hookOf(face, wand) → { settle(), light(), puffs(on, opts), bare() }: the face’s own, as
//     window.__HOGWARTS__ has had them since the dive was filmed
//   expose, puffField: lib/three/film.js’s

import { expose, filmFace, puffField, yielded } from '../../lib/three/film';

export { expose, puffField };

// the most yields settle() waits for the grounds: the page clock standing still, the grounds’ own
// time-out never comes, so this is its cap
const MOST = 6000;

const settleOf = (grounds) => async () => {
  let n = 0;
  await grounds.settle({
    wait: Infinity,
    alive: () => n < MOST,
    frame: () => {
      n += 1;
      return yielded();
    },
  });
  await grounds.castle?.ready;
};

export function filmOf({ world = null, grounds, scene, renderer, camera, wand = null, view = null }) {
  return filmFace({
    id: 'hogwarts',
    scene,
    camera,
    renderer,
    open: ({ hour } = {}) => {
      const seconds = hour == null ? 0 : ((grounds.clock.t - hour) * 60) / (grounds.clock.rate || 1);
      if (hour != null) grounds.setHour(hour);
      grounds.setRate(0);
      wand?.visible?.(false);
      return seconds;
    },
    step: (dt) => grounds.step(dt, { at: null, act: false, awake: false }),
    view: (at, look, fov) => {
      view?.(at, look);
      if (at && fov != null && camera.fov !== fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    },
    settle: settleOf(grounds),
    act: async (name) => {
      if (name === 'opening') return world.arrival.opening;
      if (name !== 'station') throw new Error(`hogwarts: no act “${name}”`);
      world.arrival.start('station');
      await world.arrival.opening;
      const veil = scene.children.find((o) => o.renderOrder === 10000 && o.isMesh);
      if (veil) Object.defineProperty(veil, 'visible', { get: () => false, set: () => {} });
      return undefined;
    },
  });
}

export function hookOf(face, wand = null) {
  return {
    settle: face.settle,
    bare: () => wand?.visible?.(false),
    light: face.light,
    puffs: face.puffs,
  };
}

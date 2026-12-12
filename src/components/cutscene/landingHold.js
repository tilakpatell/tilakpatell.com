// The overlay of a way in that the world brings down live (wayIn.js’s landsLive: Hogwarts, its
// world/landing.js): no film. The sheet of the cloud the map washed out in stays up over the page
// change while the world prepares behind it, the world held on the landing’s first frame (the ship
// over the grounds, just out of the cloud); once the world is ready it dissolves off it, slowly, as
// coming out of the cloud does, and the world is told to go (`cutscene:dissolve`): the ship comes down
// in it, live. A world that never says it is ready is dissolved onto all the same at SCENE.most; one
// that fails takes the way cover, as a scene that can’t play does.
//
//   LANDING_DISSOLVE: ms of the dissolve
//   holdLanding({ setView, onDissolve, onDone, onFallback, most? }) → { ready(), failed(), skip(), key(), pad(),
//     hide(), show(), end() }: the overlay’s face (overlay.js’s, which Cutscene.jsx drives)

import { SCENE } from '../../lib/cutscene/clock';

export const LANDING_DISSOLVE = 1200;

export function holdLanding({ setView, onDissolve, onDone, onFallback, most = SCENE.most }) {
  let going = false;
  let over = false;
  let fade = null;
  const view = { shown: true, card: true, skip: false, dissolving: false, landing: true };
  const show = () => setView({ ...view });
  const finish = () => {
    if (going || over) return;
    going = true;
    clearTimeout(cap);
    view.card = false;
    view.dissolving = true;
    show();
    onDissolve();
    fade = setTimeout(() => {
      over = true;
      onDone();
    }, LANDING_DISSOLVE);
  };
  const cap = setTimeout(finish, most);
  show();
  const end = () => {
    over = true;
    clearTimeout(cap);
    clearTimeout(fade);
  };
  return {
    ready: finish,
    failed() {
      if (going || over) return;
      end();
      onFallback();
    },
    skip: () => {},
    key: () => {},
    pad: () => {},
    hide() {},
    show() {},
    end,
  };
}

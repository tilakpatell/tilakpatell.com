// A scene's one call for a thing felt in a fight: the table's answer (./events.js) for a kind and a weight, with the
// visitor's settings (./settings.js) and the scene's reduced motion; it plays the rumble on the pads in use and gives
// back the shake, which the scene adds to its own as the line it replaced did. The pause is not started here: each
// map holds it where it did (a kill of yours, a crash), its numbers now the table's (universe/flightRig.js's HITSTOP).
//
//   createFelt({ reduced, pads, rumble, kick, film, settings }) → felt(kind, weight, mine = true) → the shake to add
//     kick(degrees, at): the scene's camera pushed toward 'hit' or along 'clash' (./kick.js's add, its way the scene's);
//     film: ./film.js's, handed the row's film (null for a hit the shields take);
//     pads: the pads to rumble (padsInUse, from ./rumble.js, re-exported here so a scene imports one file);
//     rumble: a player of its own instead (./rumble.js's); mine: false for what was not yours (a mate's kill): no rumble,
//     no kick, no film
//   felt.pause(kind, weight) → the kind's pause in ms (kept with motion reduced)
//   felt.lossSlow() → the clock's slow as your ship is lost ({ scale, ms }; none with motion reduced: ./loss.js)
//   lossHold, lossView: ./loss.js's camera on the wreck, re-exported
//   criticalVignette(settings) → the vignette drawn in while critical; createKick, createFilm and bySize, re-exported
//     so a scene imports one file

import { feelOf } from './events.js';
import { feelSettings } from './settings.js';
import { createRumble } from './rumble.js';
import { lossSlow } from './loss.js';

export { padsInUse } from './rumble.js';
export { createKick } from './kick.js';
export { createFilm } from './film.js';
export { bySize } from './events.js';
export { lossHold, lossView } from './loss.js';

// the vignette the film draws in while the fight is critical, with the visitor's flash setting
export const criticalVignette = (settings = feelSettings()) => feelOf('critical', 1, settings).film?.vignette ?? 0;

export function createFelt({ reduced = false, pads = null, rumble = pads ? createRumble({ pads }) : null, kick = null, film = null, settings = feelSettings } = {}) {
  const felt = (kind, weight, mine = true) => {
    const f = feelOf(kind, weight, { ...settings(), reduced });
    if (mine) {
      rumble?.play(f.rumble);
      if (kick && f.kick.deg > 0) kick(f.kick.deg, f.kick.at);
      film?.hit(f.film);
    }
    return f.shake;
  };
  // (a kind's pause, for a map that holds it where it did: a kill of yours, a crash)
  felt.pause = (kind, weight) => feelOf(kind, weight, { ...settings(), reduced }).pause;
  felt.lossSlow = () => lossSlow({ ...settings(), reduced });
  return felt;
}

// The flight's controls, said once: the first time a visitor flies over a
// planet, a toast names the keys (or the thumbs) and where the rest are; after
// that they are the Menu's Controls and ?, the site's guide (guide/pages.js),
// and never sit on the screen. Pure; the store is handed in.
//
//   CONTROLS_WORDS: { keys, touch }
//   firstFlight(storage) → true the first time (and marks it), false after; true where nothing can be kept

export const CONTROLS_KEY = 'fly:controls-said';

export const CONTROLS_WORDS = {
  keys: 'W and S tip the nose, A and D bank, Q and E turn, Shift and F set the speed. M for the map, ? for the rest.',
  touch: 'The stick flies, + and − set the speed. Menu, Controls for the rest.',
};

export function firstFlight(storage) {
  try {
    if (storage?.getItem(CONTROLS_KEY)) return false;
    storage?.setItem(CONTROLS_KEY, '1');
  } catch {
    // (a private window or blocked storage: said each visit, still once a flight)
  }
  return true;
}

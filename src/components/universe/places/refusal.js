// A dock that refuses a ship says so in one line at the foot, with why and what to do instead (the arriving design,
// J14): a hull a station's hangar has no pad for holds off outside (dockScene.js's `refuses` gives the why), and the
// one prompt is that why and the page, `E` taking you to it. No dialog. A press made before the line was shown (the
// dock's code still coming, so the why was not known) only says it; the next takes the page. Pure: the scene asks.
export function createRefusal() {
  let shown = null; // (the station whose refusal the prompt has said)
  return {
    // the prompt's line parked at `id`, or null where the dock takes the ship
    prompt(id, why, instead) {
      if (!why) return null;
      shown = id;
      return `${why} · ${instead}`;
    },
    // what E does there now the dock has refused: 'page' once the line has been seen, else 'say' it
    press(id) {
      return shown === id ? 'page' : 'say';
    },
  };
}

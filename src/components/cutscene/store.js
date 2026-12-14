// The entry cutscene playing now, if one is: what the universe map’s way in asks for (wayIn.js)
// and what the shell’s overlay draws (Cutscene.jsx), one at a time. A store of its own, as the way
// cover’s is (jumps/wayCover.js), so the page that starts a scene and the shell that shows it
// never hold each other.
//
//   playCutscene({ to, script, way, landing?, card?, firstVisit, dress, colour, arrival?, level?, tier?, from? }) → id
//     takes the screen for a scene (a second takes it from the first: the latest wins); `arrival`
//     is the way cover’s way in (universe/playAs.js’s arrivalOf), for the cover to take over with
//     if the scene can’t play; `landing` ('smooth' | 'crash', with no script) a world that brings
//     the ship down itself, its cloud held over it till it is ready (landingHold.js), `card` its card;
//     `from` the page it is played from, the address as it is (the router's, under its hash) unless
//     given: the host ends a scene come back there (./returned.js)
//   endCutscene(id?) → lets it go: the one with that id only, or whichever is playing
//   cutscene() → { id, to, script, way, landing, card, firstVisit, dress, colour, arrival, level, tier, taken, from } | null
//   onCutscene(fn) → off()

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
// (the router's address now, under the window's hash: the page a scene is played from, before it navigates)
const hereNow = () => {
  const h = globalThis.location?.hash ?? '';
  return h.startsWith('#/') ? h.slice(1).replace(/[?#].*$/, '') : null;
};

let playing = null;
let ids = 0;
const fns = new Set();
const tell = () => {
  for (const fn of fns) fn();
};

export const cutscene = () => playing;

export function onCutscene(fn) {
  fns.add(fn);
  return () => fns.delete(fn);
}

export function playCutscene({ to, script, way = 'dive', landing = null, card = null, firstVisit = false, dress, colour, arrival = null, level = 'high', tier = 'high', from = hereNow() }) {
  playing = { id: ++ids, to, script, way, landing, card, firstVisit: Boolean(firstVisit), dress, colour: colour ?? script?.colour ?? '#000', arrival, level, tier, taken: now(), from };
  tell();
  return playing.id;
}

export function endCutscene(id = null) {
  if (!playing || (id != null && playing.id !== id)) return;
  playing = null;
  tell();
}

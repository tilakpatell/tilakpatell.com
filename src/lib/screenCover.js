// Whether something drawn over the whole page hides it now: the jump to
// hyperspace's dark (hyperspace3d/timeline.js's coveredAt) says so frame by
// frame, and the world runtime lets the frames drawn under it go by unjudged
// (runtime.js), since a jump's arrival, made in its dark, is work nobody sees:
// judged, it stepped the picture softer as each jump landed. The universe
// map says so too through its own long jumps and the seconds after one lands
// (universe/arrivalHold.js).
//
// setScreenCover(owner, on): an owner's say (any object; off again when it
// goes); screenCovered() → whether any owner covers the page
//
// Opaque is more: what covers the page is whole now, nothing of the page
// shows through anywhere (a jump's dark at its fullest, the view's veil once
// it has come, the entry film's sheet till it dissolves), and it is said off
// the moment the cover starts to lift. The world runtime draws a world under
// it at a slower beat (runtime/coverBeat.js), so the picture it lifts off is
// a fresh one. setScreenOpaque(owner, on); screenOpaque() → whether any owner
// hides the page whole

const owners = new Set();
const whole = new Set();

export function setScreenOpaque(owner, on) {
  if (on) whole.add(owner);
  else whole.delete(owner);
}

export const screenOpaque = () => whole.size > 0;

export function setScreenCover(owner, on) {
  if (on) owners.add(owner);
  else owners.delete(owner);
}

export const screenCovered = () => owners.size > 0;

// A world that draws its own frames (the universe map, the galaxy, the Curve:
// their step is in their draw, so the runtime's slower beat, runtime/
// coverBeat.js, passes them by) thins only its render under a whole cover, by
// the same count: the first beat under it drawn, then every `every`th, and
// the first beat after it, so what the cover lifts off is fresh. Its step
// goes on every beat. The jump's tunnel and the great portals' crossings were
// drawn over a map rendered whole each frame (the owner, 2026-12-16: “the
// animation tunnels are laggy”).
//
// createCoverSkip(every = 4, opaque = screenOpaque) → skip() → true: this beat's render goes by
export const COVER_SKIP_EVERY = 4;
export function createCoverSkip(every = COVER_SKIP_EVERY, opaque = screenOpaque) {
  let n = 0;
  return () => {
    if (!opaque()) {
      n = 0;
      return false;
    }
    return n++ % every !== 0;
  };
}

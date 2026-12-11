// How the ship you fly comes onto the map while its own model is coming
// (scene.js's setShip): never as the stand-in turning into it. The owner,
// 2026-12-11: “when rendering the map sometimes the not fully rendered ship
// comes first and then the rendered actual correct version a few seconds
// later.” So the stand-in is veiled, its pivot hidden (its hull, the parts
// on it, and so its plumes and sparks: shipExhaust.js lights nothing on a
// hidden pivot), till the model is mounted over it or none is coming
// (veilShip). Only a model that never comes, VEIL_MS on, lets the stand-in
// show, so a ship is never lost to a bad network; and a model that comes
// after that comes in under a soft flare of the bloom, only where the
// stand-in was on screen a while (seen, SEEN_MS or more), softer than a
// heavy round's kick; none under the cockpit or the intro (`covered`: their
// white waits for the model, lib/shipReady), behind the Hangar or the
// shipyard (`frozen`), or with reduced motion.
//
// swapFlare({ shown, seenMs, reduced, covered, frozen }) → the flare (0: none). Pure.
// veilShip(model, { ms, later, cancel }) → { lift(why) → bool (it was veiled), drop(),
//   veiled, standIn (the fallback showed the stand-in) }: `model.pivot` hidden now,
//   shown by lift() or after `ms`; drop() lets the timer go, the ship gone

export const SEEN_MS = 300;
export const SWAP_FLARE = 1.2;
// (twice the map's own wait for the model behind its loading screen, scene.js's shipBy)
export const VEIL_MS = 20000;

export const swapFlare = ({ shown, seenMs, reduced, covered, frozen }) => (shown && seenMs >= SEEN_MS && !reduced && !covered && !frozen ? SWAP_FLARE : 0);

export function veilShip(model, { ms = VEIL_MS, later = setTimeout, cancel = clearTimeout } = {}) {
  model.pivot.visible = false;
  let timer = null;
  let standIn = false;
  const veil = {
    lift(why = 'mounted') {
      if (timer === null) return false;
      cancel(timer);
      timer = null;
      standIn = why === 'late';
      model.pivot.visible = true;
      return true;
    },
    drop() {
      if (timer !== null) cancel(timer);
      timer = null;
    },
    get veiled() {
      return timer !== null;
    },
    get standIn() {
      return standIn;
    },
  };
  timer = later(() => veil.lift('late'), ms);
  return veil;
}

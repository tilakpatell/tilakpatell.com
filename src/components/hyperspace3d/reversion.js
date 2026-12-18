// The gate’s way out into the galaxy: the films’ drop out of lightspeed.
// After the tunnel’s hold (the TIE wave’s, and the galaxy loading under it:
// crossingFire.js, timeline.js’s holds), the streaks snap back into stars,
// the ship lurches as it brakes out of hyperspace, a quick blue-white flash
// goes over, and the tunnel is gone onto the galaxy’s own system, where the
// page has its ship just out of the gate home behind it (galaxy/scene.js,
// galaxy/homeGate.js’s gateBehind). The overlay plays the reversion; the
// page, told as it begins (lib/emerge.js), plays no drop out of its own, only
// the ship easing off its rush, so there is one arrival, not two. The ride
// ship rides where the page’s chase camera has its own (crossing.js’s
// chasePlace) and fades under the flash onto it. Pure, so tested in Node;
// its curves are the smoothstep fall, rise and bump proved in
// proofs/Proofs/Emerge.lean (`flare`, `step3`, `revFlash`, `bump`).
//
// REVERSION: its moments, ms from the way out’s start (T.tunnel)
// reversionAt(ms) → { len, points, cover, flash, lurch, ship }, each 0 … 1:
//   `len` the streaks’ length (of the tunnel’s), `points` how bright the
//   stars they shrink to are, `cover` how much of the tunnel is still over
//   the page, `flash` the flash, `lurch` the jolt, `ship` how much of the
//   ride ship shows
// REVERSION_END: the overlay done, ms along the jump
// dropOutAt(t) → reversionAt's numbers from the way out's start on, null before it: the map's own jump
//   drops out of hyperspace the same way (the owner, 2026-12-16, from his GPU: “a hard cut to the arrival: no
//   flash out, no settle”), the page's ship snapping to its size as the tunnel lifts (universe/jumpRun.js's dropIn)

import { T, clamp, ease } from './timeline';

export const REVERSION = Object.freeze({
  snap: 120, // the streaks drawn back to points by
  points: Object.freeze([120, 130]), // and the points gone (from, over), under the flash
  flash: Object.freeze([35, 100, 325]), // up from, up over, down over: peaks at 135 before cover lifts, gone at 460
  cover: Object.freeze([135, 135]), // the tunnel gone onto the page (from, over: 135..270 ms), only under the flash
  ship: Object.freeze([145, 70]), // the ride ship faded onto the page’s own (from, over: 145..215 ms), under the flash
  lurch: 200, // the jolt, over, settled by the hand-over
  shake: 0.6, // and how hard it shakes the view at its height (scene.js’s shake, 0 … 1)
  end: 480,
});
export const REVERSION_END = T.tunnel + REVERSION.end;
// how far the drop out's flash lifts the exposure at its peak, in stops (the jump's own is
// timeline.js's FLASH_STOPS): the page is already there under it, so a lift of the light, not
// a blow out that veils it (scene.js lays `flash` on as flash * DROP_STOPS / FLASH_STOPS)
export const DROP_STOPS = 1.5;

// all of it, falling to none from `from` over `over` on the smoothstep (Emerge.lean’s flare)
const fall = (ms, from, over) => 1 - ease(clamp((ms - from) / over));
// none, up to all of it at the middle and back (Emerge.lean’s bump)
const bump = (x) => 16 * x * x * (1 - x) * (1 - x);

export function reversionAt(ms) {
  const [up, rise, down] = REVERSION.flash;
  return {
    len: fall(ms, 0, REVERSION.snap),
    points: fall(ms, ...REVERSION.points),
    cover: fall(ms, ...REVERSION.cover),
    flash: ease(clamp((ms - up) / rise)) * fall(ms, up + rise, down),
    lurch: bump(clamp(ms / REVERSION.lurch)),
    ship: fall(ms, ...REVERSION.ship),
  };
}

export const dropOutAt = (t) => (t >= T.tunnel ? reversionAt(t - T.tunnel) : null);

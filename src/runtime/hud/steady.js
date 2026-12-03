// A steady aim, for the jump's mark and J: what's under the nose, shown only
// once the nose has rested on it a moment (DWELL), so turning past a sky of
// stars doesn't read out each one's name; and let go a moment (GRACE) after
// the nose has left it, unless it's back by then. Sweeping across many, the
// last one shown goes after GRACE and nothing new shows until the nose
// rests: the mark goes quiet ("Jump"), not hectic. Both maps' scenes keep
// their aim through one, so J jumps to the name the mark says. Pure.
//
// createSteady({ dwell, grace }) → { step(t, id) → id | null, reset(), shown }
//   t: seconds (any clock that only goes forward); id: what's under the nose now, or null

export const DWELL = 0.4;
export const GRACE = 0.5;

export function createSteady({ dwell = DWELL, grace = GRACE } = {}) {
  let shown = null;
  let under = null; // (what the nose is on, and since when)
  let since = 0;
  let off = null; // (since when the nose has been off the one shown)
  return {
    step(t, id) {
      const now = id ?? null;
      if (now !== under) {
        under = now;
        since = t;
      }
      if (now !== null && now === shown) {
        off = null;
        return shown;
      }
      if (now !== null && t - since >= dwell) {
        shown = now;
        off = null;
        return shown;
      }
      if (shown !== null) {
        off ??= t;
        if (t - off >= grace) {
          shown = null;
          off = null;
        }
      }
      return shown;
    },
    reset() {
      shown = null;
      under = null;
      off = null;
    },
    get shown() {
      return shown;
    },
  };
}

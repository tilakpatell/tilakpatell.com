// A world under a cover that hides the whole page draws at a slower beat:
// every fourth, not every one (the owner's word, 2026-12-13:
// docs/decisions/2026-12-13-a-covered-world-draws-at-a-slower-beat.md). Its
// step, its input and its sound keep their beat; only the draw is thinned,
// and the first beat under the cover and the first after it are drawn, so the
// picture the cover lifts off is always a fresh one. A draw let go by hands
// its time on: the next draw is given the time since the last one drawn.
//
// createCoverBeat(every = COVER_EVERY) → { draw(opaque, dt) → the dt to draw with, or null: this beat's draw goes by }

export const COVER_EVERY = 4;

export function createCoverBeat(every = COVER_EVERY) {
  let n = 0; // beats under the cover so far
  let owed = 0; // s since the last draw
  return {
    draw(opaque, dt) {
      owed += dt;
      if (!opaque) n = 0;
      else if (n++ % every !== 0) return null;
      const out = owed;
      owed = 0;
      return out;
    },
  };
}

// A long jump's landing, let go by unjudged.
//
// The runtime's pace (lib/three/pace.js, through runtime/quality.js) draws
// the picture softer when frames come late, and at its last steps sheds the
// sky's effects (universe/qualityStep.js). A jump's landing is late frames
// by its nature: the new place's sky is made and swapped in, its sectors
// taken in from the workers, a shader or two linked. Judged, every long
// jump stepped the picture down, soft till a run of frames with room let it
// climb back (module.js's pace), and far from home the sky looked wrong for
// a while after (the owner, 2026-12-09: “the game got
// really laggy and background got weird”; evidence/far-space-holds/). The
// galaxy's jump already says so through lib/screenCover.js; this is the
// universe map's: covered while a jump is under way, and for `hold` ms
// from the first frame after one ends or after the ship is moved further
// than `leap` in one frame (a jump's drop, the nav map's, a link's, a
// teleport), the runtime
// letting those frames go by as it does a new world's first. Pure, tested.
//
// ARRIVAL_HOLD: ms after a landing let go by
// LEAP: how far in a frame counts as a landing (a sector of the expanse: no
//   drive flies one in a frame)
// createArrivalHold({ hold, leap }) → {
//   frame(now, at, { jumping }) → whether the frame is a landing's (at: [x, y, z], the ship's place on the map),
//   until (the time the hold runs to, once the frame after a landing has set it), reset() }

import { SECTOR } from '../../lib/space/address';

export const ARRIVAL_HOLD = 2500;
export const LEAP = SECTOR;

export function createArrivalHold({ hold = ARRIVAL_HOLD, leap = LEAP } = {}) {
  let last = null;
  let was = false;
  let armed = false; // (a landing seen: its hold counts from the next frame)
  let until = -Infinity;
  const reset = () => {
    last = null;
    was = false;
    armed = false;
    until = -Infinity;
  };
  return {
    frame(now, at, { jumping = false } = {}) {
      // (counted from the frame after the landing, not the landing's own: that next
      // frame draws both skies and can take a second and more by itself, probe 7's)
      if (armed) {
        until = Math.max(until, now + hold);
        armed = false;
      }
      let landed = false;
      if (at && last) {
        const dx = at[0] - last[0];
        const dy = at[1] - last[1];
        const dz = at[2] - last[2];
        landed = dx * dx + dy * dy + dz * dz > leap * leap;
      }
      if (at) last = [at[0], at[1], at[2]];
      // (a jump's end is a landing too, whether or not the ship moved far:
      // its tunnel was held while the place was made, and the frames after
      // it carry the rest)
      if (was && !jumping) landed = true;
      was = Boolean(jumping);
      if (landed) armed = true;
      return was || armed || now < until;
    },
    get until() {
      return until;
    },
    reset,
  };
}

// Keeping a scene smooth when it gets busy: how sharp to draw it, judged
// frame by frame.
//
// It watches the time between frames. A frame that came late (well past the
// display's own beat, and slower than about 45 a second) is a missed one; when
// a run of frames has too many, the scene is drawn a step less sharp at once,
// and again a moment later if that wasn't enough. Once frames have come on
// time for a while it goes back up a step, and if that brings the misses back
// straight away it waits twice as long before trying again (so it settles
// rather than see-sawing). One slow frame (a hiccup) never moves it, and
// neither does a pause (a tab in the background, the scene resting).
//
// The display's beat is read from the frames themselves (the quicker ones),
// and a fast screen isn't chased past what looks smooth. A beat that seems to
// have slowed is believed only slowly: from the frames alone, a graphics chip
// that can only manage 30 a second on a 60 Hz screen looks just like a laptop
// on battery capped at 30, and the first wants helping straight away; the
// second, at worst, is drawn a little softer for its first half a minute.
//
// At its softest with frames still late for `floorRuns` runs in a row (a
// few seconds), it calls `onFloor` once: by default lib/detail's
// `strained`, which holds a strong graphics card at the high detail level
// from then on, since ultra's textures and geometry turned out to be more
// than this machine could carry. `stuck` says how many runs in a row it has
// been late there (0 once one comes on time).
//
// reset() starts it again as new, for a new scene on the same screen: its
// sharpest, its first wait, nothing counted. Only the display's beat, which
// is the screen's, and having told `onFloor`, which is the machine's, are
// kept.
//
// `climb: false` never goes back up a step. The world runtime's sharpness
// is its canvas's size, where every change reallocates the drawing buffer
// and waits for the graphics chip, so it used to be made so: but then one
// hitch while a world streamed in held it soft, to half its pixels a side,
// for the rest of the visit. It climbs now, on its own steps (RUNTIME_STEPS:
// a floor of 0.67, where a half was a picture visibly smeared) after a
// longer first wait (RUNTIME_WAIT), and a climb the late frames follow
// straight back doubles the wait, as for any pace, so it settles rather
// than see-saws.
//
// `target` (ms, 0 for none): a frame time to hold, for a scene that can soften
// and sharpen again without a cost of its own (a world that draws softer
// through its own passes, runtime/module.js's `sharpness: 'own'`). With it, a
// run is slow when it has too many late frames, as ever, or when its mean
// frame time, its `trim` slowest frames left out (a hitch is a hitch, not a
// pace), is over `over` × the target or the display's own beat, whichever is
// longer (a 60 Hz screen's 60; a 120 Hz screen's frames at 50 a second count,
// where the late frames alone let anything over 45 go); a frame is late past
// 1.25 × the target on a screen of 50 Hz or more. It steps down after
// `strikes` slow runs in a row, and climbs back only on a run with room in
// it: on a screen faster than the target, its median frame well inside the
// target (`room`), so a climb that would only be stepped back down isn't
// tried; on a screen at the target, where every frame is the beat, after the
// wait, as before. Only late frames ever count towards `stuck` and the floor:
// a mean a little over the target is no reason to shed a scene's effects.
//
// `steady` (true, or a function asked each time) never softens: a device that keeps its sharpness under load
// (lib/device's holdsSharp, High and Ultra) is drawn at its sharpest step
// whatever the frames do: its level still walks the steps, so a scene sheds
// its effects by it (lib/shed's order), but its scale is 1 at every one.
//
// createPace({ steady, steps, window, missed, settle, wait, longest, floorRuns, onFloor, climb, target, trim, strikes, over, room }) →
//   { frame(now) → the new scale when it changes, else null, scale, level, steps, stuck, reset(), set(level), tune(opts) }
// `tune(opts)` sets `target`, `trim`, `strikes`, `over`, `room`, `climb`, `window`, `missed`, `settle` and
// `wait` for the scene that follows (the runtime's, as it starts each world, from the module's `pace`);
// `tune(null)` puts back the ones it was made with. A world whose every step costs it something (the universe
// map's, whose passes and shadows follow the level) asks for a longer `settle` (ms after any step before the
// next step down) and `wait` (ms of clean runs after a step down before a climb), so a lag spike or a short
// burst of load is never a step down and straight back up: the drop and climb that see-sawed its effects.
// `set(level)` puts it at a step and holds it there as its ceiling (lib/three/
// calibrate's answer): it steps down from there if it must, never up past it;
// with a `target` and `climb`, it starts there and may climb past it, a run
// with room at a time. reset() lets go of the ceiling, as of the rest.
// With a `target`, a run is clean enough to climb on with as many late frames
// as its mean leaves out (`trim`).
// `now` is the frame's timestamp (ms); the scale is one of `steps`, sharpest first.

import { strained } from '../detail';

export const STEPS = [1, 0.85, 0.72, 0.6, 0.5];
// the world runtime's: as many steps (a calibration and a module's onSlow
// count them), the softest 0.67
export const RUNTIME_STEPS = [1, 0.85, 0.78, 0.72, 0.67];
// ms of clean frames before the runtime's pace first tries a step sharper
// (a resize of the canvas each time: a few seconds' proof first)
export const RUNTIME_WAIT = 8000;

// The rule, pure, as proofs/Proofs/Pace.lean states it: a climb that the
// late frames followed straight back makes the next wait twice as long, but
// never past the longest; the pace climbs only where it may, once its wait
// has passed, and never past its ceiling; and it steps one at a time,
// between its ceiling and its last step.
export const nextHold = (hold, longest) => Math.min(longest, hold * 2);
export const climbs = ({ climb, level, ceiling, clean, hold }) => Boolean(climb) && level > ceiling && clean >= hold;
export const softer = (level, last) => Math.min(level + 1, last);
export const sharper = (level, ceiling) => Math.max(level - 1, ceiling);

export function createPace({ steady = false, steps = STEPS, window = 20, missed = 0.25, settle = 600, wait = 4000, longest = 60000, floorRuns = 5, onFloor = strained, climb = true, target = 0, trim = 2, strikes = 1, over = 1.06, room = 0.85 } = {}) {
  const made = { window, missed, climb, target, trim, strikes, over, room, settle, wait };
  let tuned = { ...made };
  let stuck = 0; // runs in a row at the last step with frames still late
  let told = false; // onFloor called (once)
  let level = 0;
  let ceiling = 0; // the sharpest step it may climb back to (set())
  let last = 0;
  let beat = 1000 / 60; // the display's own, as read from the frames
  const recent = []; // the latest frame times, for reading the beat
  let times = new Float64Array(tuned.window); // this run's frame times (a target's mean)
  let strike = 0; // slow runs in a row
  let n = 0; // frames in this run
  let late = 0; // missed among them
  let runStart = 0;
  let clean = 0; // ms of runs with nothing missed since the last change
  let changedAt = -Infinity;
  let upAt = -Infinity;
  let hold = tuned.wait; // ms of clean running before going back up a step
  const held = () => Boolean(typeof steady === 'function' ? steady() : steady);

  // (it used to keep the level and the waits, so a scene after a struggling
  // one went straight to wherever that one had got to, the next step past it)
  const reset = () => {
    level = 0;
    ceiling = 0;
    last = 0;
    n = 0;
    late = 0;
    runStart = 0;
    clean = 0;
    stuck = 0;
    strike = 0;
    recent.length = 0;
    changedAt = -Infinity;
    upAt = -Infinity;
    hold = tuned.wait;
  };

  return {
    get scale() {
      return held() ? 1 : steps[level];
    },
    get level() {
      return level;
    },
    get steps() {
      return steps;
    },
    get stuck() {
      return stuck;
    },
    reset,
    tune(opts) {
      tuned = { ...made, ...(opts ?? {}) };
      if (times.length !== tuned.window) times = new Float64Array(tuned.window);
      hold = tuned.wait; // (the scene that follows waits its own first wait: reset() comes first)
      n = 0;
      late = 0;
      strike = 0;
    },
    set(l) {
      level = Math.max(0, Math.min(steps.length - 1, l | 0));
      // (a pace that climbs to a target finds its own ceiling, a run with room at
      // a time: the calibrated step is where it starts, not a lid on it; one
      // slow measure behind a loading screen held the map soft all visit)
      ceiling = tuned.climb && tuned.target > 0 ? 0 : level;
      clean = 0;
      n = 0;
      late = 0;
    },
    frame(now) {
      const dt = now - last;
      const first = !last;
      last = now;
      // the first frame, or one after a pause: nothing to judge
      if (first || dt <= 0 || dt > 250) {
        n = 0;
        late = 0;
        runStart = now;
        return null;
      }
      recent.push(dt);
      if (recent.length > 60) recent.shift();
      const { window, missed: tooMany, target } = tuned;
      times[n] = dt;
      n += 1;
      const lateAt = target > 0 && beat <= 20 ? target * 1.25 : Math.max(beat * 1.5, (1000 / 60) * 1.25);
      if (dt > lateAt + 1) late += 1;
      if (n < window) return null;

      // the end of a run: what the beat is (a quick quarter of the latest
      // frames), and whether to change
      const sorted = recent.slice().sort((a, b) => a - b);
      const quick = Math.min(50, Math.max(4, sorted[Math.floor(sorted.length / 4)]));
      beat = quick < beat ? quick : beat + (quick - beat) * 0.05;
      const share = late / n;
      const lateN = late;
      const took = now - runStart;
      // (a target's: the run's mean without its slowest frames, and its median)
      let slowMean = false;
      let roomy = true;
      if (target > 0) {
        const run = times.subarray(0, n).sort();
        const kept = Math.max(1, n - tuned.trim);
        let sum = 0;
        for (let i = 0; i < kept; i++) sum += run[i];
        const ref = Math.max(target, beat);
        slowMean = sum / kept > ref * tuned.over;
        // (a screen faster than the target shows what the frame has left)
        if (beat < ref * 0.9) roomy = run[n >> 1] <= ref * tuned.room;
      }
      n = 0;
      late = 0;
      runStart = now;
      if (share >= tooMany || slowMean) {
        clean = 0;
        if (level >= steps.length - 1) {
          // as soft as it goes and still late: say so, once (lib/detail
          // holds a strong graphics card back at high next time)
          if (share < tooMany) {
            stuck = 0;
            return null;
          }
          stuck += 1;
          if (stuck >= floorRuns && !told) {
            told = true;
            onFloor?.();
          }
          return null;
        }
        strike += 1;
        if (strike < tuned.strikes) return null;
        if (now - changedAt < tuned.settle) return null;
        strike = 0;
        // straight back down after going up: wait longer next time
        if (now - upAt < 5000) hold = nextHold(hold, longest);
        level = softer(level, steps.length - 1);
        changedAt = now;
        return held() ? 1 : steps[level];
      }
      stuck = 0;
      strike = 0;
      // (a target's run is clean with its `trim` slowest frames late, as its mean
      // leaves them out: a hitch, a picture going up, isn't the pace; with none
      // allowed, one hitch every few seconds held a map soft for the whole visit)
      if (lateN > (target > 0 ? tuned.trim : 0) || !roomy) {
        clean = 0;
        return null;
      }
      clean += took;
      if (!climbs({ climb: tuned.climb, level, ceiling, clean, hold })) return null;
      level = sharper(level, ceiling);
      clean = 0;
      changedAt = upAt = now;
      return held() ? 1 : steps[level];
    },
  };
}

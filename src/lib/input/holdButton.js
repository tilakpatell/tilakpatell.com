// A button that acts when held, not on its press (the hands' design: the
// gate home, held GATE_HOLD seconds, its tap showing the prompt to hold). The
// same as controls.js's target button, for any length of hold. Pure.
//
//   GATE_HOLD → s
//   createHoldButton(seconds, say, timers?) → { down(at), up(at), cancel() }: a key's, on a clock;
//     say('hold') as the hold is reached (or on a later release, its timer held up by a long frame),
//     say('tap') on a release before it; a key's repeats are the one press
//   holdStep(mem, down, dt, seconds) → 'tap' | 'hold' | null: a pad's, a frame at a time; mem { t, held }
//   a key's .progress(at) and holdProgress(mem, seconds) → 0 to 1, how far a hold has come: what the kit's one
//     hold's ring draws (the manager's ruling on #3372), placed by the flight screen; until it is, the cap fills
//   holdOf(fight, id, hand) → s | null: the table's `held` for that hand ('keys' | 'pad'), none if it is a press

import { actionOf } from './actions';

export const GATE_HOLD = 0.6;

export function createHoldButton(seconds, say, timers = globalThis) {
  let timer = null;
  let held = false;
  let from = 0;
  const now = () => (timers.now ? timers.now() : (globalThis.performance?.now() ?? Date.now()));
  return {
    down(at = now()) {
      if (timer || held) return;
      from = at;
      timer = timers.setTimeout(() => {
        timer = null;
        held = true;
        say('hold');
      }, seconds * 1000);
    },
    up(at = now()) {
      if (timer) {
        timers.clearTimeout(timer);
        timer = null;
        say(at - from >= seconds * 1000 ? 'hold' : 'tap');
      }
      held = false;
    },
    progress(at = now()) {
      if (held) return 1;
      return timer ? Math.min(1, Math.max(0, (at - from) / (seconds * 1000))) : 0;
    },
    cancel() {
      if (timer) timers.clearTimeout(timer);
      timer = null;
      held = false;
    },
  };
}

export function holdStep(mem, down, dt, seconds) {
  if (down) {
    mem.t += Number.isFinite(dt) && dt > 0 ? dt : 0;
    if (!mem.held && mem.t >= seconds) {
      mem.held = true;
      return 'hold';
    }
    return null;
  }
  const was = mem.t > 0 && !mem.held;
  mem.t = 0;
  mem.held = false;
  return was ? 'tap' : null;
}

export const holdProgress = (mem, seconds) => (mem.held ? 1 : Math.min(1, Math.max(0, mem.t / seconds)));

export const holdOf = (fight, id, hand) => actionOf(fight, id)?.held?.[hand] ?? null;

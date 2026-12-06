// When the sounds of gathering play (cargo/sound.js makes them): each event
// a cue, and each cue at most once in its own short gap, so a clump of twenty
// pieces drawn in together ticks a few times, not twenty. Nothing plays with
// the site's sound off (lib/audio's soundOn): no node is made at all. Pure.
//
// CUES: { [cue]: seconds between two of it, at least }: loose (ore or salvage breaking loose), tractor
//   (a piece taken by the beam), aboard (a piece in the hold), full (the hold refusing one), dump (a lot
//   jettisoned)
// createCueGate({ on }) → { fire(cue, t) → true when it plays now, counts() → { [cue]: played } }
//   on() → whether the site's sound is on

export const CUES = Object.freeze({ loose: 0.25, tractor: 0.35, aboard: 0.09, full: 2.5, dump: 0.3 });

export function createCueGate({ on = () => true } = {}) {
  const last = {};
  const played = {};
  return {
    fire(cue, t) {
      if (!Object.hasOwn(CUES, cue) || !on()) return false;
      if (t - (last[cue] ?? -Infinity) < CUES[cue]) return false;
      last[cue] = t;
      played[cue] = (played[cue] ?? 0) + 1;
      return true;
    },
    counts: () => ({ ...played }),
  };
}

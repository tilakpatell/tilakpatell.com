// The sounds of gathering, made as they're needed (no recordings): a crunch
// as ore or salvage breaks loose, a soft rising note as the tractor takes a
// piece, a clink as it comes aboard, two low notes when the hold refuses one,
// and a puff as a lot is jettisoned. Short and quiet, under the engine; all
// through the site's master volume (lib/audio's output, via synth.js), and
// none made at all with the sound off: cues.js's gate says when each plays.
//
// createCargoSound({ on }) → { play(cue, t) → whether it played, counts() }
//   on() → whether the site's sound is on (lib/audio's soundOn)

import { audioContext, output } from '../../../lib/audio';
import { blip, burst, whoosh } from '../synth';
import { createCueGate } from './cues';

const VOICE = {
  // (rock giving way: a low thud under a short gravelly burst)
  loose: (ac, out, at) => {
    burst(ac, out, { at, dur: 0.2, gain: 0.05, type: 'lowpass', f: 900, q: 0.6 });
    blip(ac, out, { type: 'triangle', f: 150, at, dur: 0.16, gain: 0.035, glide: 0.5 });
  },
  // (the beam catching a piece: a quiet rising sine)
  tractor: (ac, out, at) => blip(ac, out, { type: 'sine', f: 380, at, dur: 0.22, gain: 0.016, glide: 1.6 }),
  // (aboard: a small two-note clink)
  aboard: (ac, out, at) => {
    blip(ac, out, { type: 'triangle', f: 1180, at, dur: 0.06, gain: 0.022 });
    blip(ac, out, { type: 'triangle', f: 1770, at: at + 0.035, dur: 0.08, gain: 0.016 });
  },
  // (the hold full: two low notes, falling)
  full: (ac, out, at) => {
    blip(ac, out, { type: 'square', f: 330, at, dur: 0.12, gain: 0.02, filter: 1200 });
    blip(ac, out, { type: 'square', f: 220, at: at + 0.13, dur: 0.18, gain: 0.02, filter: 1200 });
  },
  // (jettisoned: a soft puff of air)
  dump: () => whoosh(0.35, 900, 220, 0.04),
};

export function createCargoSound({ on = () => true } = {}) {
  const gate = createCueGate({ on });
  return {
    play(cue, t) {
      if (!gate.fire(cue, t)) return false;
      const ac = audioContext();
      const out = ac ? output() : null;
      if (ac && out) VOICE[cue](ac, out, ac.currentTime + 0.01);
      return true;
    },
    counts: () => gate.counts(),
  };
}

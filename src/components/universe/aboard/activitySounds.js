// The small sounds of the things you work aboard (./activities.js): a relay's click, a chime, a fault's buzz, the
// hologame's hum, the radio's static and ping, a valve's hiss. Synthesised (../synth.js), quiet, through the site's
// own volume; each played on a key press, so the browser has let sound start.
//
//   cue(name) → played, or nothing where there is no sound
import { audioContext, output } from '../../../lib/audio';
import { blip, burst, tones, whoosh } from '../synth';

const CUES = {
  relay: (ac, out, t) => {
    burst(ac, out, { at: t, dur: 0.03, gain: 0.05, type: 'bandpass', f: 2600, q: 2 });
    burst(ac, out, { at: t + 0.055, dur: 0.025, gain: 0.035, type: 'bandpass', f: 3100, q: 2 });
  },
  chime: () => tones([[880, 0, 0.2], [1318, 0.09, 0.32]], { type: 'sine', gain: 0.035 }),
  fault: () => tones([[196, 0, 0.14], [164, 0.13, 0.22]], { type: 'square', gain: 0.022 }),
  holo: (ac, out, t) => blip(ac, out, { type: 'sine', f: 520, at: t, dur: 0.18, gain: 0.025, glide: 1.6, filter: 2400 }),
  take: (ac, out, t) => {
    blip(ac, out, { type: 'sawtooth', f: 240, at: t, dur: 0.3, gain: 0.025, glide: 0.5, filter: 1400 });
    burst(ac, out, { at: t, dur: 0.2, gain: 0.03, type: 'lowpass', f: 900 });
  },
  ping: (ac, out, t) => blip(ac, out, { type: 'sine', f: 1480, at: t + 0.12, dur: 0.22, gain: 0.03, glide: 0.82 }),
  static: () => whoosh(0.32, 3400, 1600, 0.025),
  hiss: () => whoosh(1.4, 5200, 2200, 0.04),
  click: (ac, out, t) => burst(ac, out, { at: t, dur: 0.02, gain: 0.04, type: 'highpass', f: 3000 }),
};

export function cue(name) {
  const play = CUES[name];
  if (!play) return;
  try {
    const ac = audioContext();
    const out = ac ? output() : null;
    if (!ac || !out) return;
    play(ac, out, ac.currentTime + 0.01);
  } catch {
    /* no sound: the light and the words say it */
  }
}

// The planet powers' sounds, from the synth's voices (../synth.js), through
// the site's master volume, so the sound setting mutes them. A blow's
// loudness is by how near it is (`k`, 0 to 1, play.js's), its depth by its
// size: a moon cratered thuds, a world broken roars for seconds.
//
//   boom({ k, big }) · shatter({ k }) · swallow({ k }) · vapour({ k }) · nova({ k, big }) · launch() · lift() · fling()
//   ready() · refuse() · sight() (the attack sight opening: a lock-on chirp)
//   hum('beam' | 'magnet') → { level(k), stop() }: a held sound, for the beam and the magnet's current

import { audioContext, output } from '../../../lib/audio';
import { blip, burst, noise, tones, whoosh } from '../synth';

const live = () => {
  const ac = audioContext();
  const out = ac ? output() : null;
  return ac && out ? { ac, out } : null;
};

// (a deep rumble that rolls on: noise through a falling lowpass)
function rumble(ac, out, { at, dur, gain, from = 600, to = 60 }) {
  const src = ac.createBufferSource();
  src.buffer = noise(ac);
  src.loop = true;
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 0.9;
  lp.frequency.setValueAtTime(from, at);
  lp.frequency.exponentialRampToValueAtTime(to, at + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.03);
  g.gain.setTargetAtTime(0.0001, at + 0.05, dur / 3.5);
  src.connect(lp).connect(g).connect(out);
  src.start(at, Math.random());
  src.stop(at + dur + 0.2);
}

export function boom({ k = 1, big = true } = {}) {
  const a = live();
  if (!a || k < 0.02) return;
  const at = a.ac.currentTime + 0.01;
  const g = Math.min(1, k);
  burst(a.ac, a.out, { at, dur: 0.35, gain: 0.35 * g, type: 'lowpass', f: 2400 });
  rumble(a.ac, a.out, { at, dur: big ? 3.2 : 1.4, gain: (big ? 0.55 : 0.3) * g });
  blip(a.ac, a.out, { type: 'sine', f: big ? 70 : 110, at, dur: big ? 1.6 : 0.6, gain: 0.4 * g, glide: 0.45 });
}

export function shatter({ k = 1 } = {}) {
  const a = live();
  if (!a || k < 0.02) return;
  const at = a.ac.currentTime + 0.01;
  const g = Math.min(1, k);
  burst(a.ac, a.out, { at, dur: 0.6, gain: 0.4 * g, type: 'bandpass', f: 900, q: 0.6 });
  rumble(a.ac, a.out, { at, dur: 4.5, gain: 0.6 * g, from: 900, to: 40 });
  blip(a.ac, a.out, { type: 'sawtooth', f: 55, at, dur: 2.4, gain: 0.25 * g, glide: 0.5, filter: 300 });
  // (the rock coming apart: cracks scattered over the first second)
  for (let i = 0; i < 7; i++) burst(a.ac, a.out, { at: at + 0.1 + Math.random() * 0.9, dur: 0.18, gain: 0.12 * g, f: 1800 + Math.random() * 2400 });
}

export function swallow({ k = 1 } = {}) {
  const a = live();
  if (!a || k < 0.02) return;
  const at = a.ac.currentTime + 0.01;
  const g = Math.min(1, k);
  // (the star's flare: a roar that swells and dies, a long low hum under it)
  rumble(a.ac, a.out, { at, dur: 5, gain: 0.5 * g, from: 2200, to: 80 });
  blip(a.ac, a.out, { type: 'triangle', f: 40, at, dur: 4, gain: 0.3 * g, glide: 1.8, filter: 400 });
}

export function vapour({ k = 1 } = {}) {
  const a = live();
  if (!a || k < 0.02) return;
  const at = a.ac.currentTime + 0.01;
  const g = Math.min(1, k);
  rumble(a.ac, a.out, { at, dur: 3.5, gain: 0.45 * g, from: 3500, to: 120 });
  blip(a.ac, a.out, { type: 'sine', f: 90, at, dur: 2.2, gain: 0.3 * g, glide: 0.4 });
  whoosh(2.4, 3000, 300, 0.25 * g);
}

// a star blown: a crack, then a roar that rolls on for seconds over a deep falling note; a supernova longer and lower
export function nova({ k = 1, big = false } = {}) {
  const a = live();
  if (!a || k < 0.02) return;
  const at = a.ac.currentTime + 0.01;
  const g = Math.min(1, k);
  burst(a.ac, a.out, { at, dur: 0.8, gain: 0.5 * g, type: 'lowpass', f: 3200 });
  rumble(a.ac, a.out, { at, dur: big ? 9 : 6, gain: 0.7 * g, from: 2800, to: 30 });
  rumble(a.ac, a.out, { at: at + 0.4, dur: big ? 7 : 4.5, gain: 0.45 * g, from: 700, to: 25 });
  blip(a.ac, a.out, { type: 'sine', f: big ? 48 : 62, at, dur: big ? 6 : 4, gain: 0.45 * g, glide: big ? 3.5 : 2.4 });
  whoosh(big ? 6 : 4, 4200, 160, 0.3 * g);
}

export function launch() {
  const a = live();
  if (!a) return;
  const at = a.ac.currentTime + 0.01;
  blip(a.ac, a.out, { type: 'square', f: 180, at, dur: 0.12, gain: 0.08, filter: 900 });
  burst(a.ac, a.out, { at, dur: 0.3, gain: 0.12, type: 'lowpass', f: 1200 });
  whoosh(1.1, 400, 2400, 0.12);
}

export function lift() {
  whoosh(1.6, 180, 1400, 0.16);
  tones(
    [
      [220, 0, 1.4],
      [330, 0.08, 1.3],
      [440, 0.16, 1.2],
    ],
    { type: 'sine', gain: 0.04 },
  );
}

export function fling() {
  whoosh(0.9, 1600, 140, 0.24);
}

export function ready() {
  tones(
    [
      [660, 0, 0.12],
      [990, 0.1, 0.22],
    ],
    { type: 'triangle', gain: 0.05 },
  );
}

export function sight() {
  tones(
    [
      [1320, 0, 0.05],
      [1760, 0.07, 0.05],
      [1320, 0.14, 0.08],
    ],
    { type: 'square', gain: 0.03 },
  );
}

export function refuse() {
  tones(
    [
      [220, 0, 0.09],
      [165, 0.11, 0.14],
    ],
    { type: 'square', gain: 0.035 },
  );
}

// A held sound: the beam's thrum, a low saw with a slow pulse; the magnet's
// current, crackling noise. level(k) eases it to k (how hard it's working).
export function hum(kind) {
  const a = live();
  if (!a) return { level() {}, stop() {} };
  const { ac, out } = a;
  const at = ac.currentTime;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.connect(out);
  const stops = [];
  if (kind === 'beam') {
    const o = ac.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = 62;
    const o2 = ac.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = 124.5;
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    const lfo = ac.createOscillator();
    lfo.frequency.value = 7;
    const lg = ac.createGain();
    lg.gain.value = 260;
    lfo.connect(lg).connect(lp.frequency);
    o.connect(lp);
    o2.connect(lp);
    lp.connect(g);
    stops.push(o, o2, lfo);
  } else {
    const src = ac.createBufferSource();
    src.buffer = noise(ac);
    src.loop = true;
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3200;
    bp.Q.value = 0.8;
    // (the crackle: the noise gated by a fast, uneven square)
    const gate = ac.createGain();
    gate.gain.value = 0.5;
    const lfo = ac.createOscillator();
    lfo.type = 'square';
    lfo.frequency.value = 23;
    const lg = ac.createGain();
    lg.gain.value = 0.5;
    lfo.connect(lg).connect(gate.gain);
    const buzz = ac.createOscillator();
    buzz.type = 'square';
    buzz.frequency.value = 50;
    const bg = ac.createGain();
    bg.gain.value = 0.25;
    const blp = ac.createBiquadFilter();
    blp.type = 'lowpass';
    blp.frequency.value = 400;
    src.connect(bp).connect(gate).connect(g);
    buzz.connect(blp).connect(bg).connect(g);
    stops.push(src, lfo, buzz);
  }
  for (const s of stops) s.start(at);
  let done = false;
  return {
    level(k) {
      if (done) return;
      g.gain.setTargetAtTime(Math.max(0.0001, Math.min(1, k) * (kind === 'beam' ? 0.16 : 0.1)), ac.currentTime, 0.12);
    },
    stop() {
      if (done) return;
      done = true;
      const t = ac.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(0.0001, t, 0.15);
      for (const s of stops) s.stop(t + 0.8);
      setTimeout(() => g.disconnect(), 1000);
    },
  };
}

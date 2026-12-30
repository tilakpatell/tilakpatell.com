// Shared WebAudio synthesis primitives for Middle-earth's towns, the Shire and
// the rush: cached noise buffer, gain envelopes, filtered noise bursts, tones,
// bells, brass, formants, creaks, clacks, birdsong and feedback delay.

import { audioContext, output } from '../../../lib/audio';

let noiseBuf = null;
export function noise(ac) {
  if (noiseBuf && noiseBuf.sampleRate === ac.sampleRate) return noiseBuf;
  const n = ac.sampleRate * 2;
  noiseBuf = ac.createBuffer(1, n, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

export const ready = () => {
  const ac = audioContext();
  const out = ac ? output() : null;
  return ac && out ? [ac, out] : [null, null];
};

export const env = (param, t, points) => {
  param.cancelScheduledValues(t);
  param.setValueAtTime(points[0][1], t + points[0][0]);
  for (let i = 1; i < points.length; i++) param.exponentialRampToValueAtTime(Math.max(points[i][1], 0.0001), t + points[i][0]);
};

export const rnd = (a, b) => a + Math.random() * (b - a);

export function hiss(ac, out, t, { type = 'bandpass', f = 1000, q = 1, gain = 0.3, attack = 0.005, length = 0.2, sweep = null, vary = true }) {
  const src = ac.createBufferSource();
  src.buffer = noise(ac);
  if (vary) src.playbackRate.value = 0.8 + Math.random() * 0.4;
  const flt = ac.createBiquadFilter();
  flt.type = type;
  flt.frequency.setValueAtTime(f, t);
  if (sweep) flt.frequency.exponentialRampToValueAtTime(sweep, t + length);
  flt.Q.value = q;
  const g = ac.createGain();
  env(g.gain, t, [[0, 0.0001], [attack, gain], [length, 0.0001]]);
  src.connect(flt).connect(g).connect(out);
  src.start(t, vary ? Math.random() : Math.random() * 0.5);
  src.stop(t + length + 0.05);
}

export function tone(ac, out, t, { type = 'sine', f = 440, to = null, gain = 0.2, attack = 0.005, length = 0.3, vibrato = 0 }) {
  const o = ac.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + length);
  if (vibrato) {
    const lfo = ac.createOscillator();
    lfo.frequency.value = 5.2;
    const depth = ac.createGain();
    depth.gain.value = f * vibrato;
    lfo.connect(depth).connect(o.frequency);
    lfo.start(t);
    lfo.stop(t + length + 0.05);
  }
  const g = ac.createGain();
  env(g.gain, t, [[0, 0.0001], [attack, gain], [length, 0.0001]]);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + length + 0.05);
}

const PARTIALS = [[0.5, 0.45, 1.5], [1, 1, 1], [1.19, 0.45, 0.75], [1.5, 0.32, 0.55], [2, 0.3, 0.45], [2.52, 0.16, 0.32], [3.01, 0.12, 0.25], [4.16, 0.07, 0.16]];
export function bell(ac, out, t, { f = 600, gain = 0.05, length = 2.4 }) {
  for (const [r, a, d] of PARTIALS) tone(ac, out, t, { f: f * r * rnd(0.998, 1.002), gain: gain * a, attack: 0.003, length: length * d });
}

export function brass(ac, out, t, { f = 440, length = 0.5, gain = 0.06, bright = 2400, attack = 0.05, scoop = 0.96, vib = 0.006, release = 0.3, detune = 6 }) {
  const g = ac.createGain();
  env(g.gain, t, [[0, 0.0001], [attack, gain], [Math.max(attack + 0.02, length - release), gain * 0.85], [length, 0.0001]]);
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 1.4;
  lp.frequency.setValueAtTime(f * 1.4, t);
  lp.frequency.exponentialRampToValueAtTime(bright, t + attack * 1.6);
  lp.frequency.exponentialRampToValueAtTime(Math.max(f * 1.6, bright * 0.55), t + length);
  const lfo = ac.createOscillator();
  lfo.frequency.value = rnd(4.5, 5.8);
  const depth = ac.createGain();
  depth.gain.value = f * vib;
  lfo.connect(depth);
  for (const d of [0, detune]) {
    const o = ac.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f * scoop, t);
    o.frequency.exponentialRampToValueAtTime(f, t + attack * 1.3);
    o.detune.value = d;
    depth.connect(o.frequency);
    o.connect(lp);
    o.start(t);
    o.stop(t + length + 0.05);
  }
  lfo.start(t);
  lfo.stop(t + length + 0.05);
  lp.connect(g).connect(out);
}

export function voice(ac, out, t, { f = [140, 180, 120], formants = [[570, 840], [300, 2200]], length = 0.4, gain = 0.3, attack = 0.03, rough = 0 }) {
  const o = ac.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(f[0], t);
  for (let i = 1; i < f.length; i++) o.frequency.linearRampToValueAtTime(f[i], t + (length * i) / (f.length - 1));
  const sum = ac.createGain();
  for (let k = 0; k < 2; k++) {
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = k ? 9 : 5;
    bp.frequency.setValueAtTime(formants[0][k], t);
    bp.frequency.linearRampToValueAtTime(formants[formants.length - 1][k], t + length * 0.75);
    const lv = ac.createGain();
    lv.gain.value = k ? 0.7 : 1;
    o.connect(bp).connect(lv).connect(sum);
  }
  const g = ac.createGain();
  env(g.gain, t, [[0, 0.0001], [attack, gain], [length * 0.7, gain * 0.75], [length, 0.0001]]);
  if (rough) {
    const am = ac.createGain();
    am.gain.value = 0.6;
    const lfo = ac.createOscillator();
    lfo.frequency.value = rough;
    const depth = ac.createGain();
    depth.gain.value = 0.4;
    lfo.connect(depth).connect(am.gain);
    lfo.start(t);
    lfo.stop(t + length + 0.05);
    sum.connect(am).connect(g);
  } else sum.connect(g);
  g.connect(out);
  o.start(t);
  o.stop(t + length + 0.05);
}

export function creakAt(ac, out, t, { rate = [30, 55], length = 0.5, f = 1100, q = 8, gain = 0.2 }) {
  const o = ac.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(rate[0], t);
  o.frequency.linearRampToValueAtTime(rate[1], t + length);
  const g = ac.createGain();
  env(g.gain, t, [[0, 0.0001], [length * 0.2, gain], [length * 0.8, gain * 0.7], [length, 0.0001]]);
  for (const [k, lv] of [[1, 1], [1.9, 0.5]]) {
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f * k;
    bp.Q.value = q;
    const l = ac.createGain();
    l.gain.value = lv;
    o.connect(bp).connect(l).connect(g);
  }
  g.connect(out);
  o.start(t);
  o.stop(t + length + 0.05);
}

export function clack(ac, out, t, { f = 500, gain = 0.06 }) {
  tone(ac, out, t, { type: 'triangle', f, to: f * 0.82, gain, attack: 0.001, length: 0.07 });
  hiss(ac, out, t, { type: 'bandpass', f: f * 2.6, q: 5, gain: gain * 1.2, attack: 0.001, length: 0.05 });
}

export const crackle = (ac, out, t, gain = 0.02) => hiss(ac, out, t, { type: 'highpass', f: rnd(2400, 4800), gain, attack: 0.001, length: rnd(0.015, 0.04) });

export const drip = (ac, out, t, gain = 0.02) => {
  const f = rnd(700, 1500);
  tone(ac, out, t, { f, to: f * 1.9, gain, attack: 0.002, length: 0.05 });
};

export function chirp(ac, out, t, gain = 0.012) {
  let at = t;
  const base = rnd(2400, 4200);
  for (let i = 0, n = 2 + Math.floor(Math.random() * 4); i < n; i++) {
    const f = base * rnd(0.85, 1.2);
    tone(ac, out, at, { f, to: f * rnd(0.7, 1.4), gain, attack: 0.004, length: rnd(0.05, 0.11) });
    at += rnd(0.07, 0.14);
  }
}

export function echo(ac, out, { time = 0.3, feedback = 0.32, cut = 1600, wet = 0.5, life = 5 } = {}) {
  const input = ac.createGain();
  const d = ac.createDelay(1);
  d.delayTime.value = time;
  const fb = ac.createGain();
  fb.gain.value = feedback;
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = cut;
  const w = ac.createGain();
  w.gain.value = wet;
  input.connect(out);
  input.connect(d);
  d.connect(lp);
  lp.connect(fb);
  fb.connect(d);
  lp.connect(w);
  w.connect(out);
  setTimeout(() => [input, d, fb, lp, w].forEach((n) => n.disconnect()), life * 1000);
  return input;
}

// The theme switches' sounds and the easter eggs (src/lib/sfx.js names them
// all): a lightsaber, a coin, a repulsor, a ding, a knock, a transformation,
// thunder, beeps and a one-up. All original.

import { biquad, burst, bus, gainEnv, once, ready, softClip, tone } from './core';

// ── Theme switches (all original sounds) ───────────────────────────────────
// A lightsaber igniting: the snap-hiss, a quick rising "vwoom", then the hum.
// The Sith blade hums lower and dirtier.
function saberRaw(acIn, destIn, when = 0, kind = 'jedi') {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.18, 0.55);
  const sith = kind === 'sith';
  burst(ac, out, t, t + 0.25, { filter: { type: 'bandpass', freq: 2600, q: 0.8 }, gain: [[0, 0.0001], [0.01, 0.35, 'lin'], [0.22, 0.0001]] });
  tone(ac, out, t, t + 0.32, {
    type: 'sawtooth',
    freq: [[0, sith ? 110 : 150], [0.16, sith ? 520 : 760], [0.3, sith ? 150 : 190]],
    filter: { type: 'lowpass', freq: 1800 },
    gain: [[0, 0.0001], [0.03, 0.22, 'lin'], [0.3, 0.0001]],
  });
  // the hum: two saws a few hertz apart, beating, through a dark filter
  const humG = gainEnv(ac, t, [[0.08, 0.0001], [0.2, sith ? 0.2 : 0.16, 'lin'], [1.2, sith ? 0.16 : 0.13, 'lin'], [1.6, 0.0001]]);
  const humF = biquad(ac, t, { type: 'lowpass', freq: sith ? 900 : 700 });
  let chain = humF;
  if (sith) {
    const grit = ac.createWaveShaper();
    grit.curve = softClip(4);
    humF.connect(grit);
    chain = grit;
  }
  chain.connect(humG).connect(out);
  for (const freq of sith ? [72, 75.5] : [92, 95]) tone(ac, humF, t + 0.08, t + 1.65, { type: 'sawtooth', freq });
  return 1.6;
}

// An arcade coin: two square-wave notes, up a fourth.
function coinRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const { src: o } = tone(ac, dest, t, t + 0.47, { type: 'square', gain: [[0, 0.0001], [0.005, 0.12, 'lin'], [0.075, 0.12, 'lin'], [0.45, 0.0001]] });
  o.frequency.setValueAtTime(987.77, t);
  o.frequency.setValueAtTime(1318.51, t + 0.075);
  return 0.5;
}

// A repulsor: the whine of it charging, then the blast.
function repulsorRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.25, 0.55);
  tone(ac, out, t, t + 0.62, { freq: [[0, 320], [0.55, 1700]], gain: [[0, 0.0001], [0.5, 0.12, 'lin'], [0.6, 0.0001]] });
  const at = t + 0.58;
  burst(ac, out, at, at + 0.5, { filter: { type: 'bandpass', q: 0.9, freq: [[0, 2600], [0.4, 500]] }, gain: [[0, 0.0001], [0.01, 0.42, 'lin'], [0.45, 0.0001]] });
  tone(ac, out, at, at + 0.4, { freq: [[0, 190], [0.3, 60]], gain: [[0, 0.0001], [0.01, 0.35, 'lin'], [0.35, 0.0001]] });
  return 1.1;
}

// An office bell on the reception desk.
function dingRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.2, 0.5);
  for (const [mul, level, decay] of [[1, 0.32, 1.4], [2.76, 0.14, 0.7], [5.4, 0.07, 0.35]]) {
    tone(ac, out, t, t + decay + 0.05, { freq: 1046.5 * mul, gain: [[0, 0.0001], [0.004, level, 'lin'], [decay, 0.0001]] });
  }
  return 1.4;
}

// Knock, knock: two knuckles on a door.
function knockRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.3, 0.7);
  for (const at of [t, t + 0.2]) {
    burst(ac, out, at, at + 0.08, { filter: { type: 'lowpass', freq: 900 }, gain: [[0, 0.0001], [0.003, 0.5, 'lin'], [0.07, 0.0001]] });
    tone(ac, out, at, at + 0.12, { freq: [[0, 170], [0.08, 110]], gain: [[0, 0.0001], [0.003, 0.4, 'lin'], [0.1, 0.0001]] });
  }
  return 0.4;
}

// A robot changing shape: ratchets, a servo whine that climbs and settles, a clunk.
function transformRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.22, 0.6);
  [0, 0.09, 0.16, 0.3, 0.38, 0.52, 0.6, 0.74].forEach((dt, i) => {
    burst(ac, out, t + dt, t + dt + 0.04, { filter: { type: 'bandpass', freq: 2200 + (i % 3) * 900, q: 3 }, gain: [[0, 0.0001], [0.002, 0.3, 'lin'], [0.03, 0.0001]] });
  });
  tone(ac, out, t, t + 1, {
    type: 'sawtooth',
    freq: [[0, 120], [0.45, 260], [0.9, 180]],
    filter: { type: 'bandpass', q: 2, freq: [[0, 500], [0.45, 1900], [0.9, 900]] },
    gain: [[0, 0.0001], [0.1, 0.16, 'lin'], [0.85, 0.12, 'lin'], [0.95, 0.0001]],
  });
  const at = t + 0.92;
  tone(ac, out, at, at + 0.3, { freq: [[0, 140], [0.18, 55]], gain: [[0, 0.0001], [0.005, 0.45, 'lin'], [0.25, 0.0001]] });
  return 1.2;
}

// ── Easter eggs ─────────────────────────────────────────────────────────────
// Thunder for the hammer: a crack, then a long low roll.
function thunderRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.4, 0.55);
  burst(ac, out, t, t + 0.2, { filter: { type: 'highpass', freq: 900 }, gain: [[0, 0.0001], [0.005, 0.5, 'lin'], [0.18, 0.0001]] });
  burst(ac, out, t, t + 2.3, { color: 'brown', len: 4, filter: { type: 'lowpass', freq: [[0, 900], [1.8, 160]] }, gain: [[0, 0.0001], [0.08, 0.7, 'lin'], [0.5, 0.45, 'lin'], [2.2, 0.0001]] });
  return 2.3;
}

// A little droid's chirps: quick sine glides, never the same twice.
function beepsRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.15, 0.4);
  let at = t;
  for (let i = 0; i < 7; i++) {
    const f0 = 900 + Math.random() * 1800;
    const f1 = f0 * (0.6 + Math.random() * 1.1);
    const len = 0.05 + Math.random() * 0.09;
    tone(ac, out, at, at + len + 0.01, { freq: [[0, f0], [len, f1]], gain: [[0, 0.0001], [0.006, 0.2, 'lin'], [len, 0.0001]] });
    at += len + 0.02 + Math.random() * 0.04;
  }
  return at - t;
}

// One more life: a bright run up the scale.
function oneUpRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  [659.25, 783.99, 1318.51, 1046.5, 1174.66, 1567.98].forEach((freq, i) => {
    const at = t + i * 0.085;
    tone(ac, dest, at, at + 0.09, { type: 'square', freq, gain: [[0, 0.0001], [0.004, 0.09, 'lin'], [0.08, 0.0001]] });
  });
  return 0.6;
}

export const saber = once('saber', saberRaw);
export const coin = once('coin', coinRaw);
export const repulsor = once('repulsor', repulsorRaw);
export const ding = once('ding', dingRaw);
export const knock = once('knock', knockRaw);
export const transform = once('transform', transformRaw);
export const thunder = once('thunder', thunderRaw);
export const beeps = once('beeps', beepsRaw);
export const oneUp = once('oneUp', oneUpRaw);

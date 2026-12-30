// The worlds' sounds (src/lib/sfx.js names them all): Middle-earth's (and its
// wraith), the Office's, the Avengers', Cybertron's and Heritage's. All original.

import { biquad, burst, bus, every, gainEnv, lfo, noise, noiseSource, once, ready, softClip, tone } from './core';

// ── Middle-earth ───────────────────────────────────────────────────────────
// Stone doors grinding open: low, rough noise that drags, then settles.
function stoneRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.45, 0.7);
  const { gain } = burst(ac, out, t, t + 3.3, {
    color: 'brown',
    len: 4,
    filter: { type: 'bandpass', q: 0.9, freq: [[0, 180], [1.4, 320, 'lin'], [3, 140, 'lin']] },
    gain: [[0, 0.0001], [0.3, 0.9, 'lin'], [2.4, 0.7, 'lin'], [3.2, 0.0001]],
  });
  // the drag is uneven: a slow wobble on the level
  lfo(ac, gain.gain, t, t + 3.3, 7, 0.25);
  tone(ac, out, t + 3, t + 3.8, {
    type: 'sine',
    freq: [[0, 70], [0.4, 38]],
    gain: [[0, 0.0001], [0.02, 0.8, 'lin'], [0.7, 0.0001]],
  });
  return 3.8;
}

// One beat of the drums in the deep: a huge, slow skin.
function drumRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.55, 0.8);
  tone(ac, out, t, t + 1.2, { type: 'sine', freq: [[0, 92], [0.5, 44]], gain: [[0, 0.0001], [0.01, 0.9, 'lin'], [1.1, 0.0001]] });
  burst(ac, out, t, t + 0.35, { color: 'brown', filter: { type: 'lowpass', freq: 300 }, gain: [[0, 0.0001], [0.01, 0.5, 'lin'], [0.3, 0.0001]] });
  return 1.2;
}

// The Balrog: a growl of fire and shadow.
function roarRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.4, 0.6);
  tone(ac, out, t, t + 2.2, {
    type: 'sawtooth',
    freq: [[0, 48], [0.6, 62, 'lin'], [2, 40, 'lin']],
    shaper: softClip(4),
    filter: { type: 'lowpass', freq: [[0, 300], [0.5, 900, 'lin'], [2, 250, 'lin']] },
    gain: [[0, 0.0001], [0.25, 0.5, 'lin'], [1.4, 0.4, 'lin'], [2.1, 0.0001]],
  });
  burst(ac, out, t, t + 2.2, {
    len: 3,
    filter: { type: 'bandpass', q: 1.2, freq: [[0, 500], [0.6, 1400, 'lin'], [2, 400, 'lin']] },
    gain: [[0, 0.0001], [0.3, 0.35, 'lin'], [2.1, 0.0001]],
  });
  return 2.2;
}

// Stone breaking and falling away into the dark.
function crumbleRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.5, 0.7);
  for (let i = 0; i < 9; i++) {
    const at = t + i * 0.09 + Math.random() * 0.05;
    burst(ac, out, at, at + 0.2, { filter: { type: 'lowpass', freq: 2400 - i * 200 }, gain: [[0, 0.0001], [0.005, 0.45 - i * 0.03, 'lin'], [0.16, 0.0001]] });
  }
  burst(ac, out, t, t + 2.5, { color: 'brown', len: 3, filter: { type: 'lowpass', freq: [[0, 700], [2.2, 120]] }, gain: [[0, 0.0001], [0.1, 0.8, 'lin'], [2.4, 0.0001]] });
  return 2.5;
}

// The Ring meeting the fire: a hiss, then the mountain answering.
function sizzleRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.35, 0.6);
  burst(ac, out, t, t + 1.7, { len: 2, filter: { type: 'highpass', freq: [[0, 5000], [1.4, 2200]] }, gain: [[0, 0.0001], [0.04, 0.45, 'lin'], [1.6, 0.0001]] });
  return Math.max(1.7, crumbleRaw(ac, dest, when + 0.5) + 0.5);
}

// Wearing the Ring: wind and whispering that last until it comes off.
// Returns stop(); nothing (a no-op stop) where sound can't play.
export function wraith() {
  const [ac, dest] = ready();
  if (!ac) return () => {};
  const t = ac.currentTime;
  const out = bus(ac, dest, 0.6, 0.5);
  const level = gainEnv(ac, t, [[0, 0.0001], [1.2, 1, 'lin']]);
  level.connect(out);
  const wind = noiseSource(ac, 'brown', 4);
  wind.loop = true;
  wind.connect(biquad(ac, t, { type: 'bandpass', freq: 420, q: 0.7 })).connect(gainEnv(ac, t, 0.5)).connect(level);
  // whispers: sibilant noise, chopped into syllables by fast, uneven LFOs
  const hiss = noiseSource(ac, 'white', 4);
  hiss.loop = true;
  const hg = gainEnv(ac, t, 0);
  const chop = [5.3, 3.1].map((hz) => {
    const o = ac.createOscillator();
    o.frequency.value = hz;
    return o;
  });
  const cg = gainEnv(ac, t, 0.06);
  chop.forEach((o) => o.connect(cg));
  cg.connect(hg.gain);
  const pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
  const sweep = ac.createOscillator();
  sweep.frequency.value = 0.13;
  if (pan) sweep.connect(pan.pan);
  hiss.connect(biquad(ac, t, { type: 'bandpass', freq: 3200, q: 2.5 })).connect(hg);
  (pan ? hg.connect(pan) : hg).connect(level);
  // a low, uneasy drone under it all
  const dl = biquad(ac, t, { type: 'lowpass', freq: 220 });
  const drone = [55, 55 * 1.06].map((hz) => {
    const o = ac.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = hz;
    o.connect(dl);
    return o;
  });
  dl.connect(gainEnv(ac, t, 0.12)).connect(level);
  const all = [wind, hiss, ...chop, sweep, ...drone];
  all.forEach((n) => n.start(t));
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    const now = ac.currentTime;
    level.gain.cancelScheduledValues(now);
    level.gain.setTargetAtTime(0.0001, now, 0.25);
    all.forEach((n) => n.stop(now + 1.5));
  };
}

// ── The Office ─────────────────────────────────────────────────────────────
// A room applauding: a few hundred short claps, thick at first, then thinning.
function applauseRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.3, 0.55);
  const len = 3.2;
  const buffer = noise(ac, 1, 'white');
  for (let i = 0; i < 240; i++) {
    const at = t + Math.pow(Math.random(), 1.6) * len;
    const level = (0.18 + Math.random() * 0.22) * (1 - (at - t) / (len * 1.15));
    burst(ac, out, at, undefined, {
      buffer,
      offset: Math.random() * 0.9,
      dur: 0.06,
      filter: { type: 'bandpass', freq: 900 + Math.random() * 2200, q: 1.2 },
      gain: [[0, 0.0001], [0.002, level, 'lin'], [0.05, 0.0001]],
      pan: Math.random() * 1.6 - 0.8,
    });
  }
  return len;
}

// An office desk phone: two short rings of the two-tone bell.
function ringRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.12, 0.32);
  for (const at of [0, 0.62]) {
    const g = gainEnv(ac, t, 0);
    // the bell's warble: on and off twenty times a second
    for (let k = 0; k < 9; k++) {
      g.gain.setValueAtTime(0.5, t + at + k * 0.05);
      g.gain.setValueAtTime(0.0001, t + at + k * 0.05 + 0.03);
    }
    for (const f of [440, 480]) tone(ac, g, t + at, t + at + 0.46, { type: 'triangle', freq: f * 2 });
    g.connect(out);
  }
  return 1.1;
}

// ── Avengers ────────────────────────────────────────────────────────────────
// Vibranium against a wall: a bright metallic clang that rings on.
function clangRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.35, 0.5);
  for (const [f, level, decay] of [[523, 0.35, 1.2], [1384, 0.22, 0.8], [2219, 0.14, 0.5], [3301, 0.08, 0.3]]) {
    tone(ac, out, t, t + decay + 0.05, { type: 'sine', freq: f * (0.98 + Math.random() * 0.04), gain: [[0, 0.0001], [0.004, level, 'lin'], [decay, 0.0001]] });
  }
  burst(ac, out, t, t + 0.08, { filter: { type: 'highpass', freq: 2500 }, gain: [[0, 0.0001], [0.002, 0.4, 'lin'], [0.06, 0.0001]] });
  return 1.25;
}

// An arrow leaving a bow: the string's twang and the shaft's hiss.
function twangRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.15, 0.5);
  tone(ac, out, t, t + 0.32, { type: 'triangle', freq: [[0, 180], [0.25, 120]], gain: [[0, 0.0001], [0.003, 0.5, 'lin'], [0.3, 0.0001]] });
  burst(ac, out, t, t + 0.3, { filter: { type: 'bandpass', freq: [[0, 3000], [0.25, 1200]] }, gain: [[0, 0.0001], [0.03, 0.25, 'lin'], [0.25, 0.0001]] });
  return 0.35;
}

// ── Cybertron ───────────────────────────────────────────────────────────────
// Megatron's fusion cannon: a charge that climbs, then a heavy blast.
function fusionRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.35, 0.6);
  for (const detune of [-8, 8]) {
    tone(ac, out, t, t + 0.46, {
      type: 'sawtooth',
      detune,
      freq: [[0, 90], [0.42, 440]],
      filter: { type: 'lowpass', q: 8, freq: [[0, 300], [0.42, 2600]] },
      gain: [[0, 0.0001], [0.38, 0.09, 'lin'], [0.44, 0.0001]],
    });
  }
  const at = t + 0.42;
  tone(ac, out, at, at + 0.75, { freq: [[0, 160], [0.5, 38]], gain: [[0, 0.0001], [0.01, 0.6, 'lin'], [0.7, 0.0001]] });
  burst(ac, out, at, at + 0.95, { len: 2, filter: { type: 'bandpass', q: 0.7, freq: [[0, 3200], [0.8, 300]] }, gain: [[0, 0.0001], [0.01, 0.5, 'lin'], [0.9, 0.0001]] });
  tone(ac, out, at, at + 0.35, { type: 'square', freq: [[0, 1400], [0.3, 220]], gain: [[0, 0.0001], [0.01, 0.07, 'lin'], [0.32, 0.0001]] });
  return 1.4;
}

// A ground bridge opening: noise spun through a wobbling filter, over a hum.
function bridgeRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.4, 0.45);
  const { filter } = burst(ac, out, t, t + 1.05, {
    len: 2,
    filter: { type: 'bandpass', q: 6, freq: [[0, 300], [0.35, 1800], [0.9, 900]] },
    gain: [[0, 0.0001], [0.12, 0.5, 'lin'], [0.7, 0.25, 'lin'], [1, 0.0001]],
  });
  lfo(ac, filter.frequency, t, t + 1.05, 9, 260);
  tone(ac, out, t, t + 1.05, { type: 'triangle', freq: [[0, 110], [0.3, 220]], gain: [[0, 0.0001], [0.2, 0.12, 'lin'], [1, 0.0001]] });
  return 1.05;
}

// Something going through the bridge: a short, bright whoosh.
function zipRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.25, 0.45);
  burst(ac, out, t, t + 0.3, { filter: { type: 'bandpass', q: 2.5, freq: [[0, 900], [0.22, 5200]] }, gain: [[0, 0.0001], [0.03, 0.35, 'lin'], [0.26, 0.0001]] });
  return 0.3;
}

// An X-wing's cannons: a short falling chirp. Fired several times a second,
// so it skips the reverb bus and goes straight out.
function laserRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  tone(ac, dest, t, t + 0.13, { type: 'square', freq: [[0, 1500], [0.11, 260]], gain: [[0, 0.0001], [0.006, 0.07, 'lin'], [0.12, 0.0001]] });
  return 0.13;
}

// A TIE fighter going up: a short crack of filtered noise.
function popRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  burst(ac, dest, t, t + 0.45, { len: 0.5, filter: { type: 'lowpass', freq: [[0, 3200], [0.4, 180]] }, gain: [[0, 0.0001], [0.01, 0.4, 'lin'], [0.42, 0.0001]] });
  return 0.45;
}

// The base's alarm: two tones, three times.
function alarmRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  for (let i = 0; i < 6; i++) {
    const at = t + i * 0.16;
    tone(ac, dest, at, at + 0.16, { type: 'square', freq: i % 2 ? 620 : 880, gain: [[0, 0.0001], [0.01, 0.06, 'lin'], [0.15, 0.0001]] });
  }
  return 1;
}

// A wrong answer: a short low buzz.
function buzzRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  tone(ac, dest, t, t + 0.32, { type: 'sawtooth', freq: 110, filter: { type: 'lowpass', freq: 900 }, gain: [[0, 0.0001], [0.01, 0.16, 'lin'], [0.22, 0.12, 'lin'], [0.3, 0.0001]] });
  return 0.32;
}

// A record decoded: four quick notes going up.
function decodeRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.2, 0.45);
  [523.25, 783.99, 1046.5, 1567.98].forEach((freq, i) => {
    const at = t + i * 0.06;
    tone(ac, out, at, at + 0.2, { type: 'triangle', freq, gain: [[0, 0.0001], [0.005, 0.18, 'lin'], [0.18, 0.0001]] });
  });
  return 0.45;
}

// ── Heritage ────────────────────────────────────────────────────────────────
// A temple bell (ghanta): bright metal, partials that aren't quite harmonic,
// two close tones beating against each other, and a long ring.
function ghantaRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.35, 0.5);
  const f0 = 587;
  for (const [mul, level, decay] of [[1, 0.3, 3.2], [1.006, 0.22, 3.0], [2.32, 0.12, 2.1], [3.86, 0.07, 1.4], [5.43, 0.04, 0.9]]) {
    tone(ac, out, t, t + decay + 0.05, { freq: f0 * mul, gain: [[0, 0.0001], [0.004, level, 'lin'], [decay, 0.0001]] });
  }
  burst(ac, out, t, t + 0.05, { filter: { type: 'highpass', freq: 3000 }, gain: [[0, 0.0001], [0.002, 0.18, 'lin'], [0.04, 0.0001]] });
  return 3.2;
}

export const stone = once('stone', stoneRaw);
export const drum = once('drum', drumRaw);
export const roar = once('roar', roarRaw);
export const crumble = once('crumble', crumbleRaw);
export const sizzle = once('sizzle', sizzleRaw);
export const applause = once('applause', applauseRaw);
export const ring = once('ring', ringRaw);
export const clang = once('clang', clangRaw);
export const twang = once('twang', twangRaw);
export const fusion = once('fusion', fusionRaw);
export const bridge = once('bridge', bridgeRaw);
export const zip = once('zip', zipRaw);
export const alarm = once('alarm', alarmRaw);
export const buzz = once('buzz', buzzRaw);
export const decode = once('decode', decodeRaw);
export const ghanta = once('ghanta', ghantaRaw);
// (these two fire faster than once()'s quarter second allows)
export const laser = every(70, laserRaw);
export const pop = every(60, popRaw);

// The HQ games' sounds and the Minecraft tribute's blocks (src/lib/sfx.js
// names them all). All original.

import { burst, bus, every, lfo, once, ready, tone } from './core';

// ── The HQ games ───────────────────────────────────────────────────────────
// A single repulsor shot: a quick whine up, then the blast.
function repulseRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.18, 0.4);
  tone(ac, out, t, t + 0.09, {
    type: 'sawtooth',
    freq: [[0, 900], [0.06, 2600]],
    filter: { type: 'bandpass', freq: 2200, q: 2 },
    gain: [[0, 0.0001], [0.03, 0.06, 'lin'], [0.08, 0.0001]],
  });
  const at = t + 0.05;
  burst(ac, out, at, at + 0.22, { len: 0.5, filter: { type: 'bandpass', q: 0.8, freq: [[0, 3200], [0.18, 700]] }, gain: [[0, 0.0001], [0.006, 0.32, 'lin'], [0.2, 0.0001]] });
  tone(ac, out, at, at + 0.16, { freq: [[0, 160], [0.12, 70]], gain: [[0, 0.0001], [0.005, 0.22, 'lin'], [0.14, 0.0001]] });
  return 0.3;
}

// A drone going up: a crack, a short roar, a low thump.
function blastRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.3, 0.6);
  burst(ac, out, t, t + 0.6, { filter: { type: 'lowpass', freq: [[0, 5200], [0.5, 260]] }, gain: [[0, 0.0001], [0.004, 0.55, 'lin'], [0.55, 0.0001]] });
  tone(ac, out, t, t + 0.5, { freq: [[0, 110], [0.4, 38]], gain: [[0, 0.0001], [0.01, 0.5, 'lin'], [0.45, 0.0001]] });
  return 0.6;
}

// The unibeam: the chest reactor spinning up, then the beam for a second.
function unibeamRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.35, 0.55);
  tone(ac, out, t, t + 0.28, { type: 'triangle', freq: [[0, 300], [0.22, 1400]], gain: [[0, 0.0001], [0.2, 0.12, 'lin'], [0.26, 0.0001]] });
  const at = t + 0.2;
  for (const [type, hz, lvl] of [['sawtooth', 110, 0.16], ['sawtooth', 165, 0.1], ['square', 55, 0.12]]) {
    tone(ac, out, at, at + 1.3, {
      type,
      freq: [[0, hz * 1.4], [0.15, hz], [1.1, hz * 0.8]],
      filter: { type: 'lowpass', freq: 1800 },
      gain: [[0, 0.0001], [0.04, lvl, 'lin'], [0.95, lvl * 0.8, 'lin'], [1.25, 0.0001]],
    });
  }
  burst(ac, out, at, at + 1.3, { len: 2, filter: { type: 'bandpass', q: 0.7, freq: [[0, 2400], [1.1, 900]] }, gain: [[0, 0.0001], [0.03, 0.3, 'lin'], [0.95, 0.22, 'lin'], [1.25, 0.0001]] });
  return 1.5;
}

// Glass going: a bright crack, then shards ringing as they fall.
function shatterRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.3, 0.5);
  burst(ac, out, t, t + 0.2, { len: 0.4, filter: { type: 'highpass', freq: 2500 }, gain: [[0, 0.0001], [0.003, 0.5, 'lin'], [0.18, 0.0001]] });
  for (let i = 0; i < 9; i++) {
    const at = t + 0.03 + Math.random() * 0.45;
    tone(ac, out, at, at + 0.35, {
      type: 'sine',
      freq: 3000 + Math.random() * 4500,
      gain: [[0, 0.0001], [0.002, 0.05 + Math.random() * 0.05, 'lin'], [0.12 + Math.random() * 0.2, 0.0001]],
    });
  }
  return 0.6;
}

// Two quick high chirps: something is charging up.
function warnRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  for (const k of [0, 0.11]) {
    tone(ac, dest, t + k, t + k + 0.08, { type: 'square', freq: 1760, filter: { type: 'lowpass', freq: 4000 }, gain: [[0, 0.0001], [0.005, 0.05, 'lin'], [0.07, 0.0001]] });
  }
  return 0.2;
}

// A bow coming to full draw: the limbs and string creaking under load.
function creakRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.08, 0.35);
  const { gain } = burst(ac, out, t, t + 0.72, {
    color: 'brown',
    filter: { type: 'bandpass', q: 9, freq: [[0, 260], [0.6, 520]] },
    gain: [[0, 0.0001], [0.12, 0.5, 'lin'], [0.55, 0.32, 'lin'], [0.7, 0.0001]],
  });
  // the creak's grain: a slow tremolo
  lfo(ac, gain.gain, t, t + 0.72, 23, 0.18);
  return 0.72;
}

// An arrow into a straw boss: a dull thud with a rustle on top.
function thunkRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.12, 0.6);
  tone(ac, out, t, t + 0.16, { freq: [[0, 150], [0.09, 70]], gain: [[0, 0.0001], [0.002, 0.6, 'lin'], [0.14, 0.0001]] });
  burst(ac, out, t, t + 0.14, { filter: { type: 'bandpass', freq: 2400, q: 0.8 }, gain: [[0, 0.0001], [0.004, 0.28, 'lin'], [0.12, 0.0001]] });
  return 0.18;
}

// ── the Minecraft tribute’s blocks (minecraft/sounds.js) ──
// A block broken: a dry crunch, a few grains of noise through a falling
// band, the gravel in it.
function crunchRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.08, 0.7);
  for (let i = 0; i < 4; i++) {
    const at = t + i * 0.035 + Math.random() * 0.015;
    burst(ac, out, at, at + 0.09, {
      offset: Math.random() * 0.5,
      filter: { type: 'bandpass', freq: 1400 - i * 220, q: 1.4 },
      gain: [[0, 0.0001], [0.003, 0.5 - i * 0.08, 'lin'], [0.07, 0.0001]],
    });
  }
  return 0.25;
}

// Into the water: a rush of noise under a lowpass opening and closing, and
// a bubble rising.
function splashRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.15, 0.6);
  burst(ac, out, t, t + 0.6, { filter: { type: 'lowpass', freq: [[0, 600], [0.08, 3200], [0.5, 400]] }, gain: [[0, 0.0001], [0.03, 0.5, 'lin'], [0.55, 0.0001]] });
  tone(ac, out, t + 0.05, t + 0.22, { type: 'sine', freq: [[0, 320], [0.12, 760]], gain: [[0, 0.0001], [0.01, 0.12, 'lin'], [0.14, 0.0001]] });
  return 0.6;
}

// Hurt: a short low grunt, a square falling a fifth.
function oofRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.05, 0.5);
  tone(ac, out, t, t + 0.2, { type: 'square', freq: [[0, 220], [0.16, 147]], filter: { type: 'lowpass', freq: 900 }, gain: [[0, 0.0001], [0.01, 0.35, 'lin'], [0.18, 0.0001]] });
  return 0.2;
}

export const repulse = every(75, repulseRaw);
export const blast = every(90, blastRaw);
export const unibeam = once('unibeam', unibeamRaw);
export const warn = every(300, warnRaw);
export const shatter = once('shatter', shatterRaw);
export const creak = once('creak', creakRaw);
export const thunk = every(60, thunkRaw);
export const crunch = every(50, crunchRaw);
export const splash = once('splash', splashRaw);
export const oof = every(200, oofRaw);

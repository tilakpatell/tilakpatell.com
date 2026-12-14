// The small cues (src/lib/sfx.js names them all): a mission's stinger, the
// radio's crackle, a camera's shutter, and a thing knocked (`thud`), placed
// round the listener. All original.

import { audioContext, output } from '../audio';
import { bus, env, noiseSource, once, ready } from './core';

// ── a mission's stinger: two low brass notes, the second a fourth up, over a
// timpani thud (the Invincible world: an episode starts, or ends) ──
function stingerRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.4, 0.8);
  const timp = ac.createOscillator();
  env(timp.frequency, t, [[0, 92], [0.35, 70]]);
  const timpG = ac.createGain();
  env(timpG.gain, t, [[0, 0.0001], [0.008, 0.6, 'lin'], [1.1, 0.0001]]);
  timp.connect(timpG).connect(out);
  timp.start(t);
  timp.stop(t + 1.2);
  for (const [at, hz, len] of [[t, 87.31, 0.42], [t + 0.38, 116.54, 1.3]]) {
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 1.1;
    env(f.frequency, at, [[0, 300], [0.25, 1800], [len, 400]]);
    const g = ac.createGain();
    env(g.gain, at, [[0, 0.0001], [0.06, 0.3, 'lin'], [len * 0.7, 0.26, 'lin'], [len, 0.0001]]);
    f.connect(g).connect(out);
    for (const det of [-7, 0, 7]) {
      const o = ac.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz;
      o.detune.value = det;
      o.connect(f);
      o.start(at);
      o.stop(at + len + 0.05);
    }
  }
  return 1.8;
}
// ── the radio's crackle before a call: a few bursts of band-passed static,
// then a short tone ──
function crackleRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.1, 0.5);
  let at = t;
  for (let i = 0; i < 4; i++) {
    const len = 0.04 + Math.random() * 0.08;
    const n = noiseSource(ac, 'white', 1);
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1400 + Math.random() * 1200;
    f.Q.value = 2.5;
    const g = ac.createGain();
    env(g.gain, at, [[0, 0.0001], [0.004, 0.35, 'lin'], [len, 0.0001]]);
    n.connect(f).connect(g).connect(out);
    n.start(at);
    n.stop(at + len + 0.01);
    at += len + 0.03 + Math.random() * 0.06;
  }
  const o = ac.createOscillator();
  o.frequency.value = 1760;
  const og = ac.createGain();
  env(og.gain, at, [[0, 0.0001], [0.005, 0.18, 'lin'], [0.12, 0.0001]]);
  o.connect(og).connect(out);
  o.start(at);
  o.stop(at + 0.15);
  return at + 0.15 - t;
}
// ── a camera's shutter: a click, the blades, a second click ──
function shutterRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.05, 0.6);
  for (const [at, hz, lvl] of [[t, 3200, 0.5], [t + 0.07, 2100, 0.35]]) {
    const n = noiseSource(ac, 'white', 1);
    const f = ac.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = hz;
    const g = ac.createGain();
    env(g.gain, at, [[0, 0.0001], [0.002, lvl, 'lin'], [0.03, 0.0001]]);
    n.connect(f).connect(g).connect(out);
    n.start(at);
    n.stop(at + 0.04);
  }
  const w = noiseSource(ac, 'white', 1);
  const wf = ac.createBiquadFilter();
  wf.type = 'bandpass';
  wf.frequency.value = 900;
  wf.Q.value = 4;
  const wg = ac.createGain();
  env(wg.gain, t + 0.01, [[0, 0.0001], [0.01, 0.12, 'lin'], [0.06, 0.0001]]);
  w.connect(wf).connect(wg).connect(out);
  w.start(t + 0.01);
  w.stop(t + 0.08);
  return 0.15;
}

// ── a thing knocked: a knock scaled by how hard (lib/impact.js’s gain, taken
// as given) and placed round the listener, so a crate behind you is behind
// you. The room is turned into the listener’s own frame here, rather than
// moving the context’s one listener, which other sounds share. False when
// there’s no sound to make (sound off, or before the first gesture). ──
const PLACED = { panningModel: 'equalpower', distanceModel: 'linear', maxDistance: 60 };

// `at` relative to the listener, as x right, y up, z behind
function heardFrom(at, { position, forward, up = [0, 1, 0] }) {
  const d = [0, 1, 2].map((i) => at[i] - position[i]);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const f = forward.map((a) => a / (Math.hypot(...forward) || 1));
  const r = cross(f, up);
  const rl = Math.hypot(...r);
  // (looking straight up or down: no right to speak of)
  if (!(rl > 1e-6)) return d;
  const right = r.map((a) => a / rl);
  return [dot(d, right), dot(d, cross(right, f)), -dot(d, f)];
}

export function thud({ gain, pitch = 1, at = null, listener = null, context = audioContext, destination = output } = {}) {
  const ac = context();
  const dest = ac ? destination() : null;
  if (!ac || !dest || !(gain > 0)) return false;
  const t = ac.currentTime + 0.005;
  let out = dest;
  if (at && listener) {
    const p = ac.createPanner();
    Object.assign(p, PLACED);
    const [x, y, z] = heardFrom(at, listener);
    if (p.positionX) [p.positionX.value, p.positionY.value, p.positionZ.value] = [x, y, z];
    else p.setPosition?.(x, y, z);
    p.connect(dest);
    out = p;
  }
  // the knock: noise through a band, sharp in and quickly gone
  const n = noiseSource(ac, 'white', 1);
  const band = ac.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 1800 * pitch;
  band.Q.value = 1.2;
  const ng = ac.createGain();
  env(ng.gain, t, [[0, 0.0001], [0.004, 0.3 * gain, 'lin'], [0.09, 0.0001]]);
  n.connect(band).connect(ng).connect(out);
  n.start(t, Math.random() * 0.5);
  n.stop(t + 0.1);
  // the body: a low sine falling to half
  const o = ac.createOscillator();
  o.type = 'sine';
  env(o.frequency, t, [[0, 90 * pitch], [0.12, 45 * pitch]]);
  const og = ac.createGain();
  env(og.gain, t, [[0, 0.0001], [0.01, 0.18 * gain, 'lin'], [0.12, 0.0001]]);
  o.connect(og).connect(out);
  o.start(t);
  o.stop(t + 0.15);
  return true;
}

export const stinger = once('stinger', stingerRaw);
export const crackle = once('crackle', crackleRaw);
export const shutter = once('shutter', shutterRaw);

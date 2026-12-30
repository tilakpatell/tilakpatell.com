// The small cues (src/lib/sfx.js names them all): a mission's stinger, the
// radio's crackle, a camera's shutter, and a thing knocked (`thud`), placed
// round the listener. All original.

import { audioContext, output } from '../audio';
import { biquad, burst, bus, gainEnv, once, ready, tone } from './core';

// ── a mission's stinger: two low brass notes, the second a fourth up, over a
// timpani thud (the Invincible world: an episode starts, or ends) ──
function stingerRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.4, 0.8);
  tone(ac, out, t, t + 1.2, { freq: [[0, 92], [0.35, 70]], gain: [[0, 0.0001], [0.008, 0.6, 'lin'], [1.1, 0.0001]] });
  for (const [at, freq, len] of [[t, 87.31, 0.42], [t + 0.38, 116.54, 1.3]]) {
    const f = biquad(ac, at, { type: 'lowpass', q: 1.1, freq: [[0, 300], [0.25, 1800], [len, 400]] });
    f.connect(gainEnv(ac, at, [[0, 0.0001], [0.06, 0.3, 'lin'], [len * 0.7, 0.26, 'lin'], [len, 0.0001]])).connect(out);
    for (const detune of [-7, 0, 7]) tone(ac, f, at, at + len + 0.05, { type: 'sawtooth', freq, detune });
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
    burst(ac, out, at, at + len + 0.01, { filter: { type: 'bandpass', freq: 1400 + Math.random() * 1200, q: 2.5 }, gain: [[0, 0.0001], [0.004, 0.35, 'lin'], [len, 0.0001]] });
    at += len + 0.03 + Math.random() * 0.06;
  }
  tone(ac, out, at, at + 0.15, { freq: 1760, gain: [[0, 0.0001], [0.005, 0.18, 'lin'], [0.12, 0.0001]] });
  return at + 0.15 - t;
}
// ── a camera's shutter: a click, the blades, a second click ──
function shutterRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.05, 0.6);
  for (const [at, freq, lvl] of [[t, 3200, 0.5], [t + 0.07, 2100, 0.35]]) {
    burst(ac, out, at, at + 0.04, { filter: { type: 'highpass', freq }, gain: [[0, 0.0001], [0.002, lvl, 'lin'], [0.03, 0.0001]] });
  }
  burst(ac, out, t + 0.01, t + 0.08, { filter: { type: 'bandpass', freq: 900, q: 4 }, gain: [[0, 0.0001], [0.01, 0.12, 'lin'], [0.06, 0.0001]] });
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
  const dx = at[0] - position[0];
  const dy = at[1] - position[1];
  const dz = at[2] - position[2];
  const fl = Math.sqrt(forward[0] * forward[0] + forward[1] * forward[1] + forward[2] * forward[2]) || 1;
  const fx = forward[0] / fl;
  const fy = forward[1] / fl;
  const fz = forward[2] / fl;
  const cx = fy * up[2] - fz * up[1];
  const cy = fz * up[0] - fx * up[2];
  const cz = fx * up[1] - fy * up[0];
  const rl = Math.sqrt(cx * cx + cy * cy + cz * cz);
  // (looking straight up or down: no right to speak of)
  if (!(rl > 1e-6)) return [dx, dy, dz];
  const rx = cx / rl;
  const ry = cy / rl;
  const rz = cz / rl;
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;
  return [dx * rx + dy * ry + dz * rz, dx * ux + dy * uy + dz * uz, -(dx * fx + dy * fy + dz * fz)];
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
  burst(ac, out, t, t + 0.1, { offset: Math.random() * 0.5, filter: { type: 'bandpass', freq: 1800 * pitch, q: 1.2 }, gain: [[0, 0.0001], [0.004, 0.3 * gain, 'lin'], [0.09, 0.0001]] });
  // the body: a low sine falling to half
  tone(ac, out, t, t + 0.15, { type: 'sine', freq: [[0, 90 * pitch], [0.12, 45 * pitch]], gain: [[0, 0.0001], [0.01, 0.18 * gain, 'lin'], [0.12, 0.0001]] });
  return true;
}

export const stinger = once('stinger', stingerRaw);
export const crackle = once('crackle', crackleRaw);
export const shutter = once('shutter', shutterRaw);

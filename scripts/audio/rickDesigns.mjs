// Rick's sounds, designed: each a function of a seed that gives its two
// channels, made from ./synth.mjs's parts and nothing recorded. Pure, so the
// same seed is the same file. scripts/rick-sounds.mjs writes them out.
//
// What each is built from, so it reads as a thing and not a beep:
//   the gun: a coil charging and letting go (a fed-back comb on a swept
//     tone), a wet spit of filtered noise, a thump under it, drops after it
//   a portal opening: a splat, then a swirl of noise turning round the head
//     faster as it widens, over a bed of low tones that beat against each other
//   a portal held: that swirl and bed at rest, with the fluid's own bubbles
//   a portal closing: the swirl wound up and pulled down into a snap
//   going through: the swirl rushing past both ears and a drop in the stomach
//   a step: a heel, then the sole, on a hard floor; grit under the shoe on soft ground
//   a hit: a body's thud, the slap of it and cloth
//
//   DESIGNS → { name: { seconds, make(seed) → [left, right], loop? } }
//   HOLD → the held portal's loop: its period, and how many are written

import { RATE, biquad, buffer, comb, decay, ends, expo, level, mix, noise, periodic, rng, room, sine, swell } from './synth.mjs';

const TAU = Math.PI * 2;
export const HOLD = Object.freeze({ period: 4, periods: 3 });

const both = (mono) => [mono, Float32Array.from(mono)];
// (one sound turning round the head: its level in each ear a quarter turn apart)
function turn(x, rateAt, depth = 0.6, phase = 0) {
  const left = new Float32Array(x.length);
  const right = new Float32Array(x.length);
  let p = phase;
  for (let i = 0; i < x.length; i++) {
    left[i] = x[i] * (1 - depth * (0.5 + 0.5 * Math.sin(p)));
    right[i] = x[i] * (1 - depth * (0.5 + 0.5 * Math.sin(p + Math.PI * 0.6)));
    p += (TAU * rateAt(i / RATE)) / RATE;
  }
  return [left, right];
}
const add = (a, b, gain = 1) => [mix(a[0], b[0], 0, gain), mix(a[1], b[1], 0, gain)];
const wet = (pair, rand, opts) => pair.map((c) => room(c, rand, opts));
const finish = (pair, peak) => level(pair.map((c) => ends(c)), peak);

// the fluid's bubbles: short tones that rise as each one bursts
function bubbles(n, rand, count, { low = 320, high = 1400, from = 0, to = 1 } = {}) {
  const out = new Float32Array(n);
  for (let k = 0; k < count; k++) {
    const at = (from + rand() * (to - from)) * (n / RATE);
    const f = expo(low, high, rand());
    const len = 0.03 + rand() * 0.05;
    const blip = sine(Math.round(len * RATE), (t) => f * (1 + (1.6 * t) / len), (t) => Math.sin((Math.PI * t) / len) ** 2 * (0.4 + rand() * 0.2));
    const start = Math.round(at * RATE);
    for (let i = 0; i < blip.length; i++) out[(start + i) % n] += blip[i];
  }
  return out;
}

// the low tones a portal stands on: unlike pitches a quarter of a hertz apart
// in the right places, so they beat slowly and the loop closes on itself
const BED = [55, 82.5, 110.25, 138.5, 233.25];
function bed(n, glideAt = () => 1, ampAt = () => 1) {
  const out = new Float32Array(n);
  BED.forEach((f, k) => mix(out, sine(n, (t) => f * glideAt(t), (t) => (ampAt(t) * 0.3) / (1 + k * 0.5), k * 1.3)));
  return out;
}

function gun(seed) {
  const rand = rng(seed);
  const n = Math.round(0.5 * RATE);
  const top = 2300 + rand() * 500;
  const charge = 0.045 + rand() * 0.015;
  // the coil: up fast, then let go, its pitch shaken by a second tone that dies away
  const wobble = sine(n, () => 61 + rand() * 0.01, (t) => decay(t, 0.09));
  let k = 0;
  const coil = sine(
    n,
    (t) => (t < charge ? expo(220, top, t / charge) : expo(top, 130, (t - charge) / 0.24)) * (1 + 0.22 * wobble[k++]),
    (t) => swell(t, 0.004, 0.11),
  );
  const rung = comb(coil, (t) => expo(0.0011, 0.0034, t / 0.3), 0.62);
  // the spit: noise through a band that falls, wet with a short echo of itself
  const spit = comb(biquad(noise(n, rand), 'band', (t) => expo(3400, 520, t / 0.22), 2.6), () => 0.0019, 0.5);
  for (let i = 0; i < n; i++) spit[i] *= swell(i / RATE - charge * 0.6, 0.006, 0.07);
  const thump = sine(n, (t) => expo(105, 42, t / 0.12), (t) => swell(t - charge * 0.5, 0.005, 0.06));
  const out = buffer(0.5);
  mix(out, rung, 0, 0.5);
  mix(out, spit, 0, 0.9);
  mix(out, thump, 0, 0.9);
  mix(out, bubbles(n, rand, 5, { from: 0.25, to: 0.85 }), 0, 0.16);
  for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * 1.6);
  return finish(wet(both(out), rand, { size: 0.6, wet: 0.16, tail: 0.25 }));
}

// the swirl: two bands of noise, flanged, turning round the head
function swirl(n, rand, { lowAt, highAt, rateAt, flangeAt, phase = 0, loopOf = 0 }) {
  const raw = noise(loopOf || n, rand);
  const src = loopOf ? Float32Array.from({ length: n }, (_, i) => raw[i % loopOf]) : raw;
  const a = biquad(src, 'band', lowAt, 1.4);
  const b = biquad(src, 'band', highAt, 2.2);
  const sum = new Float32Array(n);
  for (let i = 0; i < n; i++) sum[i] = a[i] + b[i] * 0.7;
  return turn(comb(sum, flangeAt, 0.68), rateAt, 0.7, phase);
}

function open(seed) {
  const rand = rng(seed);
  const seconds = 1.6;
  const n = Math.round(seconds * RATE);
  const widen = (t) => Math.min(1, t / 0.9);
  const pair = swirl(n, rand, {
    lowAt: (t) => expo(180, 620, widen(t)),
    highAt: (t) => expo(520, 2100, widen(t)),
    rateAt: (t) => expo(1.2, 6.5, widen(t)) * (t > 0.9 ? expo(1, 0.31, (t - 0.9) / 0.7) : 1),
    flangeAt: (t) => 0.0042 - 0.002 * widen(t) + 0.0008 * Math.sin(TAU * 0.9 * t),
  });
  const env = (t) => swell(t, 0.5, 2.2) * (0.55 + 0.45 * decay(t - 0.5, 0.5));
  for (const c of pair) for (let i = 0; i < n; i++) c[i] *= env(i / RATE) * 0.8;
  const tones = bed(n, (t) => expo(0.72, 1, widen(t)), (t) => swell(t, 0.6, 6));
  // the splat it opens with: a slap of low noise and a drop
  const slap = biquad(noise(Math.round(0.12 * RATE), rand), 'low', (t) => expo(1500, 260, t / 0.1), 1);
  for (let i = 0; i < slap.length; i++) slap[i] *= swell(i / RATE, 0.004, 0.03);
  const drop = sine(Math.round(0.2 * RATE), (t) => expo(150, 48, t / 0.16), (t) => swell(t, 0.006, 0.07));
  const mono = buffer(seconds);
  mix(mono, tones, 0, 0.55);
  mix(mono, slap, 0, 1.1);
  mix(mono, drop, 0, 1);
  mix(mono, bubbles(n, rand, 14, { from: 0.15, to: 0.95 }), 0, 0.12);
  return finish(wet(add(pair, both(mono)), rand, { size: 1, wet: 0.18, tail: 0.3 }));
}

function hold(seed) {
  const period = Math.round(HOLD.period * RATE);
  const make = (side) => (n) => {
    const rand = rng(seed);
    const pair = swirl(n, rand, {
      lowAt: (t) => 620 + 90 * Math.sin(TAU * 0.25 * t),
      highAt: (t) => 2100 + 320 * Math.sin(TAU * 0.5 * t + 1),
      rateAt: () => 2,
      flangeAt: (t) => 0.0022 + 0.0008 * Math.sin(TAU * 0.75 * t),
      loopOf: period,
    });
    const out = pair[side];
    for (let i = 0; i < n; i++) out[i] *= 0.44;
    const tones = bed(n, () => 1, (t) => 0.9 + 0.1 * Math.sin(TAU * 0.5 * t));
    mix(out, tones, 0, 0.3);
    const pops = bubbles(period, rng(seed + 7), 26);
    for (let i = 0; i < n; i++) out[i] += pops[i % period] * 0.1;
    return out;
  };
  const one = [periodic(period, make(0)), periodic(period, make(1))];
  const [l, r] = level(one, 0.7);
  // (three periods written, the middle one played: the encoder's padding never lands in it)
  const thrice = (c) => {
    const out = new Float32Array(period * HOLD.periods);
    for (let k = 0; k < HOLD.periods; k++) out.set(c, k * period);
    return out;
  };
  return [thrice(l), thrice(r)];
}

function close(seed) {
  const rand = rng(seed);
  const seconds = 0.75;
  const n = Math.round(seconds * RATE);
  const pull = (t) => Math.min(1, t / 0.5);
  const pair = swirl(n, rand, {
    lowAt: (t) => expo(620, 130, pull(t)),
    highAt: (t) => expo(2100, 300, pull(t)),
    rateAt: (t) => expo(2, 26, pull(t)),
    flangeAt: (t) => expo(0.0022, 0.0062, pull(t)),
  });
  for (const c of pair) for (let i = 0; i < n; i++) c[i] *= (1 - pull(i / RATE) ** 2) * 0.8;
  const mono = buffer(seconds);
  mix(mono, bed(n, (t) => expo(1, 0.36, pull(t)), (t) => 1 - pull(t) ** 1.5), 0, 0.5);
  // the last of it sucked in, and the snap as the edges meet
  const suck = biquad(noise(Math.round(0.14 * RATE), rand), 'high', (t) => expo(700, 5200, t / 0.12), 1.2);
  for (let i = 0; i < suck.length; i++) suck[i] *= (i / suck.length) ** 2.5;
  mix(mono, suck, 0.38, 0.5);
  const snap = biquad(noise(Math.round(0.03 * RATE), rand), 'band', () => 2400, 1.1);
  for (let i = 0; i < snap.length; i++) snap[i] *= decay(i / RATE, 0.005);
  mix(mono, snap, 0.52, 1.3);
  mix(mono, sine(Math.round(0.14 * RATE), (t) => expo(120, 46, t / 0.1), (t) => swell(t, 0.003, 0.04)), 0.52, 1.1);
  return finish(wet(add(pair, both(mono)), rand, { size: 0.8, wet: 0.2, tail: 0.3 }));
}

function through(seed) {
  const rand = rng(seed);
  const seconds = 1;
  const n = Math.round(seconds * RATE);
  const arc = (t) => Math.sin(Math.PI * Math.min(1, t / 0.9));
  const pair = swirl(n, rand, {
    lowAt: (t) => expo(240, 1500, arc(t)),
    highAt: (t) => expo(700, 4200, arc(t)),
    rateAt: (t) => 3 + 9 * arc(t),
    flangeAt: (t) => expo(0.005, 0.0012, arc(t)),
  });
  for (const c of pair) for (let i = 0; i < n; i++) c[i] *= arc(i / RATE) ** 1.5;
  const mono = buffer(seconds);
  // the stomach's drop as the far side takes hold, and the fluid gargling past
  mix(mono, sine(n, (t) => expo(140, 38, t / 0.8), (t) => arc(t) ** 2), 0, 0.8);
  const gargle = sine(n, () => 27, () => 1);
  let k = 0;
  mix(mono, sine(n, (t) => expo(190, 420, arc(t)) * (1 + 0.35 * gargle[k++]), (t) => arc(t) ** 2 * 0.5), 0, 0.4);
  mix(mono, bubbles(n, rand, 12, { from: 0.2, to: 0.8 }), 0, 0.14);
  return finish(wet(add(pair, both(mono)), rand, { size: 1.1, wet: 0.2, tail: 0.3 }));
}

const stepHard = (seed) => {
  const rand = rng(seed);
  const out = buffer(0.2);
  const heel = biquad(noise(Math.round(0.02 * RATE), rand), 'band', () => 1500 + rand() * 600, 1.6);
  for (let i = 0; i < heel.length; i++) heel[i] *= decay(i / RATE, 0.004);
  mix(out, heel, 0, 1);
  mix(out, sine(Math.round(0.07 * RATE), (t) => expo(125 + rand() * 20, 70, t / 0.05), (t) => swell(t, 0.002, 0.018)), 0, 0.9);
  // the sole coming down after it
  const sole = biquad(noise(Math.round(0.07 * RATE), rand), 'band', () => 700 + rand() * 300, 0.9);
  for (let i = 0; i < sole.length; i++) sole[i] *= swell(i / RATE, 0.01, 0.018);
  mix(out, sole, 0.055 + rand() * 0.02, 0.45);
  return finish(wet(both(out), rand, { size: 0.5, wet: 0.14, tail: 0.15 }), 0.8);
};

const stepSoft = (seed) => {
  const rand = rng(seed);
  const out = buffer(0.22);
  // grit: a handful of grains crushed one after another
  const grains = 7 + Math.floor(rand() * 5);
  for (let g = 0; g < grains; g++) {
    const grain = biquad(noise(Math.round((0.004 + rand() * 0.01) * RATE), rand), 'high', () => 1400 + rand() * 2600, 0.8);
    for (let i = 0; i < grain.length; i++) grain[i] *= decay(i / RATE, 0.003);
    mix(out, grain, rand() * 0.1, 0.3 + rand() * 0.5);
  }
  const body = biquad(noise(Math.round(0.1 * RATE), rand), 'low', () => 420 + rand() * 120, 0.8);
  for (let i = 0; i < body.length; i++) body[i] *= swell(i / RATE, 0.012, 0.03);
  mix(out, body, 0, 0.9);
  mix(out, sine(Math.round(0.07 * RATE), (t) => expo(92, 58, t / 0.05), (t) => swell(t, 0.004, 0.02)), 0, 0.7);
  return finish(both(out), 0.75);
};

const hit = (seed) => {
  const rand = rng(seed);
  const out = buffer(0.32);
  mix(out, sine(Math.round(0.16 * RATE), (t) => expo(150 + rand() * 30, 52, t / 0.09), (t) => swell(t, 0.003, 0.05)), 0, 1.2);
  const slap = biquad(noise(Math.round(0.06 * RATE), rand), 'low', (t) => expo(1800, 380, t / 0.05), 0.9);
  for (let i = 0; i < slap.length; i++) slap[i] *= decay(i / RATE, 0.014);
  mix(out, slap, 0, 1);
  const cloth = biquad(noise(Math.round(0.16 * RATE), rand), 'band', () => 2300 + rand() * 900, 0.7);
  for (let i = 0; i < cloth.length; i++) cloth[i] *= swell(i / RATE, 0.03, 0.04) * (0.6 + 0.4 * rand());
  mix(out, cloth, 0.02, 0.22);
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 1.4);
  return finish(wet(both(out), rand, { size: 0.5, wet: 0.14, tail: 0.15 }));
};

const many = (name, count, make, seconds, seed) => Object.fromEntries(Array.from({ length: count }, (_, k) => [`${name}-${k + 1}`, { seconds, make: () => make(seed + k * 101) }]));

export const DESIGNS = Object.freeze({
  ...many('gun', 3, gun, 0.75, 137),
  'portal-open': { seconds: 1.9, make: () => open(1371) },
  'portal-hold': { seconds: HOLD.period * HOLD.periods, make: () => hold(1372), loop: true },
  'portal-close': { seconds: 1.05, make: () => close(1373) },
  'portal-through': { seconds: 1.3, make: () => through(1374) },
  ...many('step-hard', 4, stepHard, 0.35, 2100),
  ...many('step-soft', 4, stepSoft, 0.22, 2200),
  ...many('hit', 3, hit, 0.47, 2300),
});

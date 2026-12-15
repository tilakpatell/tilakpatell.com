// The ships' designed engine layers, by class: what plays under each ship's
// own recording (public/audio/engines/README.md), and what a ship with no
// recording of its own goes past with. Each is a match, labelled as one: made
// from what that class of engine is, not cut from any recording. Rendered by
// scripts/ship-sounds.mjs with the Rick lane's parts (./synth.mjs).
//
// The classes (universe/sounds.js's ENGINES and PASSES name them):
//   fighter    a starfighter's howl: a narrow band of roar high up, over a
//              hard low hum, fluttering a little (the X-wing's, a Y-wing's)
//   freighter  a freighter's rumble: deep beating tones under a wide low roar
//              (the Falcon's, a hauler's)
//   saucer     a small saucer's whine: a pure tone and its octaves, wobbling
//              slowly, a fine hiss over it (Rick's cruiser, a Gromflomite's)
//   ground     a big engine's idle: a V8's firing pulses and its exhaust
//              (the RV's, the cars and vans of Albuquerque)
//   capital    a capital ship's drone: a sub-bass hum and its slow throb under
//              a dark, wide roar, felt more than heard (the Star Destroyer's)
// Each has four:
//   <class>-body   a loop: the engine at rest to cruising, its low end and body
//   <class>-burn   a loop: the afterburner, what the boost adds
//   <class>-retro  a loop: the retro thrusters, braking
//   <class>-pass   once: one going past you, its pitch falling as it passes
//
//   LOOP → { period, periods }: a loop's seconds, and how many are written
//     (three, the middle one played: the encoder's padding never lands in it)
//   DESIGNS → { name: { seconds, make() → [mono], loop? } }

import { RATE, biquad, ends, level, noise, periodic, rng, sine } from './synth.mjs';

const TAU = Math.PI * 2;
export const LOOP = Object.freeze({ period: 2, periods: 3 });
const PERIOD = Math.round(LOOP.period * RATE);
// (a whole number of turns in a period, so a tone or a wobble meets itself at the join)
const snap = (f) => Math.max(1, Math.round(f * LOOP.period)) / LOOP.period;

// what repeats every period: noise and a firing's pattern, tiled
const tile = (src, n) => {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = src[i % src.length];
  return out;
};
const add = (into, from, gain = 1) => {
  for (let i = 0; i < into.length; i++) into[i] += from[i] * gain;
  return into;
};
const scale = (x, at) => {
  for (let i = 0; i < x.length; i++) x[i] *= at(i / RATE);
  return x;
};
// a tone held, or wobbling `wob` of itself `rate` times a second, snapped to the loop
const held = (n, f, amp, wob = 0, rate = 0.5, phase = 0) => {
  const fs = snap(f);
  const rs = snap(rate);
  return sine(n, (t) => fs * (1 + wob * Math.sin(TAU * rs * t + phase)), () => amp);
};
// a flutter in its level: 1 − depth … 1, `rate` times a second
const flutter = (rate, depth) => {
  const rs = snap(rate);
  return (t) => 1 - depth * (0.5 + 0.5 * Math.sin(TAU * rs * t));
};

// A loop: `build(n, hiss)` makes n samples from `hiss`, white noise that
// repeats every period; the second of two turns is kept (periodic), so every
// filter has heard what comes before the join
function loop(seed, build, peak = 0.7) {
  const base = noise(PERIOD, rng(seed));
  const one = periodic(PERIOD, (n) => build(n, tile(base, n)));
  const [l] = level([one], peak);
  const out = new Float32Array(PERIOD * LOOP.periods);
  for (let k = 0; k < LOOP.periods; k++) out.set(l, k * PERIOD);
  return [out];
}

// the four classes' layers --------------------------------------------------

const BODY = {
  fighter: (n, hiss) => {
    const out = biquad(hiss, 'band', () => 1150, 4);
    add(out, biquad(hiss, 'band', () => 2600, 6), 0.5);
    add(out, held(n, 140, 0.16, 0.004, 0.5));
    add(out, held(n, 280, 0.09, 0.004, 0.5, 1));
    add(out, held(n, 420, 0.05, 0.003, 1));
    return scale(out, flutter(6, 0.12));
  },
  freighter: (n, hiss) => {
    const out = biquad(biquad(hiss, 'low', () => 230, 0.9), 'low', () => 260, 0.7);
    add(out, held(n, 48, 0.32));
    add(out, held(n, 49.5, 0.22)); // (beating against the 48: the rumble's slow throb)
    add(out, held(n, 72, 0.16, 0.002, 0.5));
    add(out, held(n, 96, 0.08));
    add(out, biquad(hiss, 'band', () => 700, 1.5), 0.12);
    return out;
  },
  saucer: (n, hiss) => {
    const out = held(n, 440, 0.34, 0.008, 0.5);
    add(out, held(n, 880, 0.13, 0.008, 0.5));
    add(out, held(n, 1320, 0.05, 0.008, 0.5));
    scale(out, flutter(1.5, 0.35)); // (the wobble: a saucer's slow wub)
    return add(out, biquad(hiss, 'band', () => 3000, 8), 0.06);
  },
  ground: (n, hiss) => firing(n, hiss, { rate: 40, bright: 900, body: 0.4 }),
  capital: (n, hiss) => {
    const out = biquad(biquad(hiss, 'low', () => 140, 0.8), 'low', () => 160, 0.7);
    add(out, held(n, 31, 0.36));
    add(out, held(n, 31.5, 0.28)); // (a slow throb, half a beat a second)
    add(out, held(n, 62, 0.18));
    add(out, held(n, 93, 0.08, 0.002, 0.5));
    return add(out, biquad(hiss, 'band', () => 320, 2), 0.1);
  },
};

const BURN = {
  fighter: (n, hiss) => {
    const out = biquad(hiss, 'low', () => 5200, 0.7);
    add(out, biquad(hiss, 'band', () => 1800, 2), 1.2);
    add(out, held(n, 330, 0.1, 0.01, 3));
    add(out, held(n, 660, 0.05, 0.01, 3));
    return scale(out, flutter(9, 0.15));
  },
  freighter: (n, hiss) => {
    const out = biquad(hiss, 'band', () => 450, 1.2);
    add(out, biquad(hiss, 'low', () => 1500, 0.7), 0.6);
    add(out, held(n, 96, 0.25));
    add(out, held(n, 144, 0.12, 0.003, 0.5));
    return scale(out, flutter(4, 0.1));
  },
  saucer: (n, hiss) => {
    const out = held(n, 660, 0.3, 0.012, 7);
    add(out, held(n, 990, 0.12, 0.012, 7));
    return add(out, biquad(hiss, 'band', () => 2000, 2), 0.25);
  },
  ground: (n, hiss) => firing(n, hiss, { rate: 75, bright: 2500, body: 0.25 }),
  capital: (n, hiss) => {
    const out = biquad(hiss, 'band', () => 220, 1);
    add(out, biquad(hiss, 'low', () => 700, 0.7), 0.5);
    add(out, held(n, 46, 0.3));
    add(out, held(n, 69, 0.14, 0.002, 0.5));
    return scale(out, flutter(2, 0.08));
  },
};

const RETRO = {
  fighter: (n, hiss) => scale(biquad(hiss, 'high', () => 2500, 0.7), flutter(12, 0.5)),
  freighter: (n, hiss) => {
    const out = biquad(hiss, 'high', () => 1800, 0.7);
    add(out, biquad(hiss, 'band', () => 400, 1.4), 0.8);
    return scale(out, flutter(8, 0.45));
  },
  saucer: (n, hiss) => scale(biquad(hiss, 'band', () => 3500, 3), flutter(10, 0.5)),
  ground: (n, hiss) => {
    // (air brakes: a steady hiss and the engine held low behind it)
    const out = biquad(hiss, 'high', () => 3000, 0.7);
    return add(out, firing(n, hiss, { rate: 32, bright: 600, body: 0.4 }), 0.35);
  },
  // (a capital ship's manoeuvring jets: a low hiss in slow puffs)
  capital: (n, hiss) => {
    const out = biquad(hiss, 'band', () => 900, 1.2);
    add(out, biquad(hiss, 'low', () => 300, 0.8), 0.6);
    return scale(out, flutter(3, 0.6));
  },
};

// A big engine's firing: a burst of low noise and a thud each stroke, `rate`
// a second, each a little off (the same pattern every period)
function firing(n, hiss, { rate, bright, body }) {
  const strokes = Math.round(rate * LOOP.period);
  const step = PERIOD / strokes;
  const rand = rng(Math.round(rate * 31));
  const pattern = new Float32Array(PERIOD);
  for (let k = 0; k < strokes; k++) {
    const at = Math.round(k * step + (rand() - 0.5) * step * 0.12);
    const hard = 0.75 + rand() * 0.25;
    for (let j = 0; j < step * 0.9; j++) {
      const i = (at + j + PERIOD) % PERIOD;
      pattern[i] += hard * Math.exp(-j / (RATE * 0.006));
    }
  }
  const strokesN = tile(pattern, n);
  const burst = new Float32Array(n);
  for (let i = 0; i < n; i++) burst[i] = hiss[i] * strokesN[i];
  const out = biquad(burst, 'low', () => bright, 0.8);
  add(out, held(n, rate, body));
  return add(out, held(n, rate * 2, body * 0.4));
}

// A pass: the class's body and burn, its pitch falling through the middle
// (the Doppler shift of something passing close at about a sixth of the
// speed of sound), louder as it nears, a rush of air with it
const PASS = Object.freeze({ seconds: 2.8, at: 1.1 });
function pass(cls, seed) {
  const n = Math.round(PASS.seconds * RATE);
  const rand = rng(seed);
  const shift = (t) => 1 + 0.16 * -Math.tanh((t - PASS.at) * 3.2);
  const near = (t) => 1 / (1 + ((t - PASS.at) * 2.6) ** 2);
  const hiss = noise(n, rand);
  const tones = {
    fighter: [[140, 0.2], [280, 0.12], [1150, 0.06]],
    freighter: [[55, 0.35], [82, 0.2], [110, 0.12]],
    saucer: [[440, 0.3], [880, 0.12], [1320, 0.05]],
    ground: [[60, 0.3], [120, 0.15], [180, 0.06]],
    capital: [[31, 0.4], [62, 0.2], [93, 0.08]],
  }[cls];
  const out = new Float32Array(n);
  for (const [f, a] of tones) add(out, sine(n, (t) => f * shift(t), () => a));
  const band = { fighter: 1800, freighter: 500, saucer: 2600, ground: 900, capital: 260 }[cls];
  add(out, biquad(hiss, 'band', (t) => band * shift(t), 1.5), 0.9);
  add(out, biquad(hiss, 'low', (t) => 1200 + 3000 * near(t), 0.7), 0.25);
  scale(out, near);
  return level([ends(out, 30, 300)], 0.85);
}

const CLASSES = ['fighter', 'freighter', 'saucer', 'ground', 'capital'];
const SEED = { fighter: 4100, freighter: 4200, saucer: 4300, ground: 4400, capital: 4500 };
export const DESIGNS = Object.freeze(
  Object.fromEntries(
    CLASSES.flatMap((cls) => [
      [`${cls}-body`, { seconds: LOOP.period * LOOP.periods, loop: true, make: () => loop(SEED[cls] + 1, BODY[cls]) }],
      [`${cls}-burn`, { seconds: LOOP.period * LOOP.periods, loop: true, make: () => loop(SEED[cls] + 2, BURN[cls]) }],
      [`${cls}-retro`, { seconds: LOOP.period * LOOP.periods, loop: true, make: () => loop(SEED[cls] + 3, RETRO[cls]) }],
      [`${cls}-pass`, { seconds: PASS.seconds, make: () => pass(cls, SEED[cls] + 4) }],
    ]),
  ),
);

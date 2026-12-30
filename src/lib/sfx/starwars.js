// The Star Wars sounds (src/lib/sfx.js names them all): the Death Star or a
// planet exploding, the superlaser, the jump to lightspeed, the crawl's fanfare,
// the two endings of the Battle of Yavin and the trench run. All original.

import { biquad, burst, bus, env, gainEnv, lfo, noiseSource, once, ready, softClip, tone } from './core';

// ── The Death Star (or a planet) exploding ─────────────────────────────────
function boomRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.35, 0.8);

  // the crack
  burst(ac, out, t, t + 0.2, { filter: { type: 'highpass', freq: 900 }, gain: [[0, 0.0001], [0.004, 0.45, 'lin'], [0.09, 0.0001]] });

  // the body: dark rumbling noise whose brightness falls away
  for (const [pan, delay] of [[-0.6, 0], [0.6, 0.03]]) {
    burst(ac, out, t + delay, t + delay + 5.5, {
      color: 'brown',
      len: 6,
      filter: { type: 'lowpass', q: 0.7, freq: [[0, 2600], [0.25, 1600], [2.2, 380], [5.2, 90]] },
      gain: [[0, 0.0001], [0.02, 0.5, 'lin'], [0.7, 0.36], [2.6, 0.12], [5.4, 0.0001]],
      pan,
    });
  }

  // the thump you feel: a sine dropping into the sub-bass
  tone(ac, out, t, t + 3.1, { type: 'sine', freq: [[0, 72], [1.3, 26]], gain: [[0, 0.0001], [0.012, 0.6, 'lin'], [3.0, 0.0001]] });

  // the shock ring: a filtered whoosh that sweeps up and back down
  burst(ac, out, t, t + 2.5, {
    len: 4,
    filter: { type: 'bandpass', q: 1.8, freq: [[0, 280], [0.55, 2600], [2.2, 420]] },
    gain: [[0, 0.0001], [0.5, 0.26, 'lin'], [2.4, 0.0001]],
  });

  // debris: a scatter of small crackles
  for (let i = 0; i < 34; i++) {
    const at = t + 0.25 + Math.pow(Math.random(), 1.6) * 2.8;
    const amp = 0.18 * (1 - (at - t) / 3.4) * (0.5 + Math.random() * 0.5);
    burst(ac, out, at, at + 0.1, {
      offset: Math.random() * 0.5,
      filter: { type: 'bandpass', freq: 1500 + Math.random() * 4500, q: 3 },
      gain: [[0, 0.0001], [0.002, amp, 'lin'], [0.02 + Math.random() * 0.04, 0.0001]],
    });
  }
  return 5.5;
}

// ── The superlaser: a charge that climbs, then the beam ─────────────────────
function superlaserRaw(acIn, destIn, when = 0, charge = 1.1) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.25, 0.85);

  const lp = biquad(ac, t, { type: 'lowpass', q: 6, freq: [[0, 160], [charge, 2200]] });
  const g = gainEnv(ac, t, [[0, 0.0001], [charge * 0.9, 0.35, 'lin'], [charge + 0.05, 0.2, 'lin'], [charge + 0.5, 0.0001]]);
  const trem = gainEnv(ac, t, 0.5);
  lfo(ac, trem.gain, t, t + charge + 0.6, [[0, 5], [charge, 22]], 0.45);
  for (const [f0, f1, detune] of [[55, 220, 0], [55.4, 221, 7], [110, 440, -5]]) {
    tone(ac, lp, t, t + charge + 0.6, { type: 'sawtooth', detune, freq: [[0, f0], [charge, f1]] });
  }
  lp.connect(trem).connect(g).connect(out);

  // the beam: a hard, bright buzz with a falling zap on top
  const at = t + charge;
  tone(ac, out, at, at + 0.6, {
    type: 'square',
    freq: [[0, 330], [0.38, 180]],
    filter: { type: 'bandpass', freq: 1300, q: 0.9 },
    gain: [[0, 0.0001], [0.01, 0.4, 'lin'], [0.36, 0.25, 'lin'], [0.55, 0.0001]],
  });
  tone(ac, out, at, at + 0.4, { type: 'sawtooth', freq: [[0, 2600], [0.32, 160]], gain: [[0, 0.0001], [0.005, 0.22, 'lin'], [0.34, 0.0001]] });
  return charge + 0.6;
}

// ── Jumping to lightspeed ──────────────────────────────────────────────────
// Lined up with the Hyperspace animation (stars drift until 0.45 s, stretch
// until the jump at 1.15 s, tunnel until 1.95 s, gone by 2.45 s). The engines
// spool into a rising whine under a jet-flanged whoosh; the jump lands as a
// crack, a boom and a bright zip; the tunnel roars; a falling whoosh lets go.
// The boom is driven into soft clipping so its harmonics carry it on laptop
// and phone speakers, which can't play its fundamental.
function hyperspaceRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const jump = t + 1.15;
  const out = bus(ac, dest, 0.26, 0.62);

  // the engines spooling up: a low, rising hum
  tone(ac, out, t, t + 1.25, {
    type: 'sawtooth',
    freq: [[0, 38], [1.15, 70]],
    filter: { type: 'lowpass', freq: 480 },
    gain: [[0, 0.0001], [0.3, 0.06, 'lin'], [1.1, 0.12, 'lin'], [1.2, 0.0001]],
  });

  // the whine, three partials climbing three octaves with the stretch
  for (const [mul, level] of [[1, 0.075], [2.01, 0.045], [3.02, 0.024]]) {
    tone(ac, out, t, t + 1.2, {
      start: t + 0.3,
      freq: [[0.3, 160 * mul], [1.15, 1250 * mul]],
      gain: [[0.3, 0.0001], [0.95, level * 0.6], [1.13, level], [1.17, 0.0001]],
    });
  }

  // the whoosh: noise through a resonant band that sweeps up into the jump and
  // back down on the way out, flanged (mixed with a copy a few ms behind) like a jet
  const air = noiseSource(ac, 'white', 4);
  const band = biquad(ac, t, { type: 'bandpass', q: 3, freq: [[0.2, 260], [1.15, 5200], [1.3, 2400], [1.95, 1100], [2.45, 300]] });
  const warm = biquad(ac, t, { type: 'lowshelf', freq: 400, gain: 6 });
  const flange = ac.createDelay(0.05);
  env(flange.delayTime, t, [[0.2, 0.012], [1.15, 0.0006], [1.95, 0.004], [2.45, 0.01]]);
  const airG = gainEnv(ac, t, [[0, 0.0001], [0.45, 0.06], [1.12, 0.78], [1.2, 0.36, 'lin'], [1.95, 0.22, 'lin'], [2.45, 0.0001]]);
  air.connect(band).connect(warm);
  warm.connect(airG);
  warm.connect(flange).connect(gainEnv(ac, t, 0.85)).connect(airG);
  airG.connect(out);
  air.start(t);
  air.stop(t + 2.5);

  // the jump: a crack...
  burst(ac, out, jump, jump + 0.12, { filter: { type: 'highpass', freq: 1400 }, gain: [[0, 0.0001], [0.004, 0.55, 'lin'], [0.09, 0.0001]] });

  // ...a boom, driven into soft clipping...
  tone(ac, out, jump, jump + 0.95, {
    freq: [[0, 150], [0.08, 90], [0.7, 40]],
    shaper: { curve: softClip(2.5), oversample: '2x' },
    gain: [[0, 0.0001], [0.008, 0.6, 'lin'], [0.25, 0.32], [0.9, 0.0001]],
  });
  burst(ac, out, jump, jump + 0.85, { color: 'brown', len: 2, filter: { type: 'lowpass', freq: [[0, 1600], [0.6, 220]] }, gain: [[0, 0.0001], [0.01, 0.5, 'lin'], [0.8, 0.0001]] });

  // ...and a bright zip as the ship goes
  tone(ac, out, jump, jump + 0.25, { type: 'triangle', freq: [[0, 1800], [0.14, 6400]], gain: [[0, 0.0001], [0.01, 0.06, 'lin'], [0.22, 0.0001]] });

  // the tunnel: a roar that pulses as the light rushes past
  const { filter: roarF } = burst(ac, out, t, t + 2.5, {
    color: 'brown',
    len: 2,
    start: t + 1.2,
    filter: { type: 'lowpass', freq: 1100, q: 2 },
    gain: [[1.2, 0.0001], [1.4, 0.36, 'lin'], [1.95, 0.28, 'lin'], [2.45, 0.0001]],
  });
  lfo(ac, roarF.frequency, t, t + 2.5, 3.4, 300, t + 1.2);
  return 2.5;
}

// ── An original fanfare for the opening crawl: a timpani hit and a brass swell ─
// (a single held chord, not anyone's theme)
function fanfareRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.45);

  tone(ac, out, t, t + 1.7, { type: 'sine', freq: [[0, 104], [0.4, 87]], gain: [[0, 0.0001], [0.008, 0.7, 'lin'], [1.6, 0.0001]] });
  burst(ac, out, t, t + 0.3, { filter: { type: 'bandpass', freq: 180, q: 1.4 }, gain: [[0, 0.0001], [0.004, 0.6, 'lin'], [0.25, 0.0001]] });

  // brass: stacked, slightly detuned saws through a filter that opens like breath
  const at = t + 0.12;
  const brassF = biquad(ac, at, { type: 'lowpass', q: 1.2, freq: [[0, 380], [0.55, 2600], [2.2, 1300], [3.6, 500]] });
  brassF.connect(gainEnv(ac, at, [[0, 0.0001], [0.35, 0.42, 'lin'], [2.4, 0.34, 'lin'], [3.8, 0.0001]])).connect(out);
  for (const freq of [116.54, 174.61, 233.08, 293.66, 349.23]) {
    for (const detune of [-6, 0, 6]) tone(ac, brassF, at, at + 3.9, { type: 'sawtooth', freq, detune, gain: 0.12 });
  }
  // a cymbal swell under it
  burst(ac, out, t, t + 3.5, { len: 4, filter: { type: 'highpass', freq: 6000 }, gain: [[0, 0.0001], [0.9, 0.16, 'lin'], [3.4, 0.0001]] });
  return 4;
}

// ── The two endings of the Battle of Yavin (original stings, not anyone's theme) ─
// A timpani stroke: a sine that sags in pitch, with the slap of the skin.
function timpani(ac, out, at, hz, level = 0.6) {
  tone(ac, out, at, at + 1.5, { freq: [[0, hz * 1.12], [0.35, hz]], gain: [[0, 0.0001], [0.008, level, 'lin'], [1.4, 0.0001]] });
  burst(ac, out, at, at + 0.25, { filter: { type: 'bandpass', freq: hz * 2, q: 1.4 }, gain: [[0, 0.0001], [0.004, level * 0.8, 'lin'], [0.22, 0.0001]] });
}

// Brass: detuned saws through a filter that opens like breath, then closes.
function brassChord(ac, out, at, notes, dur, level, bright = 2600) {
  const f = biquad(ac, at, { type: 'lowpass', q: 1.2, freq: [[0, 320], [0.4, bright], [dur * 0.7, bright * 0.55], [dur, 420]] });
  f.connect(gainEnv(ac, at, [[0, 0.0001], [0.25, level, 'lin'], [dur * 0.75, level * 0.8, 'lin'], [dur, 0.0001]])).connect(out);
  for (const freq of notes) {
    for (const detune of [-7, 0, 7]) tone(ac, f, at, at + dur + 0.05, { type: 'sawtooth', freq, detune, gain: 0.1 });
  }
}

// The Empire wins: two heavy strokes and a low, dark chord (G minor, with the flat sixth on top).
function imperialRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.4, 0.7);
  timpani(ac, out, t, 49, 0.7);
  timpani(ac, out, t + 0.42, 73.4, 0.6);
  brassChord(ac, out, t + 0.42, [98, 146.83, 196, 233.08, 311.13], 2.8, 0.36, 1500);
  return 3.3;
}

// The Rebels win: a bright run up a major chord, then the whole chord held, over a cymbal swell.
function victoryRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.42, 0.62);
  timpani(ac, out, t, 87.3, 0.55);
  [261.63, 329.63, 392, 523.25].forEach((hz, i) => brassChord(ac, out, t + i * 0.13, [hz], 0.42, 0.28, 3400));
  brassChord(ac, out, t + 0.55, [130.81, 261.63, 329.63, 392, 523.25, 659.25], 2.6, 0.34, 3600);
  timpani(ac, out, t + 0.55, 65.4, 0.5);
  burst(ac, out, t, t + 3.1, { len: 4, filter: { type: 'highpass', freq: 6000 }, gain: [[0, 0.0001], [0.6, 0.14, 'lin'], [3, 0.0001]] });
  return 3.2;
}

// ── Trench run ──────────────────────────────────────────────────────────────
function torpedoRaw(acIn, destIn) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime;
  tone(ac, dest, t, t + 0.55, {
    type: 'sawtooth',
    freq: [[0, 880], [0.45, 140]],
    filter: { type: 'lowpass', freq: [[0, 4000], [0.45, 600]] },
    gain: [[0, 0.0001], [0.01, 0.3, 'lin'], [0.5, 0.0001]],
  });
  burst(ac, dest, t, t + 0.45, { filter: { type: 'bandpass', freq: 900 }, gain: [[0, 0.0001], [0.01, 0.35, 'lin'], [0.4, 0.0001]] });
  return 0.55;
}

function hitRaw(acIn, destIn) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime;
  tone(ac, dest, t, t + 0.45, { freq: [[0, 120], [0.3, 45]], gain: [[0, 0.0001], [0.01, 0.7, 'lin'], [0.4, 0.0001]] });
  burst(ac, dest, t, t + 0.4, { color: 'brown', gain: [[0, 0.0001], [0.01, 0.6, 'lin'], [0.35, 0.0001]] });
  return 0.45;
}

// A fighter screaming past, Doppler and all.
function flybyRaw(acIn, destIn) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime;
  const pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
  if (pan) env(pan.pan, t, [[0, -0.9], [1.4, 0.9, 'lin']]);
  const g = gainEnv(ac, t, [[0, 0.0001], [0.55, 0.5, 'lin'], [1.4, 0.0001]]);
  (pan ? g.connect(pan) : g).connect(dest);
  const scream = noiseSource(ac, 'white', 2);
  for (const [fq, q] of [[820, 6], [2300, 5]]) {
    scream.connect(biquad(ac, t, { type: 'bandpass', q, freq: [[0, fq * 0.75], [0.55, fq * 1.25], [1.4, fq * 0.6]] })).connect(g);
  }
  scream.start(t);
  scream.stop(t + 1.45);
  tone(ac, g, t, t + 1.45, { type: 'sawtooth', freq: [[0, 140], [0.55, 210], [1.4, 95]], gain: 0.18 });
  return 1.45;
}

export const boom = once('boom', boomRaw);
export const superlaser = once('superlaser', superlaserRaw);
export const hyperspace = once('hyperspace', hyperspaceRaw);
export const fanfare = once('fanfare', fanfareRaw);
export const torpedo = once('torpedo', torpedoRaw);
export const hitSound = once('hit', hitRaw);
export const flyby = once('flyby', flybyRaw);
export const imperial = once('imperial', imperialRaw);
export const victory = once('victory', victoryRaw);

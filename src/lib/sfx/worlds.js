// The worlds' sounds (src/lib/sfx.js names them all): Middle-earth's (and its
// wraith), the Office's, the Avengers', Cybertron's and Heritage's. All original.

import { bus, env, every, noise, noiseSource, once, ready } from './core';

// ── Middle-earth ───────────────────────────────────────────────────────────
// Stone doors grinding open: low, rough noise that drags, then settles.
function stoneRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.45, 0.7);
  const grind = noiseSource(ac, 'brown', 4);
  const bp = ac.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 0.9;
  env(bp.frequency, t, [[0, 180], [1.4, 320, 'lin'], [3, 140, 'lin']]);
  const g = ac.createGain();
  env(g.gain, t, [[0, 0.0001], [0.3, 0.9, 'lin'], [2.4, 0.7, 'lin'], [3.2, 0.0001]]);
  // the drag is uneven: a slow wobble on the level
  const lfo = ac.createOscillator();
  lfo.frequency.value = 7;
  const lfoG = ac.createGain();
  lfoG.gain.value = 0.25;
  lfo.connect(lfoG).connect(g.gain);
  grind.connect(bp).connect(g).connect(out);
  const thud = ac.createOscillator();
  thud.type = 'sine';
  env(thud.frequency, t + 3, [[0, 70], [0.4, 38]]);
  const tg = ac.createGain();
  env(tg.gain, t + 3, [[0, 0.0001], [0.02, 0.8, 'lin'], [0.7, 0.0001]]);
  thud.connect(tg).connect(out);
  grind.start(t);
  grind.stop(t + 3.3);
  lfo.start(t);
  lfo.stop(t + 3.3);
  thud.start(t + 3);
  thud.stop(t + 3.8);
  return 3.8;
}

// One beat of the drums in the deep: a huge, slow skin.
function drumRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.55, 0.8);
  const o = ac.createOscillator();
  o.type = 'sine';
  env(o.frequency, t, [[0, 92], [0.5, 44]]);
  const g = ac.createGain();
  env(g.gain, t, [[0, 0.0001], [0.01, 0.9, 'lin'], [1.1, 0.0001]]);
  o.connect(g).connect(out);
  const skin = noiseSource(ac, 'brown', 1);
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 300;
  const sg = ac.createGain();
  env(sg.gain, t, [[0, 0.0001], [0.01, 0.5, 'lin'], [0.3, 0.0001]]);
  skin.connect(lp).connect(sg).connect(out);
  o.start(t);
  o.stop(t + 1.2);
  skin.start(t);
  skin.stop(t + 0.35);
  return 1.2;
}

// The Balrog: a growl of fire and shadow.
function roarRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.4, 0.6);
  const growl = ac.createOscillator();
  growl.type = 'sawtooth';
  env(growl.frequency, t, [[0, 48], [0.6, 62, 'lin'], [2, 40, 'lin']]);
  const shaper = ac.createWaveShaper();
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * 4);
  }
  shaper.curve = curve;
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  env(lp.frequency, t, [[0, 300], [0.5, 900, 'lin'], [2, 250, 'lin']]);
  const g = ac.createGain();
  env(g.gain, t, [[0, 0.0001], [0.25, 0.5, 'lin'], [1.4, 0.4, 'lin'], [2.1, 0.0001]]);
  growl.connect(shaper).connect(lp).connect(g).connect(out);
  const breath = noiseSource(ac, 'white', 3);
  const bp = ac.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 1.2;
  env(bp.frequency, t, [[0, 500], [0.6, 1400, 'lin'], [2, 400, 'lin']]);
  const bg = ac.createGain();
  env(bg.gain, t, [[0, 0.0001], [0.3, 0.35, 'lin'], [2.1, 0.0001]]);
  breath.connect(bp).connect(bg).connect(out);
  growl.start(t);
  growl.stop(t + 2.2);
  breath.start(t);
  breath.stop(t + 2.2);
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
    const n = noiseSource(ac, 'white', 1);
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 2400 - i * 200;
    const g = ac.createGain();
    env(g.gain, at, [[0, 0.0001], [0.005, 0.45 - i * 0.03, 'lin'], [0.16, 0.0001]]);
    n.connect(f).connect(g).connect(out);
    n.start(at);
    n.stop(at + 0.2);
  }
  const fall = noiseSource(ac, 'brown', 3);
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  env(lp.frequency, t, [[0, 700], [2.2, 120]]);
  const fg = ac.createGain();
  env(fg.gain, t, [[0, 0.0001], [0.1, 0.8, 'lin'], [2.4, 0.0001]]);
  fall.connect(lp).connect(fg).connect(out);
  fall.start(t);
  fall.stop(t + 2.5);
  return 2.5;
}

// The Ring meeting the fire: a hiss, then the mountain answering.
function sizzleRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.35, 0.6);
  const hiss = noiseSource(ac, 'white', 2);
  const hp = ac.createBiquadFilter();
  hp.type = 'highpass';
  env(hp.frequency, t, [[0, 5000], [1.4, 2200]]);
  const hg = ac.createGain();
  env(hg.gain, t, [[0, 0.0001], [0.04, 0.45, 'lin'], [1.6, 0.0001]]);
  hiss.connect(hp).connect(hg).connect(out);
  hiss.start(t);
  hiss.stop(t + 1.7);
  return Math.max(1.7, crumbleRaw(ac, dest, when + 0.5) + 0.5);
}

// Wearing the Ring: wind and whispering that last until it comes off.
// Returns stop(); nothing (a no-op stop) where sound can't play.
export function wraith() {
  const [ac, dest] = ready();
  if (!ac) return () => {};
  const t = ac.currentTime;
  const out = bus(ac, dest, 0.6, 0.5);
  const level = ac.createGain();
  env(level.gain, t, [[0, 0.0001], [1.2, 1, 'lin']]);
  level.connect(out);
  const wind = noiseSource(ac, 'brown', 4);
  wind.loop = true;
  const wl = ac.createBiquadFilter();
  wl.type = 'bandpass';
  wl.frequency.value = 420;
  wl.Q.value = 0.7;
  const wg = ac.createGain();
  wg.gain.value = 0.5;
  wind.connect(wl).connect(wg).connect(level);
  // whispers: sibilant noise, chopped into syllables by fast, uneven LFOs
  const hiss = noiseSource(ac, 'white', 4);
  hiss.loop = true;
  const hb = ac.createBiquadFilter();
  hb.type = 'bandpass';
  hb.frequency.value = 3200;
  hb.Q.value = 2.5;
  const hg = ac.createGain();
  hg.gain.value = 0;
  const chop = [ac.createOscillator(), ac.createOscillator()];
  chop[0].frequency.value = 5.3;
  chop[1].frequency.value = 3.1;
  const cg = ac.createGain();
  cg.gain.value = 0.06;
  chop.forEach((o) => o.connect(cg));
  cg.connect(hg.gain);
  const pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
  const sweep = ac.createOscillator();
  sweep.frequency.value = 0.13;
  if (pan) sweep.connect(pan.pan);
  hiss.connect(hb).connect(hg);
  (pan ? hg.connect(pan) : hg).connect(level);
  // a low, uneasy drone under it all
  const drone = [ac.createOscillator(), ac.createOscillator()];
  drone[0].type = drone[1].type = 'sawtooth';
  drone[0].frequency.value = 55;
  drone[1].frequency.value = 55 * 1.06;
  const dl = ac.createBiquadFilter();
  dl.type = 'lowpass';
  dl.frequency.value = 220;
  const dg = ac.createGain();
  dg.gain.value = 0.12;
  drone.forEach((o) => o.connect(dl));
  dl.connect(dg).connect(level);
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
  const buf = noise(ac, 1, 'white');
  for (let i = 0; i < 240; i++) {
    const at = t + Math.pow(Math.random(), 1.6) * len;
    const src = ac.createBufferSource();
    src.buffer = buf;
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 900 + Math.random() * 2200;
    f.Q.value = 1.2;
    const g = ac.createGain();
    const level = (0.18 + Math.random() * 0.22) * (1 - (at - t) / (len * 1.15));
    env(g.gain, at, [[0, 0.0001], [0.002, level, 'lin'], [0.05, 0.0001]]);
    const pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (pan) pan.pan.value = Math.random() * 1.6 - 0.8;
    src.connect(f).connect(g);
    (pan ? g.connect(pan) : g).connect(out);
    src.start(at, Math.random() * 0.9, 0.06);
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
    const g = ac.createGain();
    g.gain.value = 0;
    // the bell's warble: on and off twenty times a second
    for (let k = 0; k < 9; k++) {
      g.gain.setValueAtTime(0.5, t + at + k * 0.05);
      g.gain.setValueAtTime(0.0001, t + at + k * 0.05 + 0.03);
    }
    for (const f of [440, 480]) {
      const o = ac.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f * 2;
      o.connect(g);
      o.start(t + at);
      o.stop(t + at + 0.46);
    }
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
  for (const [f, level, decay] of [
    [523, 0.35, 1.2],
    [1384, 0.22, 0.8],
    [2219, 0.14, 0.5],
    [3301, 0.08, 0.3],
  ]) {
    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.value = f * (0.98 + Math.random() * 0.04);
    const g = ac.createGain();
    env(g.gain, t, [[0, 0.0001], [0.004, level, 'lin'], [decay, 0.0001]]);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + decay + 0.05);
  }
  const hit = noiseSource(ac, 'white', 1);
  const hp = ac.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 2500;
  const hg = ac.createGain();
  env(hg.gain, t, [[0, 0.0001], [0.002, 0.4, 'lin'], [0.06, 0.0001]]);
  hit.connect(hp).connect(hg).connect(out);
  hit.start(t);
  hit.stop(t + 0.08);
  return 1.25;
}

// An arrow leaving a bow: the string's twang and the shaft's hiss.
function twangRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.15, 0.5);
  const o = ac.createOscillator();
  o.type = 'triangle';
  env(o.frequency, t, [[0, 180], [0.25, 120]]);
  const g = ac.createGain();
  env(g.gain, t, [[0, 0.0001], [0.003, 0.5, 'lin'], [0.3, 0.0001]]);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + 0.32);
  const whoosh = noiseSource(ac, 'white', 1);
  const bp = ac.createBiquadFilter();
  bp.type = 'bandpass';
  env(bp.frequency, t, [[0, 3000], [0.25, 1200]]);
  const wg = ac.createGain();
  env(wg.gain, t, [[0, 0.0001], [0.03, 0.25, 'lin'], [0.25, 0.0001]]);
  whoosh.connect(bp).connect(wg).connect(out);
  whoosh.start(t);
  whoosh.stop(t + 0.3);
  return 0.35;
}

// ── Cybertron ───────────────────────────────────────────────────────────────
// Megatron's fusion cannon: a charge that climbs, then a heavy blast.
function fusionRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.35, 0.6);
  for (const det of [-8, 8]) {
    const o = ac.createOscillator();
    o.type = 'sawtooth';
    o.detune.value = det;
    env(o.frequency, t, [[0, 90], [0.42, 440]]);
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 8;
    env(f.frequency, t, [[0, 300], [0.42, 2600]]);
    const g = ac.createGain();
    env(g.gain, t, [[0, 0.0001], [0.38, 0.09, 'lin'], [0.44, 0.0001]]);
    o.connect(f).connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.46);
  }
  const at = t + 0.42;
  const low = ac.createOscillator();
  env(low.frequency, at, [[0, 160], [0.5, 38]]);
  const lg = ac.createGain();
  env(lg.gain, at, [[0, 0.0001], [0.01, 0.6, 'lin'], [0.7, 0.0001]]);
  low.connect(lg).connect(out);
  low.start(at);
  low.stop(at + 0.75);
  const n = noiseSource(ac, 'white', 2);
  const nf = ac.createBiquadFilter();
  nf.type = 'bandpass';
  nf.Q.value = 0.7;
  env(nf.frequency, at, [[0, 3200], [0.8, 300]]);
  const ng = ac.createGain();
  env(ng.gain, at, [[0, 0.0001], [0.01, 0.5, 'lin'], [0.9, 0.0001]]);
  n.connect(nf).connect(ng).connect(out);
  n.start(at);
  n.stop(at + 0.95);
  const zap = ac.createOscillator();
  zap.type = 'square';
  env(zap.frequency, at, [[0, 1400], [0.3, 220]]);
  const zg = ac.createGain();
  env(zg.gain, at, [[0, 0.0001], [0.01, 0.07, 'lin'], [0.32, 0.0001]]);
  zap.connect(zg).connect(out);
  zap.start(at);
  zap.stop(at + 0.35);
  return 1.4;
}

// A ground bridge opening: noise spun through a wobbling filter, over a hum.
function bridgeRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.4, 0.45);
  const n = noiseSource(ac, 'white', 2);
  const f = ac.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 6;
  env(f.frequency, t, [[0, 300], [0.35, 1800], [0.9, 900]]);
  const lfo = ac.createOscillator();
  lfo.frequency.value = 9;
  const lfoG = ac.createGain();
  lfoG.gain.value = 260;
  lfo.connect(lfoG).connect(f.frequency);
  const g = ac.createGain();
  env(g.gain, t, [[0, 0.0001], [0.12, 0.5, 'lin'], [0.7, 0.25, 'lin'], [1, 0.0001]]);
  n.connect(f).connect(g).connect(out);
  n.start(t);
  n.stop(t + 1.05);
  lfo.start(t);
  lfo.stop(t + 1.05);
  const hum = ac.createOscillator();
  hum.type = 'triangle';
  env(hum.frequency, t, [[0, 110], [0.3, 220]]);
  const hg = ac.createGain();
  env(hg.gain, t, [[0, 0.0001], [0.2, 0.12, 'lin'], [1, 0.0001]]);
  hum.connect(hg).connect(out);
  hum.start(t);
  hum.stop(t + 1.05);
  return 1.05;
}

// Something going through the bridge: a short, bright whoosh.
function zipRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.25, 0.45);
  const n = noiseSource(ac, 'white', 1);
  const f = ac.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 2.5;
  env(f.frequency, t, [[0, 900], [0.22, 5200]]);
  const g = ac.createGain();
  env(g.gain, t, [[0, 0.0001], [0.03, 0.35, 'lin'], [0.26, 0.0001]]);
  n.connect(f).connect(g).connect(out);
  n.start(t);
  n.stop(t + 0.3);
  return 0.3;
}

// An X-wing's cannons: a short falling chirp. Fired several times a second,
// so it skips the reverb bus and goes straight out.
function laserRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const o = ac.createOscillator();
  o.type = 'square';
  env(o.frequency, t, [[0, 1500], [0.11, 260]]);
  const g = ac.createGain();
  env(g.gain, t, [[0, 0.0001], [0.006, 0.07, 'lin'], [0.12, 0.0001]]);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + 0.13);
  return 0.13;
}

// A TIE fighter going up: a short crack of filtered noise.
function popRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const n = noiseSource(ac, 'white', 0.5);
  const f = ac.createBiquadFilter();
  f.type = 'lowpass';
  env(f.frequency, t, [[0, 3200], [0.4, 180]]);
  const g = ac.createGain();
  env(g.gain, t, [[0, 0.0001], [0.01, 0.4, 'lin'], [0.42, 0.0001]]);
  n.connect(f).connect(g).connect(dest);
  n.start(t);
  n.stop(t + 0.45);
  return 0.45;
}

// The base's alarm: two tones, three times.
function alarmRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  for (let i = 0; i < 6; i++) {
    const o = ac.createOscillator();
    o.type = 'square';
    o.frequency.value = i % 2 ? 620 : 880;
    const g = ac.createGain();
    const at = t + i * 0.16;
    env(g.gain, at, [[0, 0.0001], [0.01, 0.06, 'lin'], [0.15, 0.0001]]);
    o.connect(g).connect(dest);
    o.start(at);
    o.stop(at + 0.16);
  }
  return 1;
}

// A wrong answer: a short low buzz.
function buzzRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const o = ac.createOscillator();
  o.type = 'sawtooth';
  o.frequency.value = 110;
  const f = ac.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 900;
  const g = ac.createGain();
  env(g.gain, t, [[0, 0.0001], [0.01, 0.16, 'lin'], [0.22, 0.12, 'lin'], [0.3, 0.0001]]);
  o.connect(f).connect(g).connect(dest);
  o.start(t);
  o.stop(t + 0.32);
  return 0.32;
}

// A record decoded: four quick notes going up.
function decodeRaw(acIn, destIn, when = 0) {
  const [ac, dest] = ready(acIn, destIn);
  if (!ac) return 0;
  const t = ac.currentTime + when;
  const out = bus(ac, dest, 0.2, 0.45);
  [523.25, 783.99, 1046.5, 1567.98].forEach((hz, i) => {
    const o = ac.createOscillator();
    o.type = 'triangle';
    o.frequency.value = hz;
    const g = ac.createGain();
    const at = t + i * 0.06;
    env(g.gain, at, [[0, 0.0001], [0.005, 0.18, 'lin'], [0.18, 0.0001]]);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + 0.2);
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
  [
    [1, 0.3, 3.2],
    [1.006, 0.22, 3.0],
    [2.32, 0.12, 2.1],
    [3.86, 0.07, 1.4],
    [5.43, 0.04, 0.9],
  ].forEach(([mul, level, decay]) => {
    const o = ac.createOscillator();
    o.frequency.value = f0 * mul;
    const g = ac.createGain();
    env(g.gain, t, [[0, 0.0001], [0.004, level, 'lin'], [decay, 0.0001]]);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + decay + 0.05);
  });
  const strike = noiseSource(ac, 'white', 1);
  const sf = ac.createBiquadFilter();
  sf.type = 'highpass';
  sf.frequency.value = 3000;
  const sg = ac.createGain();
  env(sg.gain, t, [[0, 0.0001], [0.002, 0.18, 'lin'], [0.04, 0.0001]]);
  strike.connect(sf).connect(sg).connect(out);
  strike.start(t);
  strike.stop(t + 0.05);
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

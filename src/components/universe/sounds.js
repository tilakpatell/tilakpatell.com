// The universe map's sounds: each ship's engine, which follows its speed;
// a voice for each of the crew under the lines that have no recording of
// their own (Chewie's real roars and laughs; blips in the rhythm of the line
// for the rest; Artoo's own phrases from the films, recordings.js's); each
// ship's shot (the Falcon's quad lasers and the X-wing's cannons from the
// films, the portal gun, the RV's popping cork); and a sound bite
// when you reach a world, from the site's own clips where it has one. All
// through the site's master volume, so the sound setting mutes them. Plain
// functions: the scene drives the engine each frame and the comms box calls
// the rest. (The skill tree's unique weapons' are uniqueSounds.js's.)

import { audioContext, loadBuffer, output, voiceOutput, voicesOn } from '../../lib/audio';
import { playClip, playFile } from '../../lib/clips';
import { rickSound } from '../../lib/rickSounds';
import { speech } from '../../lib/speech';
import { CANNON, FLYBY, artooPhrase } from './recordings';
import { playsOf } from './shipPowers';
import { ENGINE_MIX, engineMix } from './engineMix';
import { blip, burst, noise, tones, whoosh } from './synth';
import { handShowSound, handSound, isUniqueGun } from './uniqueSounds';

// Each ship's engine is its recording, looped (public/audio/engines, credited
// in the README there): the X-wing's and the Falcon's from the films, a
// garage-built hum for the cruiser and an old engine for the RV. Each file
// holds three identical periods of its loop and plays the middle one over
// and over, so the encoder's padding at either end never lands in it. The
// X-wing's and the Falcon's are long runs of the films' engines (6 and 7 s,
// from the Star Wars SFX Archive), each with the short loop it had before as
// `was`, which plays if the long one won't.
//
// Under each recording, three layers designed for its class of ship (`cls`:
// scripts/audio/engineDesigns.mjs, matches, labelled as such): its body (the
// low end the recording lacks, answering the throttle), its afterburner's
// burn (the boost, on the boost's own eased level) and its retros (braking).
// How much of each, and the recording's pitch (`rate`, slowest to flat out),
// tone (`tone`, a lowpass in Hz) and level, are engineMix.js's: one rule for
// every ship on every map.
export const ENGINES = {
  xwing: { src: '/audio/engines/xwing-run.mp3', period: 6, was: { src: '/audio/engines/xwing.mp3', period: 0.85 }, gain: 0.55, rate: [0.86, 1.18], tone: [2200, 12000], cls: 'fighter' },
  falcon: { src: '/audio/engines/falcon-run.mp3', period: 7, was: { src: '/audio/engines/falcon.mp3', period: 3.45 }, gain: 0.7, rate: [0.84, 1.1], tone: [900, 5500], cls: 'freighter' },
  cruiser: { src: '/audio/engines/cruiser.mp3', period: 4.1, gain: 0.4, rate: [0.88, 1.22], tone: [1400, 7000], cls: 'saucer' },
  rv: { src: '/audio/engines/rv.mp3', period: 6.4, gain: 0.5, rate: [0.8, 1.25], tone: [800, 5000], cls: 'ground' },
  // (no recording of a capital ship's drive is in the site: the heaviest there is, the Falcon's long run,
  // played two fifths lower and kept dark, so it rumbles where the Falcon roars; under it the capital class's drone)
  destroyer: { src: '/audio/engines/falcon-run.mp3', period: 7, was: { src: '/audio/engines/falcon.mp3', period: 3.45 }, gain: 0.8, rate: [0.56, 0.72], tone: [420, 2400], cls: 'capital' },
};
// the designed layers' loops (each three periods of 2 s, the middle one played) and their levels under the recording
export const LAYER = { period: 2, gain: { body: 0.32, burn: 0.42, retro: 0.3 } };
export const layerSrc = (cls, layer) => `/audio/engines/${cls}-${layer}.mp3`;

// A running engine: set({ speed, boost, on, throttle, rush, warp }) every
// frame, stop() at the end. It's silent for the moment its recordings take
// to load; a layer that won't load is left out.
export function shipEngine(kind) {
  const spec = ENGINES[kind];
  const ac = audioContext();
  const out = ac ? output() : null;
  if (!spec || !ac || !out) return { set() {}, stop() {}, levels: () => null };
  const master = ac.createGain();
  master.gain.value = 0;
  master.connect(out);
  const tone = ac.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = spec.tone[0];
  tone.Q.value = 0.5;
  const recGain = ac.createGain();
  recGain.gain.value = 1;
  tone.connect(recGain).connect(master);
  // the class's layers, each through its own level (zero till it's heard)
  const layers = { body: ac.createGain(), burn: ac.createGain(), retro: ac.createGain() };
  for (const g of Object.values(layers)) {
    g.gain.value = 0;
    g.connect(master);
  }
  const sources = { rec: null, body: null, burn: null, retro: null };
  let alive = true;
  let last = { speed: 0, boost: false, on: false, throttle: undefined, rush: undefined, warp: 0 };
  // (toward a target, quicker up than down: a wind-down has its tail)
  const toward = (param, v, now) => param.setTargetAtTime(v, now, v >= param.value ? ENGINE_MIX.rise : ENGINE_MIX.fall);
  const apply = (input) => {
    const now = ac.currentTime;
    const m = engineMix(input, spec);
    if (sources.rec) toward(sources.rec.playbackRate, m.rate, now);
    toward(tone.frequency, m.tone, now);
    toward(master.gain, input.on ? 1 : 0, now);
    toward(recGain.gain, m.gain, now);
    toward(layers.body.gain, m.body * LAYER.gain.body, now);
    toward(layers.burn.gain, m.burn * LAYER.gain.burn, now);
    toward(layers.retro.gain, m.retro * LAYER.gain.retro, now);
    if (sources.burn) toward(sources.burn.playbackRate, m.burnRate, now);
    if (sources.body) toward(sources.body.playbackRate, 0.92 + 0.16 * (m.rate - spec.rate[0]) / Math.max(1e-6, spec.rate[1] - spec.rate[0]), now);
  };
  const play = (name, buf, period, into) => {
    if (!alive || !buf) return;
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.loopStart = period;
    src.loopEnd = period * 2;
    src.connect(into);
    src.start(ac.currentTime, period);
    sources[name] = src;
    apply(last);
  };
  // (its recording with its period, or the one it had before)
  const load = (rec) => loadBuffer(rec.src).then((buf) => buf && { buf, period: rec.period });
  load(spec)
    .catch(() => (spec.was ? load(spec.was) : null))
    .then((got) => got && play('rec', got.buf, got.period, tone))
    .catch(() => {});
  for (const name of ['body', 'burn', 'retro'])
    loadBuffer(layerSrc(spec.cls, name))
      .then((buf) => play(name, buf, LAYER.period, layers[name]))
      .catch(() => {});
  return {
    set({ speed = 0, boost = false, on = true, throttle, rush, warp = 0, burning }) {
      if (!alive) return;
      // (only when it's changed enough to hear: new targets for the audio
      // thread every frame pile up for nothing)
      const same = Math.abs(speed - last.speed) < 0.05 && boost === last.boost && on === last.on && Math.abs((throttle ?? 0) - (last.throttle ?? 0)) < 0.02 && Math.abs((rush ?? 0) - (last.rush ?? 0)) < 0.02 && Math.abs(warp - last.warp) < 0.02 && (burning ?? 1) === (last.burning ?? 1);
      if (same) return;
      last = { speed, boost, on, throttle, rush, warp, burning };
      apply(last);
    },
    // (what each layer is at, and which have loaded: for a browser check, which can read but not hear them)
    levels: () => ({ master: master.gain.value, rec: recGain.gain.value, body: layers.body.gain.value, burn: layers.burn.gain.value, retro: layers.retro.gain.value, rate: sources.rec?.playbackRate.value ?? 0, tone: tone.frequency.value, loaded: Object.keys(sources).filter((k) => sources[k]) }),
    stop() {
      if (!alive) return;
      alive = false;
      const now = ac.currentTime;
      master.gain.setTargetAtTime(0, now, 0.08);
      for (const src of Object.values(sources)) src?.stop(now + 0.5);
      setTimeout(() => master.disconnect(), 700);
    },
  };
}

const VOICES = {
  rick: { type: 'sawtooth', f: 125, spread: 0.3, syl: 0.075, gain: 0.05, filter: 900 },
  morty: { type: 'square', f: 255, spread: 0.4, syl: 0.06, gain: 0.03, filter: 1800 },
  luke: { type: 'triangle', f: 215, spread: 0.18, syl: 0.075, gain: 0.07 },
  han: { type: 'sawtooth', f: 150, spread: 0.16, syl: 0.085, gain: 0.045, filter: 1100 },
  // Walt low and measured, Jesse quicker and higher
  walt: { type: 'triangle', f: 118, spread: 0.12, syl: 0.095, gain: 0.08 },
  jesse: { type: 'square', f: 200, spread: 0.36, syl: 0.062, gain: 0.03, filter: 1500 },
  // Hank, on his loudhailer in the cockpit's chase: big and gruff
  hank: { type: 'sawtooth', f: 98, spread: 0.2, syl: 0.08, gain: 0.05, filter: 800 },
};

// Someone says a line. Returns about how long it takes, in ms. Not over
// someone else's voice (lib/speech.js), and not with the voices off.
export function speak(voice, text) {
  const ac = audioContext();
  const out = ac ? voiceOutput() : null; // through the voice tap, so the speaker's mouth moves with it
  const words = text.replace(/\[|\]/g, '').split(/\s+/).filter(Boolean).length;
  if (!ac || !out || speech.busy() || !voicesOn()) return 600 + words * 260;
  const t = ac.currentTime + 0.02;
  if (voice === 'r2') {
    // Artoo himself: the phrase of his the line names (a whistle, a beep, a
    // warble, his scream, babble for a readout), or the made chirps if it
    // won't play
    const p = artooPhrase(text);
    const at = p.clip ? {} : { offset: p.offset, duration: p.length + 0.35 }; // (the fade on the silence after it)
    playClip(p.clip ?? 'r2Phrases', { voice: true, ...at }).then((h) => h || speech.busy() || chirps(ac, out, t));
    return (p.length ?? ARTOO_SCREAM) * 1000 + 300;
  }
  if (voice === 'chewie') {
    // Chewie himself: a laugh when it's a laugh, a roar the rest of the time
    const laugh = /laugh/i.test(text);
    playClip(laugh ? 'chewieLaugh' : 'chewieRoar', { voice: true }).then((h) => h || speech.busy() || growl(ac, out, t));
    return laugh ? 2700 : 1700;
  }
  const v = VOICES[voice];
  if (!v) return 600 + words * 260;
  // a blip a syllable (roughly), pitched up at a question
  const n = Math.min(22, Math.max(3, Math.round(text.length / 4)));
  const ask = /\?\s*$/.test(text);
  let at = t;
  for (let i = 0; i < n; i++) {
    const rise = ask && i > n - 3 ? 1.25 : 1;
    const f = v.f * rise * (1 + (Math.random() - 0.5) * v.spread);
    blip(ac, out, { type: v.type, f, at, dur: v.syl * (0.8 + Math.random() * 0.5), gain: v.gain, glide: 0.92, filter: v.filter });
    at += v.syl * (1 + Math.random() * 0.4) + (i % 4 === 3 ? 0.06 : 0);
  }
  return (at - t) * 1000 + 450;
}

// Artoo, made up: a run of whistles and chirps, in case his recording won't play
const ARTOO_SCREAM = 1.9; // (r2-scream.mp3, in seconds)
function chirps(ac, out, t) {
  const n = 6 + Math.floor(Math.random() * 6);
  let at = t;
  for (let i = 0; i < n; i++) {
    const dur = 0.04 + Math.random() * 0.1;
    const f = 900 + Math.random() * 1900;
    blip(ac, out, { type: 'sine', f, at, dur, gain: 0.06, glide: 0.6 + Math.random() * 1.2 });
    at += dur + Math.random() * 0.05;
  }
}

// Chewie's growl, made up: in case his recording won't play
function growl(ac, out, t) {
  const dur = 0.9;
  const o = ac.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(120, t);
  o.frequency.linearRampToValueAtTime(190, t + dur * 0.35);
  o.frequency.linearRampToValueAtTime(95, t + dur);
  const vib = ac.createOscillator();
  vib.frequency.value = 22;
  const vibG = ac.createGain();
  vibG.gain.value = 14;
  vib.connect(vibG).connect(o.frequency);
  const bp = ac.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 700;
  bp.Q.value = 1.6;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.16, t + 0.08);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const breath = ac.createBufferSource();
  breath.buffer = noise(ac);
  const bg = ac.createGain();
  bg.gain.value = 0.25;
  breath.connect(bg).connect(bp);
  o.connect(bp).connect(g).connect(out);
  [o, vib, breath].forEach((n) => {
    n.start(t);
    n.stop(t + dur + 0.05);
  });
}

// A portal opening: the show's own swirl (the portal gun's sound past its
// shot), else the match designed for it, else the rising swirl made here
// (lib/rickSounds.js keeps that order)
export function portalSound() {
  rickSound('portal-open').then((h) => h || madePortal()); // (about a fly-by's level: portals open all round you)
}
function madePortal() {
  whoosh(0.8, 250, 1800, 0.14);
  tones(
    [
      [220, 0, 0.6],
      [330, 0.08, 0.6],
    ],
    { type: 'sine', gain: 0.05 },
  );
}

// Reaching a world: its sound bite. The site's clip where there is one,
// otherwise something made for it. Resolves when it has played (roughly),
// so the crew can talk after it.
const ARRIVE = {
  starwars: { clip: 'vader' },
  music: { clip: 'tanpura', duration: 3 },
  middleearth: { clip: 'lotr', duration: 5 },
  transformers: { clip: 'transform' },
  marvel: { clip: 'snap' },
  breakingbad: { clip: 'sayMyName' },
  office: { clip: 'twss' },
  rickmorty: { clip: 'pickleRick' },
  gaming: {
    // the Game Boy's startup ding
    play: () =>
      tones([
        [1047, 0, 0.09],
        [2093, 0.09, 0.5],
      ]),
    ms: 700,
  },
  travel: {
    // an airport chime
    play: () =>
      tones(
        [
          [784, 0, 0.5],
          [988, 0.35, 0.5],
          [1175, 0.7, 0.8],
        ],
        { type: 'sine', gain: 0.07 },
      ),
    ms: 1400,
  },
  caribbean: { clip: 'pirates', duration: 6 },
  invincible: {
    // something going past at the speed of sound, then a punch landing
    play: () => {
      whoosh(0.7, 1800, 180, 0.24);
      tones(
        [
          [82, 0.62, 0.35],
          [55, 0.66, 0.5],
        ],
        { type: 'sine', gain: 0.16 },
      );
    },
    ms: 1300,
  },
  potter: {
    // an owl's two notes, each falling a little, then a bell struck once
    // over the water: its partials a church bell's (the hum, the
    // fundamental, the minor third, the fifth, the octave), the low ones
    // ringing longest
    play: () => {
      const ac = audioContext();
      const out = ac ? output() : null;
      if (!ac || !out) return;
      const t = ac.currentTime + 0.02;
      blip(ac, out, { type: 'sine', f: 420, at: t, dur: 0.32, gain: 0.07, glide: 0.94, filter: 1400 });
      blip(ac, out, { type: 'sine', f: 400, at: t + 0.5, dur: 0.6, gain: 0.07, glide: 0.9, filter: 1400 });
      const strike = t + 1.35;
      for (const [k, gain, dur] of [
        [0.5, 0.05, 3.2],
        [1, 0.08, 2.6],
        [1.2, 0.04, 1.8],
        [1.5, 0.03, 1.5],
        [2, 0.035, 1.2],
        [2.66, 0.015, 0.8],
      ])
        blip(ac, out, { type: 'sine', f: 330 * k, at: strike, dur, gain });
    },
    ms: 2600,
  },
};

// docking at one of the stations: two soft tones, up
const DOCK = {
  play: () =>
    tones(
      [
        [659, 0, 0.35],
        [988, 0.16, 0.6],
      ],
      { type: 'sine', gain: 0.06 },
    ),
  ms: 700,
};

export async function arrivalSound(id) {
  const a = ARRIVE[id] ?? DOCK;
  if (a.play) {
    a.play();
    await new Promise((r) => setTimeout(r, a.ms));
    return;
  }
  const h = await playClip(a.clip, a.duration ? { duration: a.duration } : undefined);
  if (h) await Promise.race([h.ended, new Promise((r) => setTimeout(r, (a.duration ?? 6) * 1000))]);
}

// A burst of speed, each ship its own way (the RV's jets roar over its
// engine)
// recorded, each ship's own where there is one (the X-wing's pass and the
// Falcon's roar from the films), a thruster's burst for the rest
const BOOST = { xwing: 'xwingPass', falcon: 'falconPass', cruiser: 'thruster', rv: 'thruster', destroyer: 'thruster' };
export function boostSound(kind, first) {
  if (kind === 'falcon' && first) playClip('hyperspaceEnter', { duration: 2.6 });
  else if (BOOST[kind]) playClip(BOOST[kind], { gain: 0.8 });
}

// A shot: the Falcon's quad lasers and the X-wing's cannons, from the films
// (recordings.js's CANNON; if one won't play, Han's DL-44 and the made laser
// as before), the portal gun from the cruiser, a cork popping out of a
// flask from the RV, a turbolaser from the Star Destroyer
export function fireSound(kind) {
  if (kind === 'falcon') playClip(CANNON.falcon, { gain: 0.75 }).then((h) => h || playClip('dl44', { gain: 0.8 }));
  else if (kind === 'xwing') playClip(CANNON.xwing, { gain: 0.7 }).then((h) => h || laser());
  else if (kind === 'destroyer') playClip(CANNON.destroyer, { gain: 0.6 }).then((h) => h || laser());
  else if (kind === 'cruiser') rickSound('gun'); // (the show's portal gun, else the match designed for it)
  else {
    const ac = audioContext();
    const out = ac ? output() : null;
    if (!ac || !out) return;
    const t = ac.currentTime + 0.01;
    if (kind === 'rv') {
      blip(ac, out, { type: 'sine', f: 1100, at: t, dur: 0.09, gain: 0.14, glide: 0.3 });
      blip(ac, out, { type: 'triangle', f: 380, at: t + 0.01, dur: 0.12, gain: 0.08, glide: 0.5 });
      return;
    }
    laser();
  }
}

// the X-wing's laser as it was made, before its recording
function laser() {
  const ac = audioContext();
  const out = ac ? output() : null;
  if (!ac || !out) return;
  const t = ac.currentTime + 0.01;
  blip(ac, out, { type: 'sawtooth', f: 1800, at: t, dur: 0.16, gain: 0.07, glide: 0.25, filter: 3000 });
  blip(ac, out, { type: 'square', f: 1200, at: t + 0.02, dur: 0.12, gain: 0.04, glide: 0.3, filter: 2500 });
}

// Into a planet too fast: a deep boom, the blast and the bits coming down
// k: how loud, 0…1 (ship.js's crashLoud, by the speed it went in at); 1 as it always was
export function crashSound(k = 1) {
  const ac = audioContext();
  const out = ac ? output() : null;
  if (!ac || !out || !(k > 0)) return;
  const v = Math.min(1, k);
  const t = ac.currentTime + 0.01;
  const o = ac.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(95, t);
  o.frequency.exponentialRampToValueAtTime(32, t + 1.1);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.5 * v, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + 1.4);
  whoosh(1.4, 1600, 90, 0.32 * v);
  tones(
    [
      [180, 0.05, 0.12],
      [120, 0.2, 0.1],
      [210, 0.38, 0.08],
    ],
    { type: 'square', gain: 0.03 * v },
  );
}

// The Maw's hold on you: a low hum under a rumble, both swelling and
// rising as it pulls harder. set(k) every frame it has you (0 … 1, 0 to let
// it die away), stop() at the end
export function wellSound() {
  const ac = audioContext();
  const out = ac ? output() : null;
  if (!ac || !out) return { set() {}, stop() {} };
  const master = ac.createGain();
  master.gain.value = 0;
  master.connect(out);
  const hum = [38, 57.4].map((f) => {
    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    o.connect(master);
    o.start();
    return o;
  });
  // the rumble: noise, low and slowly breathing
  const rumble = ac.createBufferSource();
  rumble.buffer = noise(ac);
  rumble.loop = true;
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 90;
  lp.Q.value = 2.5;
  const rg = ac.createGain();
  rg.gain.value = 0.9;
  const lfo = ac.createOscillator();
  lfo.frequency.value = 0.35;
  const lg = ac.createGain();
  lg.gain.value = 0.35;
  lfo.connect(lg).connect(rg.gain);
  rumble.connect(lp).connect(rg).connect(master);
  rumble.start();
  lfo.start();
  let alive = true;
  return {
    set(k) {
      if (!alive) return;
      const now = ac.currentTime;
      master.gain.setTargetAtTime(0.32 * k ** 1.4, now, 0.25);
      lp.frequency.setTargetAtTime(90 + 260 * k * k, now, 0.3);
      hum.forEach((o, i) => o.frequency.setTargetAtTime((i ? 57.4 : 38) * (1 + 0.35 * k * k), now, 0.4));
    },
    stop() {
      if (!alive) return;
      alive = false;
      const now = ac.currentTime;
      master.gain.setTargetAtTime(0, now, 0.15);
      for (const n of [...hum, rumble, lfo]) n.stop(now + 0.8);
      setTimeout(() => master.disconnect(), 1000);
    },
  };
}

// Into the black hole, the long way down: a deep swell, a tone that slides
// down and down, slower as it goes (time running slow at the edge, seen
// from outside), and the rush of the disk going round
export function fallSound() {
  const ac = audioContext();
  const out = ac ? output() : null;
  if (!ac || !out) return;
  const t = ac.currentTime + 0.02;
  const swell = ac.createOscillator();
  swell.type = 'sine';
  swell.frequency.setValueAtTime(52, t);
  swell.frequency.exponentialRampToValueAtTime(24, t + 4.4);
  const sg = ac.createGain();
  sg.gain.setValueAtTime(0.0001, t);
  sg.gain.exponentialRampToValueAtTime(0.5, t + 1.6);
  sg.gain.exponentialRampToValueAtTime(0.0001, t + 4.8);
  swell.connect(sg).connect(out);
  const tone = ac.createOscillator();
  tone.type = 'sawtooth';
  tone.frequency.setValueAtTime(760, t);
  tone.frequency.setTargetAtTime(70, t, 1.15);
  const tl = ac.createBiquadFilter();
  tl.type = 'lowpass';
  tl.frequency.setValueAtTime(2400, t);
  tl.frequency.setTargetAtTime(260, t, 1.3);
  const tg = ac.createGain();
  tg.gain.setValueAtTime(0.0001, t);
  tg.gain.exponentialRampToValueAtTime(0.06, t + 0.3);
  tg.gain.setTargetAtTime(0.0001, t + 2.6, 0.45);
  tone.connect(tl).connect(tg).connect(out);
  for (const o of [swell, tone]) {
    o.start(t);
    o.stop(t + 5);
  }
  whoosh(2.8, 260, 2600, 0.15);
}

// Something going past you: a TIE fighter's scream (falling as it passes),
// a TIE Interceptor's own (recordings.js's FLYBY), an X-wing's own pass from
// the films (the recording its boost plays); a ship with no recording of its
// own, its class's designed pass (scripts/audio/engineDesigns.mjs: a match,
// its pitch falling as it goes by), and the rush of air made here if that
// won't play or it has no engine (Birdperson's wings)
const PASS_CLASS = {
  patrol: 'fighter', slave1: 'fighter', tiebomber: 'fighter', ywing: 'fighter', awing: 'fighter',
  freighter: 'freighter', gunship: 'freighter',
  saucer: 'saucer', gromflomite: 'saucer', mortyfighter: 'saucer', squanchship: 'saucer', poopyship: 'saucer', councilship: 'saucer', zigerion: 'saucer',
  suv: 'ground', lowrider: 'ground', pollostruck: 'ground', pestvan: 'ground', beater: 'ground', gusvolvo: 'ground',
};
export const passOf = (kind) => (FLYBY[kind] ? 'own' : kind === 'xwing' ? 'xwingPass' : PASS_CLASS[kind] ?? null);
const rush = () => whoosh(1.1, 400, 1400, 0.12);
export function flybySound(kind) {
  if (kind === 'meeseeks') return; // he says it himself
  if (!FLYBY[kind]) {
    const cls = PASS_CLASS[kind];
    if (kind === 'xwing') playClip('xwingPass', { duration: 2.6, gain: 0.42 }).then((h) => h || rush());
    else if (cls) playFile(layerSrc(cls, 'pass'), { gain: 0.42 }).then((h) => h || rush());
    else rush();
    return;
  }
  // its own scream, a TIE's if that won't play, or one made like it
  const tie = () => playClip('tieScream', { duration: 2.4, gain: 0.7 }).then((h) => h || tieScream());
  if (kind === 'tie') tie();
  else playClip(FLYBY[kind], { duration: 3.2, gain: 0.42 }).then((h) => h || tie()); // (at the TIE’s level, each over its whole pass)
}

function tieScream() {
  const ac = audioContext();
  const out = ac ? output() : null;
  if (!ac || !out) return;
  const t = ac.currentTime + 0.01;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.09, t + 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
  const f = ac.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 4;
  f.frequency.setValueAtTime(1300, t);
  f.frequency.exponentialRampToValueAtTime(520, t + 1.3);
  for (const detune of [0, 14]) {
    const o = ac.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(980 + detune, t);
    o.frequency.exponentialRampToValueAtTime(430 + detune, t + 1.3);
    o.connect(f);
    o.start(t);
    o.stop(t + 1.45);
  }
  f.connect(g).connect(out);
  whoosh(1.2, 2600, 500, 0.1);
}

// A ship shot down: a small, sharp blast
export function popSound() {
  whoosh(0.6, 2000, 200, 0.22);
  tones([[90, 0, 0.25]], { type: 'sine', gain: 0.18 });
}

// Back after a crash: out of a portal (the cruiser), the RV's engine
// turning over and catching, from the show (out of hyperspace, as before, if
// it won't play), or out of hyperspace
export function respawnSound(kind) {
  const exit = () => playClip('hyperspaceExit', { duration: 2 });
  if (kind === 'cruiser') portalSound();
  else if (kind === 'rv') playClip('rvStart', { gain: 0.55, duration: 3.5 }).then((h) => h || exit());
  else exit();
}

// Off the side of a planet
export const bumpSound = () => {
  tones([[140, 0, 0.18]], { type: 'sawtooth', gain: 0.08 });
  whoosh(0.2, 300, 120, 0.12);
};

// A laser hitting your shields: a crackle and a thump
export function hitSound() {
  whoosh(0.35, 3000, 600, 0.2);
  tones([[70, 0, 0.18]], { type: 'sine', gain: 0.2 });
  tones(
    [
      [880, 0, 0.04],
      [660, 0.05, 0.05],
    ],
    { type: 'sawtooth', gain: 0.025 },
  );
}

// Shields nearly gone: two falling alarm tones
export function alarmSound() {
  tones(
    [
      [740, 0, 0.16],
      [520, 0.2, 0.22],
      [740, 0.5, 0.16],
      [520, 0.7, 0.22],
    ],
    { type: 'square', gain: 0.035 },
  );
}

// The guns locking on to a hunter: two quick ticks, the second higher
export function lockSound() {
  tones(
    [
      [1180, 0, 0.05],
      [1560, 0.07, 0.07],
    ],
    { type: 'triangle', gain: 0.035 },
  );
}

// The missile lock's tone (lib/combat/flight/ordnance.js's toneStep, a frame's `t`: { beep, held }): a short beep
// while it acquires, rising and quickening as it fills, then a note held while it's locked; through the master
// volume, so the sound setting mutes it. A frame with nothing (or `quiet`: the map hidden, put away) lets the note go.
let lockNote = null;
export function missileLockSound(t, quiet = false) {
  if (!t.beep && !t.held && !lockNote) return; // (most frames: nothing to play, nothing to let go)
  const ac = audioContext();
  const out = ac ? output() : null;
  if (!quiet && t.beep) tones([[t.beep, 0, 0.045]], { type: 'square', gain: 0.018 });
  const want = Boolean(t.held && !quiet && ac && out);
  if (want && !lockNote) {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'square';
    osc.frequency.value = t.note ?? 1480;
    g.gain.setValueAtTime(0.0001, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.014, ac.currentTime + 0.03);
    osc.connect(g).connect(out);
    osc.start();
    lockNote = { osc, g };
  } else if (!want && lockNote) {
    const { osc, g } = lockNote;
    lockNote = null;
    const at = ac ? ac.currentTime : 0;
    g.gain.cancelScheduledValues(at);
    g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
    osc.stop(at + 0.06);
  }
}

// A missile on you (lib/combat/flight/incoming.js's warnStep, its beat): a two-note warble, falling, through the
// master volume
export function missileWarnSound(hz) {
  tones(
    [
      [hz, 0, 0.06],
      [hz * 0.75, 0.07, 0.07],
    ],
    { type: 'sawtooth', gain: 0.02 },
  );
}

// A hunter's shot going past: a short, thin zap
export function enemyFireSound() {
  tones([[1400, 0, 0.07]], { type: 'sawtooth', gain: 0.012 });
}

// Something big dropping out of hyperspace (or into it)
export function jumpSound(out = false) {
  playClip(out ? 'hyperspaceEnter' : 'hyperspaceExit', { duration: 2.2 });
}

// Pulled out of the pulse drive: the drive's whine dropping away, and a thud
export function interdictSound() {
  whoosh(0.9, 2400, 120, 0.3);
  tones([[60, 0.05, 0.3]], { type: 'sine', gain: 0.28 });
  tones(
    [
      [520, 0.1, 0.1],
      [390, 0.25, 0.14],
    ],
    { type: 'square', gain: 0.03 },
  );
}

// A star flaring: a low rumble that rises, and a deep note under it
export function flareSound() {
  whoosh(2.4, 60, 220, 0.2);
  tones([[48, 0, 1.6]], { type: 'sine', gain: 0.22 });
}

// A rift opening: a hum of two notes, and a rising rush
export function riftSound() {
  tones(
    [
      [110, 0, 2.5],
      [165, 0, 2.5],
    ],
    { type: 'sine', gain: 0.05 },
  );
  whoosh(1.2, 400, 1600, 0.08);
}

// ── the weapons (weapons.js) and the Citadel's siege ──

// changing weapons: a click and a rising chirp
export function switchSound() {
  tones(
    [
      [520, 0, 0.04],
      [880, 0.05, 0.06],
    ],
    { type: 'square', gain: 0.04 },
  );
}

// a heavy round away: a thump and a long rush (the cruiser's grenade, a portal's swirl)
export function launchSound(kind) {
  if (kind === 'cruiser') {
    whoosh(0.5, 400, 2400, 0.16);
    tones([[160, 0, 0.3]], { type: 'sine', gain: 0.12 });
    return;
  }
  whoosh(0.9, 1800, 260, 0.2);
  tones([[110, 0, 0.22]], { type: 'triangle', gain: 0.16 });
}

// the trigger on an empty rack
export function drySound() {
  tones([[220, 0, 0.03]], { type: 'square', gain: 0.03 });
}

// a heavy round going off (big: a generator going with it)
export function boomSound(big = false) {
  whoosh(big ? 1.4 : 0.8, 1600, 90, big ? 0.32 : 0.24);
  tones([[big ? 55 : 75, 0, big ? 0.7 : 0.35]], { type: 'sine', gain: big ? 0.3 : 0.2 });
}

// ── the crew's abilities on foot (footAbilityPlay.js) ──
// Each kind's own as it's used: the Force's rush of air, a charge's toss, a
// rising chime for an overcharge, a quick breath of wind for a sprint, a soft
// chime for a heal; the hop is the portal's own (portalSound). A charge
// going off is boomSound's.
export function abilitySound(kind) {
  if (kind === 'hop') return portalSound();
  if (kind === 'push' || kind === 'repulse') {
    whoosh(0.55, 1400, 160, 0.22);
    tones([[70, 0, 0.28]], { type: 'sine', gain: 0.14 });
  } else if (kind === 'detonator' || kind === 'fulminate') tones([[420, 0, 0.06], [300, 0.05, 0.08]], { type: 'triangle', gain: 0.05 });
  else if (kind === 'overcharge')
    tones(
      [
        [440, 0, 0.1],
        [660, 0.08, 0.1],
        [880, 0.16, 0.24],
      ],
      { type: 'sawtooth', gain: 0.035 },
    );
  else if (kind === 'sprint') whoosh(0.35, 600, 2200, 0.12);
  else if (kind === 'medpack')
    tones(
      [
        [784, 0, 0.14],
        [1046, 0.12, 0.3],
      ],
      { type: 'sine', gain: 0.05 },
    );
}

// ── the ships' powers (shipPowers.js) ──
// Each power's own sound as it goes on, and the moments in it (a torpedo
// away, a shot from Chewie's turret, the crystal going off); the big one
// charged is a rising chime, a power that won't go the empty trigger. The
// words are the crew's (crews.js), on the comms.
export function powerSound(id, what) {
  if (what === 'denied') return drySound();
  if (what === 'ready') {
    tones(
      [
        [660, 0, 0.12],
        [990, 0.1, 0.12],
        [1320, 0.2, 0.32],
      ],
      { type: 'sine', gain: 0.05 },
    );
    return;
  }
  if (what === 'launch') return launchSound(id === 'heisenberg' ? 'rv' : 'xwing');
  if (what === 'blast') return boomSound(true);
  // (a Destroyer's barrage: its turbolasers, the films' own, or the Falcon's way below if it won't play)
  if (what === 'shot' && id === 'barrage') return void playClip(CANNON.destroyer, { gain: 0.5 });
  if (what === 'shot') {
    // Chewie's quad laser: the Falcon's own, from the films, or the quick
    // falling zap made for it, a little lower than an X-wing's
    playClip(CANNON.falcon, { gain: 0.55 }).then((h) => {
      const ac = !h && audioContext();
      const out = ac ? output() : null;
      if (out) blip(ac, out, { type: 'sawtooth', f: 1300, at: ac.currentTime + 0.01, dur: 0.13, gain: 0.045, glide: 0.3, filter: 2600 });
    });
    return;
  }
  if (what !== 'use') return;
  if (id === 'focus') {
    // the Force: a low swell, time going thick
    whoosh(1.6, 180, 900, 0.09);
    tones(
      [
        [98, 0, 1.6],
        [147, 0.06, 1.5],
      ],
      { type: 'sine', gain: 0.08 },
    );
  } else if (id === 'odds') boostSound('falcon', false);
  else if (id === 'portal') portalSound();
  else if (id === 'wubba') {
    // the death ray: a crackling hum for as long as it's on
    tones(
      Array.from({ length: 14 }, (_, i) => [70 + (i % 2) * 6, i * 0.25, 0.3]),
      { type: 'sawtooth', gain: 0.05 },
    );
    whoosh(3.5, 2400, 900, 0.05);
  } else if (playsOf(id) === 'magnets') {
    // the magnet winding up: a rising electric whine (a tractor beam's too)
    const ac = audioContext();
    const out = ac ? output() : null;
    if (!ac || !out) return;
    const t = ac.currentTime + 0.01;
    blip(ac, out, { type: 'square', f: 180, at: t, dur: 1.1, gain: 0.03, glide: 5, filter: 2200 });
    blip(ac, out, { type: 'sine', f: 360, at: t + 0.05, dur: 1.1, gain: 0.05, glide: 4 });
  } else if (id === 'heisenberg') whoosh(0.6, 500, 2200, 0.12); // (the crystal thrown)
}

// a shot into the Citadel's shield: a fizzing hum
export function shieldSound() {
  tones(
    [
      [1240, 0, 0.05],
      [930, 0.03, 0.08],
    ],
    { type: 'sawtooth', gain: 0.025 },
  );
  whoosh(0.25, 4200, 1800, 0.08);
}

// ── Guns on foot ──

// A shot from a gun on foot (gunplay.js's kinds), `soft` for your crewmate's
// (a little further off): a powder gun's crack, its thump and the street
// throwing it back, and the pistol's brass landing; the blasters' recorded
// shot (Han's DL-44), heavier for Chewie's bowcaster; the portal gun's;
// Morty's laser, a quick falling zap; a blade's cut (Luke's) and Artoo's arc.
export function gunSound(gun, { soft = false } = {}) {
  if (isUniqueGun(gun)) return handSound(gun, { soft }); // (the skill tree's four: uniqueSounds.js)
  const ac = audioContext();
  const out = ac ? output() : null;
  if (!ac || !out) return;
  const k = soft ? 0.55 : 1;
  const t = ac.currentTime + 0.005;
  if (gun === 'revolver' || gun === 'pistol') {
    burst(ac, out, { at: t, dur: 0.07, gain: 0.5 * k, type: 'highpass', f: 1800 }); // the crack
    burst(ac, out, { at: t, dur: 0.22, gain: 0.32 * k, type: 'lowpass', f: 900 }); // the blast
    blip(ac, out, { type: 'sine', f: 140, at: t, dur: 0.16, gain: 0.32 * k, glide: 0.35 }); // the thump
    burst(ac, out, { at: t + 0.05, dur: 0.6, gain: 0.05 * k, type: 'bandpass', f: 700, q: 0.6 }); // the echo
    if (gun === 'pistol' && !soft) {
      // the case landing: two light ticks
      for (const [f, at] of [
        [5200, 0.42],
        [6100, 0.53],
        [5600, 0.6],
      ])
        blip(ac, out, { type: 'triangle', f, at: t + at, dur: 0.05, gain: 0.012, glide: 0.92 });
    }
    return;
  }
  if (gun === 'shotgun' || gun === 'sniper' || gun === 'smg') {
    // powder guns of other worlds: a scattergun's boom, a long rifle's crack and its echo, a machine pistol's snap
    const big = gun === 'shotgun' ? 1.4 : gun === 'sniper' ? 1.2 : 0.6;
    burst(ac, out, { at: t, dur: 0.06, gain: 0.5 * k * Math.min(1, big), type: 'highpass', f: gun === 'smg' ? 2400 : 1500 });
    burst(ac, out, { at: t, dur: 0.18 * big, gain: 0.34 * k * big, type: 'lowpass', f: gun === 'shotgun' ? 500 : 800 });
    blip(ac, out, { type: 'sine', f: gun === 'shotgun' ? 70 : 120, at: t, dur: 0.14 * big, gain: 0.3 * k * big, glide: 0.35 });
    if (gun !== 'smg') burst(ac, out, { at: t + 0.06, dur: 0.9 * big, gain: 0.05 * k, type: 'bandpass', f: 600, q: 0.6 }); // the echo off the hills
    return;
  }
  if (gun === 'blaster' || gun === 'bowcaster' || gun === 'a280' || gun === 'dlt19' || gun === 'ee3' || gun === 'westar') {
    // the galaxy's blasters: the DL-44's clip, lighter and higher for the small fast ones
    const light = gun === 'dlt19' || gun === 'westar';
    playClip('dl44', { gain: (light ? 0.5 : 0.8) * k });
    if (light) blip(ac, out, { type: 'sawtooth', f: 2600, at: t, dur: 0.08, gain: 0.05 * k, glide: 0.3, filter: 4000 });
    if (gun === 'bowcaster') blip(ac, out, { type: 'sine', f: 95, at: t, dur: 0.25, gain: 0.28 * k, glide: 0.5 }); // a quarrel's weight
    return;
  }
  if (gun === 'saber') {
    // a blade's cut: its hum swung past, rising and falling as it goes by, and the air it cuts
    blip(ac, out, { type: 'sawtooth', f: 92, at: t, dur: 0.34, gain: 0.16 * k, glide: 1.6, filter: 900 });
    blip(ac, out, { type: 'sine', f: 180, at: t + 0.04, dur: 0.28, gain: 0.1 * k, glide: 0.7 });
    burst(ac, out, { at: t, dur: 0.26, gain: 0.12 * k, type: 'bandpass', f: 1400, q: 1.2 });
    return;
  }
  if (gun === 'arc') {
    // Artoo's arc: a crackle over a buzz
    blip(ac, out, { type: 'square', f: 60, at: t, dur: 0.3, gain: 0.08 * k, glide: 1, filter: 1600 });
    for (let i = 0; i < 5; i++) burst(ac, out, { at: t + i * 0.05, dur: 0.03, gain: 0.18 * k, type: 'highpass', f: 3000 + i * 400 });
    return;
  }
  if (gun === 'portal') {
    playClip('portalGun', { gain: 0.8 * k, duration: 1.4 });
    return;
  }
  if (gun === 'freeze') {
    // the freeze ray: a cold hiss out of the nozzle, a glassy ring over it
    burst(ac, out, { at: t, dur: 0.32, gain: 0.12 * k, type: 'highpass', f: 5200 });
    blip(ac, out, { type: 'sine', f: 3400, at: t, dur: 0.3, gain: 0.05 * k, glide: 0.6 });
    blip(ac, out, { type: 'triangle', f: 5100, at: t + 0.03, dur: 0.22, gain: 0.03 * k, glide: 0.8 });
    return;
  }
  if (gun === 'shrink') {
    // the shrink ray: the old ray gun's warble, falling away
    blip(ac, out, { type: 'sawtooth', f: 1300, at: t, dur: 0.22, gain: 0.05 * k, glide: 0.25, filter: 2600 });
    blip(ac, out, { type: 'sine', f: 900, at: t, dur: 0.24, gain: 0.08 * k, glide: 2.2 });
    return;
  }
  // a laser: a bright zap falling away, a little fizz
  blip(ac, out, { type: 'sawtooth', f: 2400, at: t, dur: 0.13, gain: 0.06 * k, glide: 0.22, filter: 4200 });
  blip(ac, out, { type: 'square', f: 1600, at: t + 0.01, dur: 0.1, gain: 0.03 * k, glide: 0.3, filter: 3000 });
  burst(ac, out, { at: t, dur: 0.08, gain: 0.05 * k, type: 'highpass', f: 4000 });
}

// What Rick's gadgets do to the one they kill (lib/three/gadgetFx.js), by
// the kill's moment: the freeze ray's 'hit' (the ice cracking over them) and
// 'shatter'; the shrink ray's 'hit' (a falling whistle), 'squeak' and 'pop'
export function gadgetSound(gun, ev) {
  if (isUniqueGun(gun)) return handShowSound(gun, ev);
  const ac = audioContext();
  const out = ac ? output() : null;
  if (!ac || !out) return;
  const t = ac.currentTime + 0.005;
  if (gun === 'freeze' && ev === 'hit') {
    for (let i = 0; i < 6; i++) burst(ac, out, { at: t + i * 0.05 + Math.random() * 0.03, dur: 0.04, gain: 0.08, type: 'bandpass', f: 2500 + Math.random() * 2500, q: 4 });
    blip(ac, out, { type: 'sine', f: 220, at: t, dur: 0.5, gain: 0.06, glide: 0.5 });
  } else if (gun === 'freeze' && ev === 'shatter') {
    burst(ac, out, { at: t, dur: 0.35, gain: 0.32, type: 'highpass', f: 2800 });
    burst(ac, out, { at: t, dur: 0.15, gain: 0.2, type: 'lowpass', f: 700 });
    // the shards landing: tinkles, scattered
    for (let i = 0; i < 9; i++) blip(ac, out, { type: 'triangle', f: 2600 + Math.random() * 3600, at: t + 0.08 + Math.random() * 0.6, dur: 0.07, gain: 0.025, glide: 0.9 });
  } else if (gun === 'shrink' && ev === 'hit') {
    blip(ac, out, { type: 'sine', f: 260, at: t, dur: 0.5, gain: 0.1, glide: 7 });
    blip(ac, out, { type: 'square', f: 130, at: t, dur: 0.45, gain: 0.02, glide: 7, filter: 2400 });
  } else if (gun === 'shrink' && ev === 'squeak') {
    blip(ac, out, { type: 'sine', f: 2400, at: t, dur: 0.08, gain: 0.07, glide: 1.4 });
    blip(ac, out, { type: 'sine', f: 2900, at: t + 0.1, dur: 0.1, gain: 0.07, glide: 1.25 });
  } else if (gun === 'shrink' && ev === 'pop') {
    burst(ac, out, { at: t, dur: 0.05, gain: 0.22, type: 'bandpass', f: 1800, q: 1.4 });
    blip(ac, out, { type: 'sine', f: 600, at: t, dur: 0.08, gain: 0.12, glide: 0.3 });
  }
}

// A shot landing near you on foot: a sharp crack of something hit
export function impactSound(near = 1) {
  const ac = audioContext();
  const out = ac ? output() : null;
  if (!ac || !out) return;
  const t = ac.currentTime + 0.005;
  burst(ac, out, { at: t, dur: 0.12, gain: 0.14 * near, type: 'bandpass', f: 2400, q: 0.9 });
  blip(ac, out, { type: 'sine', f: 110, at: t, dur: 0.1, gain: 0.08 * near, glide: 0.5 });
}

// The crackle of the plasma on the way in: two seconds of sparse clicks,
// each a sharp tick dying away, louder or softer at random (made once, and
// looped)
let crackleBuf = null;
function crackle(ac) {
  if (crackleBuf) return crackleBuf;
  const n = ac.sampleRate * 2;
  crackleBuf = ac.createBuffer(1, n, ac.sampleRate);
  const d = crackleBuf.getChannelData(0);
  const tick = Math.round(ac.sampleRate * 0.004);
  for (let k = 0; k < 70; k++) {
    const at = Math.floor(Math.random() * (n - tick));
    const level = 0.3 + Math.random() * 0.7;
    for (let i = 0; i < tick; i++) d[at + i] += (Math.random() * 2 - 1) * level * (1 - i / tick) ** 2;
  }
  return crackleBuf;
}

// Into a planet's air (an entry): the roar of it, noise through a band
// that climbs as it gets hotter, a low rumble under it, and the plasma's
// crackle when it's at its hottest. set(k) every frame of the entry (0 … 1,
// the burn), stop() at the end
export function entrySound() {
  const ac = audioContext();
  const out = ac ? output() : null;
  if (!ac || !out) return { set() {}, stop() {} };
  const master = ac.createGain();
  master.gain.value = 1;
  master.connect(out);
  // the roar: noise through a band, higher and brighter the hotter it is
  const roar = ac.createBufferSource();
  roar.buffer = noise(ac);
  roar.loop = true;
  const band = ac.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 220;
  band.Q.value = 0.7;
  const roarG = ac.createGain();
  roarG.gain.value = 0;
  roar.connect(band).connect(roarG).connect(master);
  // the rumble: the same noise, low (from elsewhere in it, so the two don't
  // move together)
  const rumble = ac.createBufferSource();
  rumble.buffer = noise(ac);
  rumble.loop = true;
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 85;
  lp.Q.value = 1.8;
  const rumbleG = ac.createGain();
  rumbleG.gain.value = 0;
  rumble.connect(lp).connect(rumbleG).connect(master);
  // the crackle, only near the top
  const clicks = ac.createBufferSource();
  clicks.buffer = crackle(ac);
  clicks.loop = true;
  const hp = ac.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 1800;
  const clickG = ac.createGain();
  clickG.gain.value = 0;
  clicks.connect(hp).connect(clickG).connect(master);
  const sources = [roar, rumble, clicks];
  roar.start(0, Math.random() * 1.5);
  rumble.start(0, Math.random() * 1.5);
  clicks.start(0, Math.random() * 1.5);
  let alive = true;
  let last = -1;
  return {
    set(k) {
      if (!alive) return;
      // (only when it's changed enough to hear)
      if (Math.abs(k - last) < 0.005) return;
      last = k;
      const now = ac.currentTime;
      roarG.gain.setTargetAtTime(0.28 * k ** 1.2, now, 0.15);
      band.frequency.setTargetAtTime(220 + 1500 * k ** 1.5, now, 0.2);
      rumbleG.gain.setTargetAtTime(0.7 * k, now, 0.25);
      const hot = Math.min(1, Math.max(0, (k - 0.6) / 0.4));
      clickG.gain.setTargetAtTime(0.3 * hot * hot, now, 0.1);
    },
    stop() {
      if (!alive) return;
      alive = false;
      const now = ac.currentTime;
      master.gain.setTargetAtTime(0, now, 0.1);
      for (const n of sources) n.stop(now + 0.4);
      setTimeout(() => {
        for (const n of [...sources, band, lp, hp, roarG, rumbleG, clickG, master]) n.disconnect();
      }, 500);
    },
  };
}

// Through a planet's ring (ringScene.js): its ice and grit rattling off the hull, a patter of
// sharp high ticks over a breath of hiss, as many and as loud as the share of the ring met (f,
// 0 … 1); through the music planet's, its sitar strings plucked as well (the music room's own
// tanpura, its clip)
export function ringSound(f = 0.5, { pluck = false } = {}) {
  const ac = audioContext();
  const out = ac ? output() : null;
  if (!ac || !out || !(f > 0)) return;
  const k = Math.min(1, f);
  const t = ac.currentTime + 0.005;
  burst(ac, out, { at: t, dur: 0.5, gain: 0.05 * k, type: 'bandpass', f: 5200, q: 0.6 });
  const ticks = Math.round(4 + 22 * k);
  for (let i = 0; i < ticks; i++) {
    const at = t + Math.random() * (0.15 + 0.35 * k);
    burst(ac, out, { at, dur: 0.02 + Math.random() * 0.03, gain: (0.03 + Math.random() * 0.06) * (0.4 + 0.6 * k), type: 'bandpass', f: 3000 + Math.random() * 5000, q: 2.5 });
  }
  if (pluck) playClip('tanpura');
}

// ── a home station's bay, shut on a ship and let out round it (homeBay.js; places/dockStates.js) ──

// the bay's klaxon: one low two-tone whoop, rounded (the scene sounds it again while the lamps go round)
export function bayKlaxon() {
  const ac = audioContext();
  const out = ac ? output() : null;
  if (!ac || !out) return;
  const t = ac.currentTime + 0.02;
  blip(ac, out, { type: 'sawtooth', f: 330, at: t, dur: 0.42, gain: 0.03, glide: 1.45, filter: 1400 });
  blip(ac, out, { type: 'triangle', f: 165, at: t, dur: 0.42, gain: 0.05, glide: 1.45 });
}

// the blast doors on the move: a deep servo groan and the slam of them meeting (or the clunk of them
// opening: `shutting` false)
export function bayDoorSound(shutting = true) {
  const ac = audioContext();
  const out = ac ? output() : null;
  if (!ac || !out) return;
  const t = ac.currentTime + 0.02;
  blip(ac, out, { type: 'sawtooth', f: 52, at: t, dur: 1.15, gain: 0.05, glide: shutting ? 1.25 : 0.8, filter: 380 });
  burst(ac, out, { at: t, dur: 1.1, gain: 0.025, type: 'lowpass', f: 700, q: 0.5, decay: 0.4 });
  burst(ac, out, { at: t + 1.15, dur: 0.5, gain: shutting ? 0.16 : 0.07, type: 'lowpass', f: 260, q: 0.8, decay: 2.5 });
  blip(ac, out, { type: 'sine', f: 70, at: t + 1.15, dur: 0.45, gain: shutting ? 0.14 : 0.06, glide: 0.6 });
}

// the air coming into the bay (`into`) or let out of it: a long hiss, rising or falling
export function bayAirSound(into = true) {
  if (into) whoosh(1.9, 500, 3200, 0.07);
  else whoosh(1.6, 3600, 380, 0.1);
}

// the bay's all clear: pressurised, or open and clear to go
export function bayClearSound() {
  tones(
    [
      [587, 0, 0.18],
      [880, 0.14, 0.34],
    ],
    { type: 'sine', gain: 0.045 },
  );
}

// ── things to do inside a home station (places/homeDo.js, HomeDo.jsx) ──

// a thing used: a lever home, a switch thrown; a heavy clunk and its ring
export function homeUseSound() {
  const ac = audioContext();
  const out = ac ? output() : null;
  if (!ac || !out) return;
  const t = ac.currentTime + 0.01;
  burst(ac, out, { at: t, dur: 0.12, gain: 0.12, type: 'lowpass', f: 420, q: 0.9, decay: 3 });
  blip(ac, out, { type: 'sine', f: 92, at: t, dur: 0.22, gain: 0.1, glide: 0.7 });
  blip(ac, out, { type: 'triangle', f: 660, at: t + 0.03, dur: 0.12, gain: 0.02 });
}

// one of them done: three notes up
export function homeDoneSound() {
  tones(
    [
      [523, 0, 0.14],
      [659, 0.11, 0.14],
      [988, 0.22, 0.4],
    ],
    { type: 'sine', gain: 0.045 },
  );
}

// A ship's running engine, in every place it is flown: the universe map and
// its pockets, the galaxy, the Curve, the galaxy's surface and the cockpits
// (all through universe/sounds.js, which hands this on). Its numbers are
// engineMix.js's, one rule for every ship; this plays them.
//
// Each ship's engine is its recording, looped (public/audio/engines, credited
// in the README there): the X-wing's and the Falcon's from the films, a
// garage-built hum for the cruiser and an old engine for the RV. Each file
// holds three identical periods of its loop and plays the middle one over
// and over, so the encoder's padding at either end never lands in it. The
// X-wing's and the Falcon's are long runs of the films' engines (6 and 7 s,
// from the Star Wars SFX Archive), each with the short loop it had before as
// `was`, which plays if the long one won't.
//
// Under each recording (the mid hum), three layers designed for its class of
// ship (`cls`: scripts/audio/engineDesigns.mjs, matches, labelled as such):
// its body (the low rumble), its afterburner's burn (the high detail, and the
// boost's roar) and its retros (braking). Each ship its own voice: its own
// recording, its own pitch range and its own tone (`rate`, `tone`: the
// X-wing's bright but no longer up to the shrill 12 kHz, the Star
// Destroyer's the Falcon's run two fifths down and dark).
//
// The levels are eased every frame (easeEngine), then each audio parameter
// glides the last stretch (ENGINE_MIX.glide), so a key is never a jump and
// nothing zips; the loops start at the pitch they are asked for, with no dive
// in from the file's own. It plays into the engine bus (lib/audio.js's
// engineOutput), which sits under the effects and dips under a voice.

import { audioContext, engineOutput, loadBuffer } from '../../lib/audio';
import { ENGINE_MIX, easeEngine, engineMix } from './engineMix';

export const ENGINES = {
  xwing: { src: '/audio/engines/xwing-run.mp3', period: 6, was: { src: '/audio/engines/xwing.mp3', period: 0.85 }, gain: 0.55, rate: [0.9, 1.08], tone: [2200, 7500], cls: 'fighter' },
  falcon: { src: '/audio/engines/falcon-run.mp3', period: 7, was: { src: '/audio/engines/falcon.mp3', period: 3.45 }, gain: 0.7, rate: [0.9, 1.06], tone: [900, 5000], cls: 'freighter' },
  cruiser: { src: '/audio/engines/cruiser.mp3', period: 4.1, gain: 0.45, rate: [0.92, 1.1], tone: [1400, 6000], cls: 'saucer' },
  rv: { src: '/audio/engines/rv.mp3', period: 6.4, gain: 0.5, rate: [0.88, 1.06], tone: [800, 4500], cls: 'ground' },
  // (no recording of a capital ship's drive is in the site: the heaviest there is, the Falcon's long run,
  // played two fifths lower and kept dark, so it rumbles where the Falcon roars; under it the capital class's drone)
  destroyer: { src: '/audio/engines/falcon-run.mp3', period: 7, was: { src: '/audio/engines/falcon.mp3', period: 3.45 }, gain: 0.8, rate: [0.6, 0.68], tone: [420, 2000], cls: 'capital' },
};
// the designed layers' loops (each three periods of 2 s, the middle one played) and their levels under the recording
export const LAYER = { period: 2, gain: { body: 0.32, burn: 0.36, retro: 0.26 } };
export const layerSrc = (cls, layer) => `/audio/engines/${cls}-${layer}.mp3`;

// (a parameter's next level: the audio thread eases the last stretch, so a frame's step is never heard as a step)
const glide = (param, v, now) => {
  if (Math.abs(param.value - v) < 1e-4 * Math.max(1, Math.abs(v))) return;
  param.cancelScheduledValues?.(now);
  param.setTargetAtTime(v, now, ENGINE_MIX.glide);
};

// A running engine: set({ speed, boost, on, throttle, rush, warp, burning }) every
// frame, stop() at the end. It's silent for the moment its recordings take
// to load; a layer that won't load is left out.
export function shipEngine(kind) {
  const spec = ENGINES[kind];
  const ac = audioContext();
  const out = ac ? engineOutput() : null;
  if (!spec || !ac || !out) return { set() {}, stop() {}, levels: () => null };
  const master = ac.createGain();
  master.gain.value = 0;
  master.connect(out);
  const tone = ac.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = spec.tone[0];
  tone.Q.value = 0.5;
  const recGain = ac.createGain();
  recGain.gain.value = 0;
  tone.connect(recGain).connect(master);
  // the class's layers, each through its own level (zero till it's heard)
  const layers = { body: ac.createGain(), burn: ac.createGain(), retro: ac.createGain() };
  for (const g of Object.values(layers)) {
    g.gain.value = 0;
    g.connect(master);
  }
  const sources = { rec: null, body: null, burn: null, retro: null };
  let alive = true;
  let eased = null;
  let at = null; // (the audio clock at the last frame: the ease's step)
  let mix = engineMix({ on: false }, spec);
  const bodyRate = (m) => 0.94 + 0.1 * Math.log(m.rate / spec.rate[0]) / Math.max(1e-6, Math.log(spec.rate[1] / spec.rate[0]));
  const apply = (now) => {
    const m = mix;
    glide(master.gain, eased?.on ? 1 : 0, now);
    glide(recGain.gain, m.gain, now);
    glide(tone.frequency, m.tone, now);
    glide(layers.body.gain, m.body * LAYER.gain.body, now);
    glide(layers.burn.gain, m.burn * LAYER.gain.burn, now);
    glide(layers.retro.gain, m.retro * LAYER.gain.retro, now);
    if (sources.rec) glide(sources.rec.playbackRate, m.rate, now);
    if (sources.burn) glide(sources.burn.playbackRate, m.burnRate, now);
    if (sources.body) glide(sources.body.playbackRate, bodyRate(m), now);
  };
  const play = (name, buf, period, into) => {
    if (!alive || !buf) return;
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.loopStart = period;
    src.loopEnd = period * 2;
    // (at the pitch it's asked for from its first sample: no dive in from the file's own)
    src.playbackRate.value = name === 'rec' ? mix.rate : name === 'burn' ? mix.burnRate : name === 'body' ? bodyRate(mix) : 1;
    src.connect(into);
    // (each loop from its own point in the period, so the layers' seams never fall together)
    src.start(ac.currentTime, period * (1 + (name === 'rec' ? 0 : { body: 0.31, burn: 0.57, retro: 0.83 }[name])));
    sources[name] = src;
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
    set(input) {
      if (!alive) return;
      const now = ac.currentTime;
      const dt = at === null ? 0 : now - at;
      at = now;
      eased = easeEngine(eased, input, dt);
      mix = engineMix(eased, spec);
      apply(now);
    },
    // (what each layer is at, and which have loaded: for a browser check, which can read but not hear them)
    levels: () => ({ master: master.gain.value, rec: recGain.gain.value, body: layers.body.gain.value, burn: layers.burn.gain.value, retro: layers.retro.gain.value, rate: sources.rec?.playbackRate.value ?? 0, tone: tone.frequency.value, loaded: Object.keys(sources).filter((k) => sources[k]) }),
    stop() {
      if (!alive) return;
      alive = false;
      const now = ac.currentTime;
      master.gain.cancelScheduledValues?.(now);
      master.gain.setTargetAtTime(0, now, 0.08);
      for (const src of Object.values(sources)) src?.stop(now + 0.5);
      setTimeout(() => master.disconnect(), 700);
    },
  };
}

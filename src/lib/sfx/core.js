// What every sound in src/lib/sfx.js is made with: envelopes, noise, the hall's
// reverb bus, the site's context and master volume (`ready`), the voice a sound
// is asked in (`{ gain, pitch }`, through a pitched stand-in for the context),
// and the guards against a sound doubled (`once`) or fired too fast (`every`).

import { audioContext, output } from '../audio';

export const env = (param, t, points) => {
  param.cancelScheduledValues(t);
  param.setValueAtTime(points[0][1], t + points[0][0]);
  for (let i = 1; i < points.length; i++) {
    const [dt, v, kind] = points[i];
    if (kind === 'lin') param.linearRampToValueAtTime(v, t + dt);
    else param.exponentialRampToValueAtTime(Math.max(v, 0.0001), t + dt);
  }
};

const noiseCache = new WeakMap();
export function noise(ac, seconds = 4, color = 'white') {
  const key = `${color}-${seconds}`;
  // (a pitched sound’s context is a stand-in: cache on the real one)
  let per = noiseCache.get(bare(ac));
  if (!per) noiseCache.set(bare(ac), (per = new Map()));
  if (per.has(key)) return per.get(key);
  const n = Math.floor(ac.sampleRate * seconds);
  const buf = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let b = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (color === 'brown') {
        b = (b + 0.02 * w) / 1.02;
        d[i] = b * 3.5;
      } else d[i] = w;
    }
  }
  per.set(key, buf);
  return buf;
}

export function noiseSource(ac, color, seconds) {
  const src = ac.createBufferSource();
  src.buffer = noise(ac, seconds, color);
  return src;
}

const irCache = new WeakMap();
function hall(acIn, seconds = 3) {
  const ac = bare(acIn);
  if (irCache.has(ac)) return irCache.get(ac);
  const n = Math.floor(ac.sampleRate * seconds);
  const ir = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  }
  const conv = ac.createConvolver();
  conv.buffer = ir;
  irCache.set(ac, conv);
  return conv;
}

// A bus with some reverb, for the big sounds; `level` trims the whole effect.
export function bus(ac, dest, wet = 0.3, level = 1) {
  const input = ac.createGain();
  input.gain.value = level;
  const dry = ac.createGain();
  dry.gain.value = 1;
  const send = ac.createGain();
  send.gain.value = wet;
  input.connect(dry).connect(dest);
  const verb = hall(ac);
  input.connect(send).connect(verb);
  verb.connect(dest);
  return input;
}

export const ready = (ac, dest) => {
  const a = ac ?? audioContext();
  const d = dest ?? (a ? output() : null);
  return a && d ? [a, d] : [null, null];
};

// A sound by force (docs/superpowers/specs/2026-10-08-game-feel-design.md
// §1): every sound below takes `{ gain = 1, pitch = 1 }` as its last
// argument. The gain trims the whole sound through one gain node in front of
// where it goes (clamped to 0…1, so no sound gets louder than it was made;
// at 0 nothing is made at all); the pitch scales every oscillator’s
// frequency and every buffer’s playback rate. Without it, or at 1 and 1, a
// sound is made exactly as it always was.
const bares = new WeakMap(); // a pitched stand-in → the real context
const bare = (ac) => bares.get(ac) ?? ac;
// (only those two keys: a node is never taken for them, though a test’s fake
// gain node is a plain object with a `gain`)
const isVoice = (a) => a != null && typeof a === 'object' && Object.getPrototypeOf(a) === Object.prototype && Object.keys(a).every((k) => k === 'gain' || k === 'pitch');
// the options off the end of a call’s arguments, if they are there
const voiceOf = (args) => (isVoice(args[args.length - 1]) ? args.pop() : null);
const gainOf = (v) => Math.min(1, Math.max(0, Number.isFinite(v?.gain) ? v.gain : 1));

// A param whose every value is scaled by `by`: the instance keeps its own
// class (so an LFO can still be joined to it), with its setters wrapped.
function scaled(p, by) {
  let d = null;
  for (let o = p; o && !d; o = Object.getPrototypeOf(o)) d = Object.getOwnPropertyDescriptor(o, 'value');
  let held = d && 'value' in d ? d.value : undefined;
  const read = d?.get ? () => d.get.call(p) : () => held;
  const write = d?.set
    ? (v) => d.set.call(p, v)
    : (v) => {
        held = v;
      };
  Object.defineProperty(p, 'value', {
    configurable: true,
    get: read,
    set(v) {
      write(v * by);
    },
  });
  for (const m of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime']) {
    const f = p[m];
    if (typeof f === 'function') p[m] = (v, ...rest) => f.call(p, v * by, ...rest);
  }
  const curve = p.setValueCurveAtTime;
  if (typeof curve === 'function') p.setValueCurveAtTime = (vs, ...rest) => curve.call(p, Float32Array.from(vs, (v) => v * by), ...rest);
  // what it already holds (an oscillator’s 440, a buffer’s rate of 1)
  write(read() * by);
  return p;
}

// The context a pitched sound is made in: the same context, whose
// oscillators and buffer sources come out with their pitch params scaled.
function pitched(ac, by) {
  const made = { createOscillator: 'frequency', createBufferSource: 'playbackRate' };
  const stand = new Proxy(ac, {
    get(t, k) {
      const v = t[k];
      if (typeof v !== 'function') return v;
      if (made[k]) {
        return (...args) => {
          const node = v.apply(t, args);
          if (node?.[made[k]]) scaled(node[made[k]], by);
          return node;
        };
      }
      return v.bind(t);
    },
  });
  bares.set(stand, ac);
  return stand;
}

// Makes `fn` with its voice, resolving context, destination and start time once.
function voiced(fn, args, voice) {
  const [ac, dest] = ready(args[0], args[1]);
  if (!ac) return 0;
  const t = ac.currentTime + (args[2] ?? 0);
  if (!voice) return fn(ac, dest, t, ...args.slice(3));
  const gain = gainOf(voice);
  const pitch = Number.isFinite(voice.pitch) && voice.pitch > 0 ? voice.pitch : 1;
  if (gain === 1 && pitch === 1) return fn(ac, dest, t, ...args.slice(3));
  let out = dest;
  if (gain < 1) {
    out = ac.createGain();
    out.gain.value = gain;
    out.connect(dest);
  }
  return fn(pitch === 1 ? ac : pitched(ac, pitch), out, t, ...args.slice(3));
}

// The same sound asked for twice within a quarter second plays once (React's
// development mode runs effects twice; a double-click shouldn't double a boom).
const lastPlayed = new Map();
export const once = (name, fn) =>
  function play(...args) {
    const voice = voiceOf(args);
    // (silent: nothing to make, and no turn of the throttle used up)
    if (voice && gainOf(voice) <= 0) return 0;
    if (!args[0]) {
      const now = performance.now();
      if (now - (lastPlayed.get(name) ?? -1e9) < 250) return 0;
      lastPlayed.set(name, now);
    }
    return voiced(fn, args, voice);
  };

// (a sound driven into soft clipping, so its harmonics carry it on laptop and
// phone speakers, which can't play its fundamental: the jump, the saber)
export const softClip = (k) => {
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.tanh(k * x) / Math.tanh(k);
  }
  return curve;
};

// A sound that fires faster than once()'s quarter second allows: at most once in `ms`.
export const every = (ms, fn) => {
  let last = -1e9;
  return (...args) => {
    const voice = voiceOf(args);
    if (voice && gainOf(voice) <= 0) return 0;
    const now = performance.now();
    if (!args[0] && now - last < ms) return 0;
    last = now;
    return voiced(fn, args, voice);
  };
};

// Shared WebAudio voice builders: identical node graphs and scheduled envelopes
// without hand-wiring createOscillator / createBiquadFilter / createGain per cue.
export function biquad(ac, t, { type, freq, q, gain }) {
  const f = ac.createBiquadFilter();
  f.type = type;
  if (Array.isArray(freq)) env(f.frequency, t, freq);
  else if (freq != null) f.frequency.value = freq;
  if (q != null) f.Q.value = q;
  if (gain != null) f.gain.value = gain;
  return f;
}

export function gainEnv(ac, t, gain) {
  const g = ac.createGain();
  if (Array.isArray(gain)) env(g.gain, t, gain);
  else if (gain != null) g.gain.value = gain;
  return g;
}

function wire(ac, src, dest, t, stop, { filter, shaper, gain, pan, start = t, offset, dur } = {}) {
  let node = src;
  if (shaper) {
    const ws = ac.createWaveShaper();
    ws.curve = shaper.curve ?? shaper;
    if (shaper.oversample) ws.oversample = shaper.oversample;
    node = node.connect(ws);
  }
  const f = filter ? biquad(ac, t, filter) : null;
  if (f) node = node.connect(f);
  const g = gain != null ? gainEnv(ac, t, gain) : null;
  if (g) node = node.connect(g);
  if (pan != null && ac.createStereoPanner) {
    const p = ac.createStereoPanner();
    if (Array.isArray(pan)) env(p.pan, t, pan);
    else p.pan.value = pan;
    node = node.connect(p);
  }
  node.connect(dest);
  if (dur !== undefined) src.start(start, offset ?? 0, dur);
  else if (offset !== undefined) src.start(start, offset);
  else src.start(start);
  if (stop !== undefined) src.stop(stop);
  return { src, filter: f, gain: g };
}

export function tone(ac, dest, t, stop, { type, freq, detune, ...rest } = {}) {
  const o = ac.createOscillator();
  if (type) o.type = type;
  if (detune != null) o.detune.value = detune;
  if (Array.isArray(freq)) env(o.frequency, t, freq);
  else if (freq != null) o.frequency.value = freq;
  return wire(ac, o, dest, t, stop, rest);
}

export function burst(ac, dest, t, stop, { color = 'white', len = 1, buffer, ...rest } = {}) {
  let src;
  if (buffer) {
    src = ac.createBufferSource();
    src.buffer = buffer;
  } else src = noiseSource(ac, color, len);
  return wire(ac, src, dest, t, stop, rest);
}

export function lfo(ac, param, t, stop, freq, depth, start = t) {
  const o = ac.createOscillator();
  if (Array.isArray(freq)) env(o.frequency, t, freq);
  else o.frequency.value = freq;
  const g = ac.createGain();
  g.gain.value = depth;
  o.connect(g).connect(param);
  o.start(start);
  o.stop(stop);
  return o;
}

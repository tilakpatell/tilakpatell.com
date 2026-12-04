// The tabla, played from real strokes: dio_333's recordings (CC0, from Sonic
// Pi's sample library), one sprite of 25 takes (./tablaSprite.js). Each take
// of the dayan is retuned from the note heard in it, so Na, Ta, Tin and Tun
// all ring at Sa, and the bayan to Sa or Pa below it; each bol takes the next
// of its takes with a hand's small differences in time, level and pitch.
// Under an open stroke the drum's own modes ring on, modelled, since the
// recorded drum is a dry one. A closed stroke stops what its drum was
// ringing, as the hand does. The two drums sit a little apart, the bayan
// with its overtones brought up so a small speaker has something of it to
// play, and the pair is pressed together gently on the way out. The rules
// (which take, how tuned, the ring, where a tihai falls) are in ./tablaRules.js.
//
// If the recordings can't load, the drums are synthesised from their modes
// instead, so a stroke never goes silent.

import { audioContext, prefetch } from '../../lib/audio';
import { decode, mix } from './room';
import { sa } from './tuning';
import { TABLA_SLOTS, TABLA_URL } from './tablaSprite';
import { BOLS, LAYA, STROKES, TAALS, accent, alignStart, bayanLift, bayanTarget, beatBols, dayanTarget, fadeFor, humanize, planTihai, rateFor, ringOf, rng, takeFor } from './tablaRules';

export { BOLS, LAYA, TAALS };

// ── Loading ────────────────────────────────────────────────────────────────
let sprite = null; // Promise<{ buf, starts }>
let ready = null; // the same, once it has arrived
let failedAt = -Infinity; // when the recordings last failed to load with sound on

// `ac` is the live context, when there is one; without it the strokes are
// decoded offline, ahead of the first click.
function load(ac = null) {
  if (!sprite) {
    sprite = prefetch(TABLA_URL)
      .then((bytes) => decode(bytes, ac))
      .then((buf) => {
        const data = buf.getChannelData(0);
        const starts = {};
        for (const [name, [at, dur]] of Object.entries(TABLA_SLOTS)) starts[name] = alignStart(data, buf.sampleRate, at, dur);
        ready = { buf, starts };
        return ready;
      })
      .catch((e) => {
        sprite = null; // try again next time
        if (ac) failedAt = performance.now();
        throw e;
      });
  }
  return sprite;
}
const failing = () => performance.now() - failedAt < 8000;

// Fetch and decode the strokes ahead of the first one (on scroll, say). Needs
// no click: nothing starts playing.
export const warmTabla = () => load().catch(() => null);

// ── The mix ────────────────────────────────────────────────────────────────
// Measured before this was built (a Teentaal theka, dry): the bayan's strokes
// peaked at a third of the dayan's, nearly two thirds of the energy lay under
// 160 Hz where a laptop or a phone plays nothing, and one part in a hundred
// above 2 kHz, where the fingers are heard.
let bus = null; // { dayan, bayan }: where each drum's strokes go
const placed = (ac, at) => {
  if (!ac.createStereoPanner) return ac.createGain();
  const p = ac.createStereoPanner();
  p.pan.value = at;
  return p;
};
const eq = (ac, type, hz, db, q = 0.8) => {
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.value = hz;
  f.gain.value = db;
  f.Q.value = q;
  return f;
};
// a soft, lopsided bend: it adds the octave and the twelfth over whatever goes through it
function overtones() {
  const n = 1024;
  const curve = new Float32Array(n);
  const zero = Math.tanh(0.25);
  for (let i = 0; i < n; i++) curve[i] = Math.tanh(((i / (n - 1)) * 2 - 1) * 2.2 + 0.25) - zero;
  return curve;
}
function out(ac) {
  if (bus) return bus;
  const sum = ac.createGain();
  sum.gain.value = 0.62;
  // nothing a drum makes is down here
  const rumble = eq(ac, 'highpass', 34, 0, 0.7);
  // pressed together gently: a hard Ta no longer stands so far over the bass, and the rings come up
  const glue = ac.createDynamicsCompressor();
  glue.threshold.value = -14;
  glue.knee.value = 8;
  glue.ratio.value = 2;
  glue.attack.value = 0.012; // slow enough to let the finger through
  glue.release.value = 0.16;
  sum.connect(rumble).connect(glue).connect(mix(ac));
  // the dayan, on the player's right: the crack of the rim and the air above it brought up
  const dayan = ac.createGain();
  dayan.gain.value = 1.12;
  dayan.connect(eq(ac, 'peaking', 3400, 3, 0.9)).connect(eq(ac, 'highshelf', 7000, 3)).connect(placed(ac, 0.16)).connect(sum);
  // the bayan, on the left, a little warmer low down
  const bayan = ac.createGain();
  bayan.gain.value = 1.15;
  const left = placed(ac, -0.16);
  bayan.connect(eq(ac, 'lowshelf', 140, 1.5)).connect(left).connect(sum);
  // and its overtones, made from the stroke itself: what a small speaker can play of a 90 Hz drum
  const push = ac.createGain();
  push.gain.value = 3.5;
  const bent = ac.createWaveShaper();
  bent.curve = overtones();
  bent.oversample = '2x';
  const over = ac.createGain();
  over.gain.value = 0.22;
  // only what was added: the note itself is taken out again, twice over, and the fizz above it
  bayan.connect(push).connect(bent).connect(eq(ac, 'highpass', 185, 0, 0.7)).connect(eq(ac, 'highpass', 185, 0, 0.7)).connect(eq(ac, 'lowpass', 900, 0, 0.7)).connect(over).connect(left);
  bus = { dayan, bayan };
  return bus;
}

// What is ringing on each drum, so a closed stroke can stop it.
const ringing = { dayan: [], bayan: [] };
const counts = {};
const hand = rng((Date.now() & 0xffff) || 1);
const hush = (v, t, over) => v.gains.forEach((g) => g.gain.setTargetAtTime(0, t, over));

function choke(drum, t) {
  const list = ringing[drum];
  for (const v of list) if (v.at < t) hush(v, t, 0.022);
  ringing[drum] = list.filter((v) => v.at >= t);
}

// One take, at time t. Returns the voice, so a gumki can bend it.
function sound(ac, name, t, vel, rate, dest, ringOn) {
  const { buf, starts } = ready;
  const [, dur] = TABLA_SLOTS[name];
  const src = ac.createBufferSource();
  src.buffer = buf;
  src.playbackRate.setValueAtTime(rate, t);
  // softer strokes are darker, as a lighter finger excites fewer overtones
  const tone = ac.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 2400 + 15000 * vel * vel;
  tone.Q.value = 0.3;
  const g = ac.createGain();
  const end = t + dur / rate;
  g.gain.setValueAtTime(vel, t);
  // a take cut short in the recording ends on a fade, not a click
  g.gain.setValueAtTime(vel, end - fadeFor(dur / rate));
  g.gain.linearRampToValueAtTime(0, end);
  src.connect(tone).connect(g).connect(dest);
  src.start(t, starts[name], dur);
  src.stop(end + 0.05);
  const v = { src, gains: [g], at: t, rate, last: src };
  if (ringOn) {
    const list = ringing[ringOn];
    list.push(v);
    // a drum carries three rings at most; older ones have faded into the new
    if (list.length > 3) hush(list.shift(), t, 0.08);
  }
  return v;
}

// The drum's own modes ringing on under an open stroke (tablaRules RING), each
// a pair a hair apart, as a skin that isn't quite even beats against itself.
// They belong to the stroke's voice, so a closed stroke stops them with it.
function ringAfter(ac, v, part, t, vel, f, cents, dest) {
  const modes = ringOf(part, vel);
  if (!modes.length) return;
  const g = ac.createGain();
  g.connect(dest);
  v.gains.push(g);
  let longest = null;
  for (const m of modes) {
    for (const [off, share] of [[-1.2, 0.8], [1.6, 0.2]]) {
      const o = ac.createOscillator();
      o.frequency.value = f * m.mul;
      o.detune.value = cents + off;
      const e = ac.createGain();
      // it comes up behind the stroke, not with it: the finger is the recording's
      e.gain.setValueAtTime(0, t);
      e.gain.linearRampToValueAtTime(m.level * share, t + 0.014);
      e.gain.setTargetAtTime(0, t + 0.014, m.t60 / 6.9);
      o.connect(e).connect(g);
      o.start(t);
      o.stop(t + m.t60 * 1.3 + 0.05);
      if (!longest || m.t60 > longest.t60) longest = { o, t60: m.t60 };
    }
  }
  v.last = longest.o;
}

function stroke(ac, part, t, vel, cents, dest) {
  const s = STROKES[part];
  counts[part] = (counts[part] || 0) + 1;
  const name = takeFor(part, counts[part] - 1);
  if (s.closed) choke(s.drum, t + 0.001);
  const rate = rateFor(s.drum, sa(), name) * 2 ** (cents / 1200);
  const level = Math.min(1.2, vel * s.gain);
  const v = sound(ac, name, t, level, rate, dest[s.drum], s.ring ? s.drum : null);
  if (s.ring && s.drum === 'dayan') ringAfter(ac, v, part, t, level, dayanTarget(sa()), cents, dest.dayan);
  // gone from the drum's rings once the last of it has sounded
  if (s.ring)
    v.last.onended = () => {
      const i = ringing[s.drum].indexOf(v);
      if (i >= 0) ringing[s.drum].splice(i, 1);
    };
  return v;
}

// Listeners for each bol as it sounds (the music planet's tabla shows them).
const bolListeners = new Set();
export const onTablaBol = (fn) => {
  bolListeners.add(fn);
  return () => bolListeners.delete(fn);
};
function heard(ac, bol, at) {
  if (!bolListeners.size) return;
  setTimeout(() => bolListeners.forEach((fn) => fn(bol)), Math.max(0, (at - ac.currentTime) * 1000));
}

// Play a bol at `when` seconds from now. `gumki` plays the bayan's lifting Ge;
// `lift` leans the heel of the hand into the bayan after the stroke, so its
// pitch rises that many semitones and settles back (a theka's own sway).
// Returns a handle whose bend(semitones) pulls the bayan's pitch up as the
// heel of the hand presses (the gumki), or null if there is no sound.
export function playBol(bol, { when = 0, vel = 0.9, gumki = false, human = true, lift = 0 } = {}) {
  const ac = audioContext();
  const parts = BOLS[bol];
  if (!ac || !parts) return null;
  const dest = out(ac);
  const h = human ? humanize(hand) : { dt: 0, vel: 1, cents: 0 };
  const t = Math.max(ac.currentTime + 0.003, ac.currentTime + when + h.dt);
  const go = () => {
    const at = Math.max(t, ac.currentTime + 0.003);
    if (at - t > 0.25) return null; // arrived too late to belong to its beat
    let bayan = null;
    for (const p of parts) {
      const part = gumki && p === 'ge' ? 'gumki' : p;
      const v = stroke(ac, part, at, vel * h.vel, h.cents, dest);
      if (STROKES[part].drum === 'bayan') bayan = v;
    }
    if (bayan && lift > 0 && STROKES[parts[parts.length - 1]].ring) {
      const r = bayan.src.playbackRate;
      r.setValueAtTime(bayan.rate, at + 0.05);
      r.linearRampToValueAtTime(bayan.rate * 2 ** (lift / 12), at + 0.19);
      r.setTargetAtTime(bayan.rate, at + 0.21, 0.09);
    }
    heard(ac, bol, at);
    return bayan;
  };
  if (ready) {
    const bayan = go();
    return bayan ? bend(ac, bayan) : { bend() {} };
  }
  // the recordings failed a moment ago: synthesise, and leave them be for a while
  if (failing()) {
    synthBol(ac, parts, t, vel, gumki);
    return { bend() {} };
  }
  // not loaded yet: load, then play (late by the decode at most); synthesise if it fails
  const handle = { voice: null, bend: (st) => handle.voice && bend(ac, handle.voice).bend(st) };
  load(ac)
    .then(() => {
      handle.voice = go();
    })
    .catch(() => synthBol(ac, parts, Math.max(t, ac.currentTime + 0.003), vel, gumki));
  return handle;
}

function bend(ac, v) {
  return {
    bend(semitones) {
      const target = v.rate * 2 ** (Math.max(0, Math.min(7, semitones)) / 12);
      v.src.playbackRate.cancelScheduledValues(ac.currentTime);
      v.src.playbackRate.setTargetAtTime(target, ac.currentTime, 0.06);
    },
  };
}

// ── The theka ──────────────────────────────────────────────────────────────
let theka = null;
export const thekaPlaying = () => Boolean(theka);

// Plays a taal's theka on a loop. `onBeat(i)` is called as each beat sounds;
// `onTihai(state)` with 'set' when a tihai has been placed and 'landed' when
// it falls on sam.
export function startTheka(taalId, bpm, onBeat, { laya = 'thah', onTihai } = {}) {
  const ac = audioContext();
  if (!ac || !TAALS[taalId]) return false;
  stopTheka();
  load(ac).catch(() => null);
  out(ac);
  const state = {
    taal: TAALS[taalId],
    bpm,
    laya: LAYA[laya] || 1,
    beat: 0,
    next: ac.currentTime + 0.12,
    timers: [],
    onBeat,
    onTihai,
    wantTihai: false,
    tihai: null, // { cycle, plan }
    last: null, // the last beat scheduled: { at, beat }
    interval: 0,
  };
  const n = () => state.taal.theka.length;
  const notify = (fn, at) => {
    state.timers.push(setTimeout(fn, Math.max(0, (at - ac.currentTime) * 1000)));
    if (state.timers.length > 48) state.timers.splice(0, 24);
  };
  const schedule = () => {
    while (state.next < ac.currentTime + 0.14) {
      const len = 60 / state.bpm;
      const cycle = Math.floor(state.beat / n());
      const i = state.beat % n();
      // place a tihai in this cycle if it still fits, else in the next
      if (state.wantTihai && !state.tihai) {
        const plan = planTihai(n());
        state.tihai = { cycle: i <= plan.start ? cycle : cycle + 1, plan };
        state.wantTihai = false;
        notify(() => state.onTihai?.('set'), state.next);
      }
      const T = state.tihai;
      let bols = beatBols(state.taal, i, state.laya);
      let extra = [];
      if (T && T.cycle === cycle) {
        // the theka gives way where the tihai begins; the tihai's strokes in this beat
        bols = bols.filter(([o]) => i + o < T.plan.start - 1e-9);
        extra = T.plan.events.filter(([p]) => p >= i && p < i + 1).map(([p, b]) => [p - i, b, 0.95]);
      } else if (T && T.cycle + 1 === cycle && i === 0) {
        // the tihai's last Dha is sam: one stroke, the strongest of the cycle
        bols = [[0, 'Dha', 1.12]];
        state.tihai = null;
        notify(() => state.onTihai?.('landed'), state.next);
      }
      for (const [o, b, v] of [...bols, ...extra]) {
        const vel = (v ?? accent(state.taal, i)) * (o === 0 ? 1 : 0.9);
        // the bayan leans into the beat, where there is time for it to
        const lift = o === 0 && len > 0.3 ? bayanLift(state.taal, i, hand) : 0;
        playBol(b, { when: state.next - ac.currentTime + o * len, vel, lift });
      }
      const at = state.next;
      notify(() => state.onBeat?.(i), at);
      state.last = { at, beat: state.beat };
      state.next += len;
      state.beat++;
    }
  };
  schedule();
  state.interval = setInterval(schedule, 25);
  theka = state;
  return true;
}

// The theka's beat, for playing along with it (the sitar's chikari): the last
// beat scheduled (`beat`, counted from the first, sounding at `at` on the audio
// clock), how long a beat is now, the laya and the taal. Null when it's quiet.
export function thekaGrid() {
  if (!theka?.last) return null;
  const { last, next, laya, taal } = theka;
  return { at: last.at, beat: last.beat, len: next - last.at, laya, taal };
}

export function setThekaTempo(bpm) {
  if (theka) theka.bpm = bpm;
}

export function setThekaLaya(laya) {
  if (theka) theka.laya = LAYA[laya] || 1;
}

// End the cycle (or the next, if this one is too far gone) with a tihai.
export function tihai() {
  if (!theka || theka.tihai) return false;
  theka.wantTihai = true;
  return true;
}

export function stopTheka() {
  if (!theka) return;
  clearInterval(theka.interval);
  theka.timers.forEach(clearTimeout);
  theka = null;
}

// ── The fallback: drums from their modes ───────────────────────────────────
// Only if the recordings can't load. The dayan's black syahi makes its first
// modes whole-number multiples of its pitch; each stroke is a few of them.
let noiseBuf = null;
const MODES = {
  na: { modes: [[1, 0.22, 0.16], [2, 1, 0.5], [3, 0.62, 0.34], [4, 0.4, 0.24]], click: 0.5 },
  ta: { modes: [[1, 0.3, 0.2], [2, 1, 0.45], [3, 0.4, 0.3]], click: 0.45 },
  tin: { modes: [[1, 0.42, 0.26], [2, 0.9, 0.42], [3, 0.42, 0.28], [4, 0.2, 0.18]], click: 0.25 },
  tun: { modes: [[1, 1, 0.9], [2, 0.42, 0.45], [3, 0.22, 0.3]], click: 0.15 },
  ti: { modes: [[1, 0.3, 0.05], [2, 0.32, 0.04]], click: 0.9, closed: true },
  te: { modes: [[1, 0.3, 0.05], [2, 0.3, 0.04]], click: 0.9, closed: true },
  ra: { modes: [[1, 0.22, 0.04], [2, 0.24, 0.035]], click: 0.6, closed: true },
  tak: { modes: [[2, 0.5, 0.06], [3, 0.3, 0.05]], click: 0.7, closed: true },
};

function synthBol(ac, parts, t, vel, gumki) {
  const dest = out(ac);
  if (!noiseBuf) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const f = dayanTarget(sa());
  for (const p of parts) {
    if (p === 'ge' || p === 'ga' || p === 'gumki') synthGe(ac, dest.bayan, t, bayanTarget(sa()), vel, gumki || p === 'gumki');
    else if (p === 'ke') noise(ac, dest.bayan, t, vel, 650, 0.06, 'lowpass');
    else synthDayan(ac, dest.dayan, t, f, MODES[p] || MODES.na, vel);
  }
}

function synthDayan(ac, dest, t, f, spec, vel) {
  for (const [mul, level, decay] of spec.modes) {
    const o = ac.createOscillator();
    o.frequency.value = f * mul;
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level * vel * 0.32, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay * 3);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + decay * 3 + 0.02);
  }
  noise(ac, dest, t, spec.click * vel * 0.6, spec.closed ? 1800 : 3200, spec.closed ? 0.045 : 0.012, 'bandpass');
}

function synthGe(ac, dest, t, f, vel, gumki) {
  const o = ac.createOscillator();
  o.frequency.setValueAtTime(f * 1.14, t);
  o.frequency.exponentialRampToValueAtTime(f, t + 0.07);
  if (gumki) o.frequency.exponentialRampToValueAtTime(f * 1.32, t + 0.42);
  const g = ac.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.5 * vel, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + 1.15);
  noise(ac, dest, t, vel * 0.5, 420, 0.06, 'lowpass');
}

function noise(ac, dest, t, vel, freq, len, type) {
  const src = ac.createBufferSource();
  src.buffer = noiseBuf;
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = 0.9;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.5 * vel, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(f).connect(g).connect(dest);
  src.start(t, Math.random() * 0.5);
  src.stop(t + len + 0.01);
}

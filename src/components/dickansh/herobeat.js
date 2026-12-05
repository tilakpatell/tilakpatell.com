// The hype, made here: no recording, every sound synthesised in the site’s
// one Web Audio context (lib/audio), so the site’s sound setting mutes it.
// A drum for each second of the count over a riser, an air horn and a bass
// drop for the boom, and a beat of its own for the party: kick, clap, hats,
// a dhol’s dhum and ta, a bass line, 128 to the minute, going round the
// synth loop's sections (./beatclock.js SYNTH): a groove, a build (the dhol
// rolling faster under a riser, the bass gone at its end, a beat's silence),
// the drop (the boom and the horn, the dhol doubled), a break (no kick).
//
// createBeat() → { count(n), boom(), horn(), loop(on), time(), stop() }
// time(): seconds into the loop as heard (null when it isn't playing), for
// ./beatclock.js's clockAt(synthMap(BPM), time).
// Call it in a click (the browser lets sound start only after one).

import { audioContext, output } from '../../lib/audio';
import { synthSection } from './beatclock';

export const BPM = 128;
const STEP = 60 / BPM / 4; // a sixteenth
// the beat, a bar of sixteen steps: k kick, c clap, h hat, d dhol’s dhum, t its ta
const BAR = ['kd', 'h', 't', 'h', 'ch', 'h', 'dt', 'h', 'kd', 'h', 't', 'ht', 'ch', 'dh', 't', 'h'];
// the bass, a note every eighth (semitones above A1; null a rest)
const BASS = [0, null, 0, 3, null, 5, 7, null, 0, null, 0, 10, null, 7, 5, 3];

export function createBeat() {
  const ac = audioContext();
  const out = output();
  if (!ac || !out) return { count() {}, boom() {}, horn() {}, loop() {}, time: () => null, stop() {} };
  const bus = ac.createGain();
  bus.gain.value = 0.55;
  bus.connect(out);
  const noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const live = new Set();
  const own = (node, end) => {
    live.add(node);
    node.onended = () => live.delete(node);
    node.start?.(ac.currentTime + 0);
    node.stop?.(end);
    return node;
  };

  const env = (at, peak, attack, decay) => {
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    g.connect(bus);
    return g;
  };
  const tone = (type, f0, f1, at, peak, decay, glide = decay) => {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, at);
    o.frequency.exponentialRampToValueAtTime(f1, at + glide);
    o.connect(env(at, peak, 0.004, decay));
    o.start(at);
    o.stop(at + decay + 0.05);
    live.add(o);
    o.onended = () => live.delete(o);
  };
  const hiss = (at, peak, decay, type, freq, q = 1) => {
    const s = ac.createBufferSource();
    s.buffer = noise;
    const f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    s.connect(f);
    f.connect(env(at, peak, 0.002, decay));
    s.start(at, Math.random());
    s.stop(at + decay + 0.05);
    live.add(s);
    s.onended = () => live.delete(s);
  };
  const kick = (at, k = 1) => tone('sine', 160, 42, at, 0.9 * k, 0.34, 0.12);
  const clap = (at) => [0, 0.011, 0.023].forEach((d) => hiss(at + d, 0.35, 0.12, 'bandpass', 1400, 0.9));
  const hat = (at) => hiss(at, 0.1, 0.05, 'highpass', 7500);
  const dhum = (at) => tone('sine', 110, 62, at, 0.75, 0.45, 0.2);
  const ta = (at) => {
    tone('triangle', 420, 380, at, 0.25, 0.09);
    hiss(at, 0.22, 0.07, 'bandpass', 2600, 2);
  };
  // the air horn: detuned saws through a growl, a scoop up into the note
  const horn = (at = ac.currentTime + 0.01) => {
    const shaper = ac.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i / 255) * 2 - 1;
      curve[i] = Math.tanh(x * 3);
    }
    shaper.curve = curve;
    const band = ac.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1100;
    band.Q.value = 0.7;
    shaper.connect(band);
    const blasts = [
      [0, 0.16],
      [0.2, 0.16],
      [0.4, 0.55],
    ];
    for (const [d, len] of blasts) {
      const g = env(at + d, 0.3, 0.01, len);
      band.connect(g);
      for (const f of [466, 469, 233, 699]) {
        const o = ac.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(f * 0.85, at + d);
        o.frequency.exponentialRampToValueAtTime(f, at + d + 0.05);
        const pre = ac.createGain();
        pre.gain.value = 0.25;
        o.connect(pre);
        pre.connect(shaper);
        o.start(at + d);
        o.stop(at + d + len + 0.05);
        live.add(o);
        o.onended = () => live.delete(o);
      }
    }
  };

  let riser = null;
  let timer = null;
  let next = 0;
  let step = 0;
  let t0 = null; // (when the loop's first step sounds, on the audio clock)
  // a riser of filtered noise from `at`, `len` seconds long, sweeping up
  const sweep = (at, len, peak = 0.32) => {
    const s = ac.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 2.5;
    f.frequency.setValueAtTime(250, at);
    f.frequency.exponentialRampToValueAtTime(8000, at + len);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + len - 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len + 0.02);
    s.connect(f);
    f.connect(g);
    g.connect(bus);
    s.start(at);
    s.stop(at + len + 0.1);
    live.add(s);
    s.onended = () => live.delete(s);
  };
  // one sixteenth of the loop, as its section plays it
  const play = (at, n) => {
    const bar = Math.floor(n / 16);
    const i = n % 16;
    const sec = synthSection(bar);
    const into = bar - sec.start; // bars into the section
    const hits = BAR[i];
    const note = i % 2 === 0 ? BASS[(n / 2) % 16] : null;
    if (sec.kind === 'build') {
      if (into === 0 && i === 0) sweep(at, sec.len * 16 * STEP);
      const last = into === sec.len - 1;
      // the roll: eighths, then sixteenths, then everything, louder as it goes
      const every = into < sec.len / 2 ? 2 : 1;
      if (i % every === 0 && !(last && i >= 12)) {
        ta(at);
        if (last || into >= sec.len - 2) ta(at + STEP / 2);
      }
      if (into < sec.len - 2) {
        if (i % 4 === 0) kick(at, 0.8);
        if (note !== null) tone('sawtooth', 55 * 2 ** (note / 12), 55 * 2 ** (note / 12), at, 0.14, STEP * 1.8);
      }
      if (hits.includes('h') && !last) hat(at);
      return;
    }
    if (sec.kind === 'break') {
      if (hits.includes('h')) hat(at);
      if (hits.includes('t')) ta(at);
      if (i === 0 && into % 2 === 0) dhum(at);
      return;
    }
    if (sec.kind === 'drop' && into === 0 && i === 0) {
      tone('sine', 90, 28, at, 1, 1.6, 1.4);
      hiss(at, 0.6, 1.8, 'highpass', 3000);
      horn(at + 0.02);
    }
    if (hits.includes('k')) kick(at, sec.kind === 'drop' ? 1.15 : 1);
    if (hits.includes('c')) clap(at);
    if (hits.includes('h')) hat(at);
    if (hits.includes('d') || (sec.kind === 'drop' && i % 4 === 2)) dhum(at);
    if (hits.includes('t')) ta(at);
    if (note !== null) tone('sawtooth', 55 * 2 ** (note / 12), 55 * 2 ** (note / 12), at, 0.18, STEP * 1.8);
  };

  return {
    // each second of the count: a drum, louder each time; the riser under all five
    count(n) {
      const at = ac.currentTime + 0.01;
      const k = (6 - n) / 5;
      kick(at, 0.6 + k * 0.5);
      dhum(at);
      if (n <= 2) [0.25, 0.5, 0.75].forEach((d) => ta(at + d));
      if (n === 1) [0.125, 0.375, 0.625, 0.875].forEach((d) => ta(at + d));
      if (n === 5 && !riser) {
        const s = ac.createBufferSource();
        s.buffer = noise;
        s.loop = true;
        const f = ac.createBiquadFilter();
        f.type = 'bandpass';
        f.Q.value = 3;
        f.frequency.setValueAtTime(300, at);
        f.frequency.exponentialRampToValueAtTime(7000, at + 5);
        const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(0.4, at + 4.9);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 5.1);
        s.connect(f);
        f.connect(g);
        g.connect(bus);
        riser = own(s, at + 5.2);
        s.onended = () => {
          live.delete(s);
          riser = null;
        };
      }
    },
    // the drop: a crash, the sub falling away under it, the horn
    boom() {
      const at = ac.currentTime + 0.01;
      kick(at, 1.4);
      tone('sine', 90, 28, at, 1, 1.6, 1.4);
      hiss(at, 0.6, 1.8, 'highpass', 3000);
      hiss(at, 0.5, 0.9, 'lowpass', 400);
      horn(at + 0.05);
    },
    horn: () => horn(),
    // the party’s own beat, scheduled a little ahead of the clock
    loop(on) {
      if (!on) {
        clearInterval(timer);
        timer = null;
        t0 = null;
        return;
      }
      if (timer) return;
      next = ac.currentTime + 0.05;
      step = 0;
      t0 = next;
      timer = setInterval(() => {
        while (next < ac.currentTime + 0.12) {
          play(next, step);
          next += STEP;
          step += 1;
        }
      }, 25);
    },
    time: () => (t0 === null ? null : ac.currentTime - (ac.outputLatency || ac.baseLatency || 0) - t0),
    stop() {
      t0 = null;
      clearInterval(timer);
      timer = null;
      for (const n of live) {
        try {
          n.stop();
        } catch {
          /* already stopped */
        }
      }
      live.clear();
      bus.disconnect();
    },
  };
}

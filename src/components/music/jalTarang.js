// The jal tarang, sounded: each stroke is a bowl's rim ringing in its own
// overtones (./jalTarangRules.js), every one a pair a hair apart, as a bowl
// that isn't quite round beats against itself, under the tick of the stick.
// Hold the stick to the water and the note wavers, as a player does it.
// There is no recording to fall back from: this is the instrument.

import { audioContext } from '../../lib/audio';
import { mix } from './room';
import { sa } from './tuning';
import { jalSaFor, strokeOf } from './jalTarangRules';

export const jalSa = () => jalSaFor(sa());

let bus = null;
function out(ac) {
  if (bus) return bus;
  bus = ac.createGain();
  bus.gain.value = 0.34;
  // china is bright but never harsh: the very top taken off
  const top = ac.createBiquadFilter();
  top.type = 'lowpass';
  top.frequency.value = 9000;
  bus.connect(top).connect(mix(ac));
  return bus;
}

let tick = null;
function tickBuffer(ac) {
  if (tick) return tick;
  const n = Math.floor(ac.sampleRate * 0.012);
  tick = ac.createBuffer(1, n, ac.sampleRate);
  const d = tick.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
  return tick;
}

// everyone who wants to know as a bowl sounds (the music planet's bowls)
const listeners = new Set();
export const onJalTarang = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

// Strike the bowl tuned to `ratio` over Sa, `when` seconds from now; `index`
// is which bowl of the set it is, for whoever is watching. Returns a handle:
// waver(true) while the stick rests in the water, or null without sound.
export function strikeBowl(ratio, { vel = 0.9, when = 0, index = -1 } = {}) {
  const ac = audioContext();
  if (!ac) return null;
  const t = ac.currentTime + Math.max(0, when) + 0.004;
  const f = jalSa() * ratio;
  const dest = out(ac);
  const voice = ac.createGain();
  voice.gain.value = 1;
  voice.connect(dest);
  // the water's slow sway, when the stick is held to it: a few cents, six times a second
  const sway = ac.createOscillator();
  sway.frequency.value = 5.6;
  const depth = ac.createGain();
  depth.gain.value = 0;
  sway.connect(depth);
  sway.start(t);
  let longest = 0;
  for (const p of strokeOf(ratio, vel)) {
    if (f * p.ratio > 15000) continue;
    for (const [cents, share] of [[0, 0.62], [4.5, 0.38]]) {
      const osc = ac.createOscillator();
      osc.frequency.value = f * p.ratio;
      osc.detune.value = cents;
      depth.connect(osc.detune);
      const g = ac.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(p.level * share, t + 0.002);
      // (60 dB down in t60: a time constant of t60 / 6.9)
      g.gain.setTargetAtTime(0, t + 0.002, p.t60 / 6.9);
      osc.connect(g).connect(voice);
      osc.start(t);
      osc.stop(t + p.t60 * 1.5 + 0.1);
    }
    longest = Math.max(longest, p.t60);
  }
  sway.stop(t + longest * 1.5 + 0.1);
  sway.onended = () => voice.disconnect();
  // the stick on the rim
  const click = ac.createBufferSource();
  click.buffer = tickBuffer(ac);
  const band = ac.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = Math.min(7000, 2200 + f * 1.5);
  band.Q.value = 1.1;
  const cg = ac.createGain();
  cg.gain.value = 0.5 * vel;
  click.connect(band).connect(cg).connect(voice);
  click.start(t);
  if (listeners.size) setTimeout(() => listeners.forEach((fn) => fn(ratio, index)), Math.max(0, (t - ac.currentTime) * 1000));
  return {
    waver(on) {
      depth.gain.setTargetAtTime(on ? 16 : 0, ac.currentTime, 0.08);
    },
  };
}

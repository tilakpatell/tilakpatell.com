// The duel's sound: each blade's hum and swing, and the blows. Synthesised,
// as the owner's own duel game does it (no recording of any film's or
// game's sound is used), into the site's effects bus (lib/audio.js), so the
// sound setting and its volumes hold.
//
// A blade's hum is four detuned oscillators (two saws a hair apart, a
// square an octave down, a saw at the fifth) through a resonant low-pass;
// the faster its tip goes (SWING.full m/s is all of it), the louder the hum,
// the higher its filter and pitch, and the stronger a band of noise over it
// (the swing). Each blade is panned to where it is in the picture. Two blades
// held on each other sizzle. A clash is a falling burst of noise with a
// ring; a parry rings longer; a blow that lands burns; a hard one thuds too.
// A blade lit snaps and hisses as its plasma climbs to its hum (IGNITE); put
// away, it falls in pitch to nothing (RETRACT). The Force is felt, not seen:
// a push a low whoosh that thumps, a pull the same drawn in, a slow a cold
// falling shimmer, a hold a throb under it all. A parry that opens the
// riposte rings a clear chord; a bolt turned on a blade zaps, and a perfect
// return rings too. The training remote's shot is a short falling chirp.
//
//   SWING: { full (m/s), hum: [rest, more], swing }   the tip speed that is all of a swing, the hum's gain
//   IGNITE, RETRACT: { secs, from, to } the sweep of a blade's pitch lit and put away (s, Hz)
//   FORCE_KINDS: the Force's sounds, by its move
//   swingShare(tipSpeed) → 0…1   pure
//   createDuelSound(voices = 2) → sound | null   null: no Web Audio
//     sound: { blade(i, on, tipSpeed, pan), contact(k), clash(k), parry(), burn(), thud(), ignite(pan), retract(pan),
//       force(kind, k), riposte(), deflect(perfect), zap(pan), sting(), dispose({ tail }) }

import { audioContext, output } from '../../../lib/audio';

export const SWING = Object.freeze({ full: 14, hum: Object.freeze([0.11, 0.2]), swing: 0.5 });
export const IGNITE = Object.freeze({ secs: 0.42, from: 48, to: 150 });
export const RETRACT = Object.freeze({ secs: 0.36, from: 150, to: 34 });
export const FORCE_KINDS = Object.freeze(['push', 'pull', 'slow', 'hold']);
export const swingShare = (tipSpeed) => Math.min(Math.max(tipSpeed, 0) / SWING.full, 1);

export function createDuelSound(count = 2) {
  const ac = audioContext();
  const out = output();
  if (!ac || !out) return null;
  const bus = ac.createGain();
  bus.gain.value = 0.8;
  bus.connect(out);
  // two seconds of noise, looped, shared by every sound (seeded: the same noise every time)
  const len = ac.sampleRate * 2;
  const noise = ac.createBuffer(1, len, ac.sampleRate);
  const data = noise.getChannelData(0);
  let s = 12345;
  for (let i = 0; i < len; i++) {
    s = (s * 1103515245 + 12345) >>> 0;
    data[i] = (s / 4294967296) * 2 - 1;
  }
  const bed = ac.createBufferSource();
  bed.buffer = noise;
  bed.loop = true;
  bed.start();
  const made = [bed];
  const voices = [92, 78].slice(0, count).map((pitch) => {
    const pan = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain();
    pan.connect(bus);
    const hum = ac.createGain();
    hum.gain.value = 0;
    const tone = ac.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 380;
    tone.Q.value = 3;
    const oscs = [['sawtooth', pitch, 0.5], ['sawtooth', pitch * 1.015, 0.5], ['square', pitch / 2, 0.35], ['sawtooth', pitch * 1.507, 0.18]].map(([type, f, g]) => {
      const o = ac.createOscillator();
      const gain = ac.createGain();
      o.type = type;
      o.frequency.value = f;
      gain.gain.value = g;
      o.connect(gain).connect(tone);
      o.start();
      made.push(o);
      return o;
    });
    tone.connect(hum).connect(pan);
    const swing = ac.createGain();
    swing.gain.value = 0;
    const band = ac.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 300;
    band.Q.value = 1.2;
    bed.connect(band).connect(swing).connect(pan);
    return { pan, hum, tone, oscs, swing, band };
  });
  const sizzle = ac.createGain();
  sizzle.gain.value = 0;
  const high = ac.createBiquadFilter();
  high.type = 'highpass';
  high.frequency.value = 2400;
  bed.connect(high).connect(sizzle).connect(bus);

  const burst = (from, to, secs, peak, q = 1.5) => {
    const t = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = noise;
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + secs);
    const g = ac.createGain();
    g.gain.setValueAtTime(1e-4, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.02);
    g.gain.exponentialRampToValueAtTime(1e-4, t + secs);
    src.connect(f).connect(g).connect(bus);
    src.start(t, (t * 0.37) % 1.5);
    src.stop(t + secs + 0.05);
  };
  // (pan: where it is in the picture, −1…1; at: seconds from now; attack: seconds to its peak)
  const placed = (pan) => {
    if (!pan || !ac.createStereoPanner) return bus;
    const p = ac.createStereoPanner();
    p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
    p.connect(bus);
    return p;
  };
  const tone = (from, to, secs, peak, type = 'sawtooth', { pan = 0, at = 0, attack = 0.012 } = {}) => {
    const t = ac.currentTime + at;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + secs);
    g.gain.setValueAtTime(1e-4, t);
    g.gain.exponentialRampToValueAtTime(peak, t + Math.min(attack, secs * 0.8));
    g.gain.exponentialRampToValueAtTime(1e-4, t + secs);
    o.connect(g).connect(placed(pan));
    o.start(t);
    o.stop(t + secs + 0.05);
  };

  const sound = {
    blade(i, on, tipSpeed, pan = 0) {
      const v = voices[i];
      if (!v) return;
      const t = ac.currentTime;
      const k = swingShare(tipSpeed);
      const lit = on ? 1 : 0;
      v.hum.gain.setTargetAtTime(lit * (SWING.hum[0] + SWING.hum[1] * k), t, 0.04);
      v.tone.frequency.setTargetAtTime(340 + 900 * k, t, 0.05);
      for (const o of v.oscs) o.detune.setTargetAtTime(k * 300, t, 0.06);
      v.swing.gain.setTargetAtTime(lit * k * k * SWING.swing, t, 0.05);
      v.band.frequency.setTargetAtTime(260 + 1300 * k, t, 0.05);
      v.pan.pan?.setTargetAtTime(Math.max(-0.8, Math.min(0.8, pan)), t, 0.1);
    },
    // two blades held on each other: k 0…1
    contact(k) { sizzle.gain.setTargetAtTime(k * 0.28, ac.currentTime, 0.02); },
    clash(k = 1) {
      const h = Math.min(k, 2.4);
      burst(3800, 700, 0.16 + 0.05 * h, 0.55 + 0.2 * h, 0.9);
      burst(900, 180, 0.3, 0.5 * h, 0.6);
      tone(2100, 320, 0.2 + 0.05 * h, 0.14 * h, 'square');
    },
    parry() {
      sound.clash(2);
      tone(2600, 2200, 0.5, 0.08, 'sine');
    },
    // rising harmonic ring on consecutive blade-on-blade parries
    parryChain(chain = 1) {
      const step = Math.min(Math.max(1, chain), 6) - 1;
      const base = 1046 * Math.pow(1.06, step * 2);
      sound.clash(1.8 + step * 0.14);
      tone(base, base * 0.99, 0.55, 0.09, 'sine');
      tone(base * 1.5, base * 1.49, 0.42, 0.045, 'triangle', { at: 0.015 });
    },
    // crackling plasma hum while blades are locked in a Saber Bind (0…1.5)
    bindHum(intensity = 0) {
      const k = Math.max(0, Math.min(1.5, intensity));
      sizzle.gain.setTargetAtTime(k * 0.42, ac.currentTime, 0.025);
    },
    // sub-bass plasma discharge when a Saber Lock breaks
    bindBreak(won = true) {
      sizzle.gain.setTargetAtTime(0, ac.currentTime, 0.04);
      burst(4800, 420, 0.36, 0.85, 0.7);
      tone(won ? 145 : 95, 34, 0.45, 0.55, 'sawtooth');
      if (won) sound.riposte();
    },
    burn() {
      burst(1400, 240, 0.34, 0.9, 0.7);
      burst(5200, 2600, 0.4, 0.35, 2);
    },
    thud() {
      tone(110, 38, 0.3, 0.6, 'sine');
      burst(300, 80, 0.22, 0.5, 0.6);
    },
    // a blade lit: the snap, the hiss of the plasma leaving the emitter, and its pitch climbing to the hum
    ignite(pan = 0) {
      burst(6200, 1800, 0.16, 0.45, 1.1);
      burst(2400, 520, IGNITE.secs, 0.32, 0.8);
      tone(IGNITE.from, IGNITE.to, IGNITE.secs, 0.24, 'sawtooth', { pan, attack: 0.05 });
      tone(IGNITE.from * 1.5, IGNITE.to * 1.5, IGNITE.secs * 0.9, 0.1, 'square', { pan, attack: 0.05 });
    },
    // put away: the hum falls through its pitch to nothing, a breath of noise under it
    retract(pan = 0) {
      tone(RETRACT.from, RETRACT.to, RETRACT.secs, 0.22, 'sawtooth', { pan, attack: 0.02 });
      tone(RETRACT.from * 1.5, RETRACT.to * 1.5, RETRACT.secs * 0.8, 0.08, 'square', { pan, attack: 0.02 });
      burst(1600, 220, RETRACT.secs, 0.22, 0.7);
    },
    // the Force: k 0…1 how hard it landed (0.35 for a miss)
    force(kind = 'push', k = 1) {
      const h = Math.max(0.2, Math.min(k, 1.4));
      if (kind === 'push') {
        burst(900, 70, 0.55, 0.85 * h, 0.5);
        tone(82, 30, 0.45, 0.7 * h, 'sine');
      } else if (kind === 'pull') {
        burst(90, 700, 0.5, 0.7 * h, 0.5);
        tone(34, 76, 0.42, 0.55 * h, 'sine', { attack: 0.3 });
      } else if (kind === 'slow') {
        tone(1900, 420, 0.9, 0.06 * h, 'sine', { attack: 0.08 });
        tone(1270, 300, 1.0, 0.05 * h, 'triangle', { attack: 0.1 });
        burst(5200, 900, 0.8, 0.18 * h, 2.5);
      } else {
        tone(46, 40, 0.9, 0.55 * h, 'sine', { attack: 0.12 });
        tone(92, 80, 0.9, 0.12 * h, 'triangle', { attack: 0.2 });
        burst(400, 120, 0.7, 0.3 * h, 0.8);
      }
    },
    // a parry that opens the riposte: a clear chord over the ring
    riposte() {
      for (const [f, g, at] of [[1320, 0.07, 0], [1980, 0.05, 0.02], [2640, 0.035, 0.04]]) tone(f, f * 0.995, 0.75, g, 'sine', { at, attack: 0.008 });
    },
    // a bolt turned on a blade: a zap, and a perfect return rings too
    deflect(perfect = false) {
      tone(2400, 700, 0.12, 0.2, 'square');
      burst(5200, 1500, 0.12, 0.45, 1.6);
      if (perfect) sound.riposte();
    },
    // the training remote's shot
    zap(pan = 0) {
      tone(3200, 900, 0.14, 0.12, 'sawtooth', { pan, attack: 0.004 });
      tone(1600, 500, 0.12, 0.06, 'square', { pan, attack: 0.004 });
    },
    // a bolt that got through the guard: a sting, a burn without the weight
    sting() {
      burst(2200, 600, 0.18, 0.5, 1.2);
    },
    // tail: seconds a sound just played (a blade put away) is let ring before the bus falls quiet; the hums stop at once
    dispose({ tail = 0 } = {}) {
      const t = ac.currentTime;
      for (const v of voices) {
        v.hum.gain.setTargetAtTime(0, t, 0.03);
        v.swing.gain.setTargetAtTime(0, t, 0.03);
      }
      sizzle.gain.setTargetAtTime(0, t, 0.03);
      bus.gain.setTargetAtTime(0, t + tail, 0.05);
      for (const n of made) {
        try {
          n.stop(t + tail + 0.3);
        } catch {
          // (already stopped)
        }
      }
      setTimeout(() => bus.disconnect(), (tail + 0.4) * 1000);
    },
  };
  return sound;
}

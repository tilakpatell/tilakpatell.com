// The rasp of the ship scraping along something it's up against (a world, a
// station, a rock, a big ship's plating: ship.js's `touch`): noise through a
// narrow band, gritty, louder and higher the faster it slides along. Made the
// first time it scrapes and set each frame after (`k`, 0 … 1: none, or how
// hard), through the site's own audio (lib/audio.js's context and output,
// synth.js's noise), as the Maw's hum is (sounds.js's wellSound).
//
// scrapeSound() → { set(k), stop() }

import { audioContext, output } from '../../lib/audio';
import { noise } from './synth';

export function scrapeSound() {
  const ac = audioContext();
  const out = ac ? output() : null;
  if (!ac || !out) return { set() {}, stop() {} };
  const master = ac.createGain();
  master.gain.value = 0;
  master.connect(out);
  const src = ac.createBufferSource();
  src.buffer = noise(ac);
  src.loop = true;
  const band = ac.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 700;
  band.Q.value = 3;
  // (the grit: the level shaken a few dozen times a second)
  const grit = ac.createGain();
  grit.gain.value = 0.7;
  const lfo = ac.createOscillator();
  lfo.type = 'square';
  lfo.frequency.value = 23;
  const lg = ac.createGain();
  lg.gain.value = 0.3;
  lfo.connect(lg).connect(grit.gain);
  src.connect(band).connect(grit).connect(master);
  src.start();
  lfo.start();
  let alive = true;
  return {
    set(k) {
      if (!alive) return;
      const now = ac.currentTime;
      master.gain.setTargetAtTime(0.22 * k, now, k > 0 ? 0.04 : 0.12);
      band.frequency.setTargetAtTime(500 + 900 * k, now, 0.1);
      lfo.frequency.setTargetAtTime(16 + 22 * k, now, 0.1);
    },
    stop() {
      if (!alive) return;
      alive = false;
      const now = ac.currentTime;
      master.gain.setTargetAtTime(0, now, 0.08);
      src.stop(now + 0.5);
      lfo.stop(now + 0.5);
      setTimeout(() => master.disconnect(), 700);
    },
  };
}

// how hard it scrapes (0 … 1) for a ship: none unless it's up against
// something, and then by how fast it slides along (all of it at `full`)
export const scrapeK = (ship, full = 3.3) => (ship?.touch ? Math.min(1, 0.25 + 0.75 * Math.min(1, Math.abs(ship.speed || 0) / full)) : 0);

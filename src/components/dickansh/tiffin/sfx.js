// The Tiffin House's sounds (CC0, from Freesound, in `public/dickansh/sfx/`,
// fetched by scripts/tiffin-assets.mjs): one-shots (the bell, the till,
// steel on steel, a bite) and loops held at a level (the tawa's sizzle, the
// oil, the steamer, the pot, the hall's murmur, the fans), all through the
// site's master volume (src/lib/audio.js), so the sound setting mutes them.
// Nothing is fetched until the first sound is asked for, and nothing plays
// before the visitor has touched the page (the browser's rule; audio.js).
//
// createSfx() → { play(name, { gain, rate }), level(name, gain), quiet(),
//   dispose }  (level: a loop's volume now, 0 to stop it)

import { audioContext, loadBuffer, output } from '../../../lib/audio';

const DIR = '/dickansh/sfx';
const LOOPS = new Set(['sizzle', 'fry', 'steam', 'boil', 'murmur', 'fan']);

export function createSfx() {
  const loops = new Map(); // name → { src, gain }
  const want = new Map(); // name → the level asked for (while it loads)
  let gone = false;
  const buf = (name) => loadBuffer(`${DIR}/${name}.mp3`).catch(() => null);

  const startLoop = async (name) => {
    if (loops.has(name)) return loops.get(name);
    const ac = audioContext();
    const out = output();
    if (!ac || !out) return null;
    loops.set(name, null);
    const b = await buf(name);
    if (!b || gone) return null;
    const src = ac.createBufferSource();
    src.buffer = b;
    src.loop = true;
    const gain = ac.createGain();
    gain.gain.value = 0;
    src.connect(gain).connect(out);
    src.start(0, Math.random() * b.duration);
    const l = { src, gain };
    loops.set(name, l);
    gain.gain.setTargetAtTime(want.get(name) ?? 0, ac.currentTime, 0.2);
    return l;
  };

  return {
    async play(name, { gain = 0.7, rate = 1 } = {}) {
      const ac = audioContext();
      const out = output();
      if (!ac || !out || LOOPS.has(name)) return;
      const b = await buf(name);
      if (!b || gone) return;
      const src = ac.createBufferSource();
      src.buffer = b;
      src.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
      const g = ac.createGain();
      g.gain.value = gain;
      src.connect(g).connect(out);
      src.start();
    },
    level(name, gain) {
      const v = Math.max(0, Math.min(1, gain));
      if (Math.abs((want.get(name) ?? 0) - v) < 0.01) return;
      want.set(name, v);
      const l = loops.get(name);
      if (l) l.gain.gain.setTargetAtTime(v, audioContext().currentTime, 0.15);
      else if (v > 0 && !loops.has(name)) startLoop(name);
    },
    quiet() {
      for (const name of loops.keys()) this.level(name, 0);
    },
    dispose() {
      gone = true;
      for (const l of loops.values()) {
        if (!l) continue;
        try {
          l.src.stop();
        } catch {
          /* already stopped */
        }
        l.src.disconnect();
        l.gain.disconnect();
      }
      loops.clear();
    },
  };
}

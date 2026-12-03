// The jal tarang's rules, apart from the sound: china bowls in an arc, each
// tuned to a note of the raga by how much water is in it, struck on the rim
// with a thin stick. Which bowls a raga needs, how full each is, the
// overtones a struck bowl rings with, and how the strokes fall when the
// stick runs along the arc. Nothing here touches Web Audio; tested in
// jalTarangRules.test.js.

import { CHROMATIC, ragaOf, swaraIn } from './tuning';
import { FRET_KEYS } from './sitarRules';

// The set runs from mandra Pa to taar Pa, a little over two octaves: fifteen
// bowls for a raga of seven notes, eleven for one of five.
export const JAL_RANGE = { lo: 0.74, hi: 3.01 };

// The bowls ring an octave above the tanpura's Sa: its madhya Sa is the
// treble Sa, as a jal tarang's bright china wants.
export const jalSaFor = (saHz) => saHz * 2;

// A set is a few sizes of bowl, each size covering about a fourth: within a
// size the water does the tuning. `step` is how far one size reaches.
const SIZE = { step: 4 / 3, slack: 1.03, dry: 0.12, full: 0.88 };

// How full a bowl is for its note (0 empty, 1 brimming). Water lowers the
// note: the more of it, the flatter, so within one size of bowl the lower
// note has more water. The empty bowl rings a shade above the highest note
// its size is used for.
export function fillFor(ratio) {
  const k = Math.max(0, Math.ceil(Math.log(ratio / JAL_RANGE.lo) / Math.log(SIZE.step) - 1e-9));
  const empty = JAL_RANGE.lo * SIZE.step ** Math.max(1, k) * SIZE.slack;
  const down = Math.log(empty / ratio) / Math.log(SIZE.step * SIZE.slack);
  return SIZE.dry + (SIZE.full - SIZE.dry) * Math.min(1, Math.max(0, down));
}

// The bowls for a raga, from the player's left (the lowest) to the right:
// { s, oct, ratio, fill, size, key }. `size` is 1 for the biggest bowl, 0
// for the smallest; `key` the key that strikes it.
export function bowls(ragaId, t) {
  const raga = ragaOf(ragaId, t);
  const out = [];
  for (const oct of [-1, 0, 1]) {
    for (const s of CHROMATIC) {
      if (!raga.notes.includes(s)) continue;
      const ratio = swaraIn(raga, s) * 2 ** oct;
      if (ratio < JAL_RANGE.lo || ratio > JAL_RANGE.hi) continue;
      const size = 1 - Math.log(ratio / JAL_RANGE.lo) / Math.log(JAL_RANGE.hi / JAL_RANGE.lo);
      out.push({ s, oct, ratio, fill: fillFor(ratio), size: Math.min(1, Math.max(0, size)) });
    }
  }
  return out.map((b, i) => ({ ...b, key: FRET_KEYS[i] ?? '' }));
}
export const bowlForKey = (key) => FRET_KEYS.indexOf(String(key).toLowerCase());

// ── The ring of a struck bowl ──────────────────────────────────────────────
// A bowl's rim bends in two, three, four... waves round it (the modes
// Rayleigh worked out for a ring): mode m rings at m(m² − 1)/√(m² + 1), so
// the overtones over the note are about 2.83, 5.42 and 8.77 times it, none
// of them a harmonic, which is the glassy colour of the sound.
const mode = (m) => (m * (m * m - 1)) / Math.sqrt(m * m + 1);
export const bowlPartials = (n = 4) => Array.from({ length: n }, (_, k) => mode(k + 2) / mode(2));

// One stroke: each overtone's level and how long it rings (seconds to fall
// 60 dB). A harder stroke brings up the overtones, a low bowl rings longer
// than a high one, and every overtone dies sooner than the one below it.
export function strokeOf(ratio, vel = 0.9) {
  const v = Math.min(1.2, Math.max(0.1, vel));
  const long = Math.min(2.6, Math.max(1.0, 2.6 * (JAL_RANGE.lo / ratio) ** 0.42));
  return bowlPartials().map((p, k) => ({ ratio: p, level: [1, 0.46, 0.2, 0.08][k] * v ** (1 + k * 0.8), t60: long / (1 + 1.1 * k) }));
}

// The stick drawn along the arc from bowl `from` to bowl `to`: which bowls,
// and when (seconds from the first), `gap` apart. One bowl is one stroke.
export function run(from, to, gap = 0.07) {
  const n = Math.abs(to - from);
  const dir = Math.sign(to - from) || 1;
  return Array.from({ length: n + 1 }, (_, k) => [from + dir * k, k * gap]);
}

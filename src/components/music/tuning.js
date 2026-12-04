// The music room's tuning: one Sa for every instrument, the raga, the
// tanpura's first string and how the sitar is set up, kept between visits.
// Pitches are just intonation against Sa. Nothing here makes a sound.

import { RAGAS, customRaga } from './ragas';

// ── Sa ─────────────────────────────────────────────────────────────────────
// Sa can be any note from C3 to B3. The tanpura's middle strings sound it.
export const SA_NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const saHz = (i) => 440 * 2 ** ((48 + i - 69) / 12);

// The tanpura's first string: Pa for most ragas, Ma where Pa is left out
// (Malkauns), Ni for ragas built around it (Marwa, Puriya), komal Dha for the
// one Todi without Pa (Gurjari). All in the lower octave.
export const FIRST_STRING = {
  Pa: { ratio: 3 / 4, label: 'Pa', note: 'mandra Pa' },
  Ma: { ratio: 2 / 3, label: 'Ma', note: 'mandra Ma' },
  Ni: { ratio: 15 / 16, label: 'Ni', note: 'mandra Ni' },
  Dha: { ratio: 4 / 5, label: 'komal Dha', note: 'mandra komal Dha' },
};

// ── Swaras ─────────────────────────────────────────────────────────────────
// Swaras in just intonation. Lowercase r g d n are komal (flat); M is tivra (sharp) Ma.
export const SWARA = { S: 1, r: 16 / 15, R: 9 / 8, g: 6 / 5, G: 5 / 4, m: 4 / 3, M: 45 / 32, P: 3 / 2, d: 8 / 5, D: 5 / 3, n: 9 / 5, N: 15 / 8 };
export const SWARA_NAME = { S: 'Sa', r: 'Re', R: 'Re', g: 'Ga', G: 'Ga', m: 'Ma', M: 'Ma', P: 'Pa', d: 'Dha', D: 'Dha', n: 'Ni', N: 'Ni' };
// all twelve, in order up the octave
export const CHROMATIC = ['S', 'r', 'R', 'g', 'G', 'm', 'M', 'P', 'd', 'D', 'n', 'N'];
// komal notes are written underlined, tivra Ma with a tick
export const swaraMark = (s) => (s === 'r' || s === 'g' || s === 'd' || s === 'n' ? 'komal' : s === 'M' ? 'tivra' : null);

// ── Ragas ──────────────────────────────────────────────────────────────────
// The database is in ./ragas.js. A raga's notes sit at their just ratios
// (SWARA) unless it tunes one differently (Darbari's ati komal Ga and Dha,
// Todi's low komal notes). The player can also make a raga of their own,
// kept in the tuning as `customRaga` and picked as 'custom'.
export { RAGAS, THAATS, TIMES, customRaga } from './ragas';

// A raga by id, the player's own included.
export function ragaOf(id, t = tuning) {
  if (id === 'custom') return customRaga(t.customRaga?.notes || 'SRGmPDN', t.customRaga?.name);
  return RAGAS[id] || RAGAS.yaman;
}
export const isRaga = (id) => id === 'custom' || Object.hasOwn(RAGAS, id);

// The swara nearest a ratio over Sa, and its octave (0 is the middle one), for naming a note heard.
export function swaraOf(ratio) {
  const oct = Math.floor(Math.log2(ratio) + 1 / 48); // a hair under Sa still counts as Sa
  const r = ratio / 2 ** oct;
  let best = 'S';
  let dist = Infinity;
  for (const s of CHROMATIC) {
    const d = Math.min(Math.abs(Math.log2(r / SWARA[s])), Math.abs(Math.log2(r / (SWARA[s] * 2))));
    if (d < dist) {
      dist = d;
      best = s;
    }
  }
  // close enough to the next Sa up is that Sa
  return Math.abs(Math.log2(r / 2)) < Math.abs(Math.log2(r / SWARA[best])) ? { s: 'S', oct: oct + 1 } : { s: best, oct };
}

// Where a raga plays a swara, over Sa.
export const swaraIn = (raga, s) => raga?.tune?.[s] ?? SWARA[s];

// ── The sitar's frets ──────────────────────────────────────────────────────
// A sitar's frets are tied on with thread and can be slid along the neck: a
// player sets them before playing, for the raga or the kind of raga.
//   sitar     a sitar's own twenty frets, the shared ones slid to the raga's notes
//   regular   the same twenty as the sitar comes, nothing moved
//   all       every one of the twelve swaras, mandra Pa to taar Ga (no sitar
//             has the room, but it is the easiest to find a note on)
//   darbari   every octave set for Darbari: Ga and Dha low, ati komal, for its slow andolan
//   bhairavi  every octave set for Bhairavi: komal Re, Ga, Dha and Ni
//   raga      only the raga's own notes
//   custom    the frets the player tied on, slid and took off
// Each fret says whether its note is in the raga, and whether it sits lower
// than komal (ati komal).
export const NECK_LOW = 0.74; // mandra Pa (3/4), with room for just intonation
export const NECK_HIGH = 2.51; // taar Ga (5/2)

// The lower Ga and Dha of the Kanada ragas, Darbari above all: a Pythagorean
// minor third and sixth, a little under the just komal notes (294 and 792
// cents against 316 and 814).
export const ATI_KOMAL = { g: 32 / 27, d: 128 / 81 };

// A sitar as it comes: twenty frets over a main string tuned to mandra Ma.
// Up to madhya Sa every note has a fret of its own. Above it there isn't the
// room, so one fret serves Re and komal Re, one Dha and komal Dha, and the
// three at the top likewise: a player slides it down the neck for a raga
// that takes the komal note, and back for the next. A fret is written as its
// swara and octave ("N." mandra Ni, "S", "R'" taar Re), with "_" after a
// swara tied lower than komal ("g_").
export const SITAR_FRETS = "M. P. d. D. n. N. S R g G m M P D n N S' R' G' m'";
// the main string played open: mandra Ma, below the first fret
export const OPEN_STRING = { s: 'm', oct: -1, ratio: SWARA.m / 2 };
// the neck a fret can be tied on: mandra tivra Ma to taar tivra Ma; no more
// frets than there are keys for, and never fewer than a few
export const SITAR_NECK = { lo: 0.69, hi: 2.82, most: 23, fewest: 4 };
// the frets that are shared, as they come and what they are slid to: [as, to, octave]
const SHARED = [['R', 'r', 0], ['D', 'd', 0], ['R', 'r', 1], ['G', 'g', 1], ['m', 'M', 1]];
// where a fret tied lower than komal sits
const LOWER = { r: 256 / 243, ...ATI_KOMAL };
const FRET = /^([SrRgGmMPdDnN])(_?)([.']?)$/;
const semi = (f) => CHROMATIC.indexOf(f.s) + 12 * f.oct;
const onNeck = (f) => SWARA[f.s] * 2 ** f.oct >= SITAR_NECK.lo && SWARA[f.s] * 2 ** f.oct <= SITAR_NECK.hi;
export const fretRatio = (f) => (f.low && LOWER[f.s] ? LOWER[f.s] : SWARA[f.s]) * 2 ** f.oct;

// Frets as written, read: [{ s, oct, low }] from the nut up, one to a note,
// only those the neck has room for.
export function parseFrets(text) {
  const out = [];
  for (const tok of String(text ?? '').split(/\s+/)) {
    const m = FRET.exec(tok);
    if (!m) continue;
    const f = { s: m[1], oct: m[3] === '.' ? -1 : m[3] === "'" ? 1 : 0, low: Boolean(m[2]) && Boolean(LOWER[m[1]]) };
    if (onNeck(f) && !out.some((x) => semi(x) === semi(f))) out.push(f);
  }
  return out.sort((a, b) => semi(a) - semi(b)).slice(0, SITAR_NECK.most);
}
export const writeFrets = (list) => list.map((f) => `${f.s}${f.low ? '_' : ''}${f.oct < 0 ? '.' : f.oct > 0 ? "'" : ''}`).join(' ');

// A sitar's frets set for a raga, as a player sets them: each shared fret
// slid to the komal note if that is the one the raga takes, and Darbari's or
// Todi's low notes tied where the raga plays them.
export function sitarFretsFor(ragaId, t) {
  const raga = ragaOf(ragaId, t);
  const list = parseFrets(SITAR_FRETS);
  for (const [as, to, oct] of SHARED) {
    if (raga.notes.includes(as) || !raga.notes.includes(to)) continue;
    const f = list.find((x) => x.s === as && x.oct === oct);
    if (f && !list.some((x) => x.s === to && x.oct === oct)) f.s = to;
  }
  for (const f of list) f.low = Boolean(raga.tune?.[f.s] && LOWER[f.s]);
  return list;
}

// Slide fret `i` a semitone down the neck (-1) or up it (+1). It stops at the
// next fret, and at the ends of the neck: the same list back if it can't go.
export function moveFret(list, i, dir) {
  const f = list[i];
  if (!f || !dir) return list;
  const to = semi(f) + Math.sign(dir);
  const moved = { s: CHROMATIC[((to % 12) + 12) % 12], oct: Math.floor(to / 12), low: false };
  if (!onNeck(moved) || list.some((x, j) => j !== i && semi(x) === to)) return list;
  return list.map((x, j) => (j === i ? moved : x));
}
// Tie fret `i` a shade lower than komal (Re, Ga and Dha can be), or back.
export const lowerFret = (list, i) => (LOWER[list[i]?.s] ? list.map((x, j) => (j === i ? { ...x, low: !x.low } : x)) : list);
export const canLower = (f) => Boolean(f && LOWER[f.s]);
// Take fret `i` off the neck (a neck keeps a few).
export const removeFret = (list, i) => (list[i] && list.length > SITAR_NECK.fewest ? list.filter((_, j) => j !== i) : list);
// Tie a fret on for a note that has none, in its place along the neck.
export function addFret(list, s, oct) {
  const f = { s, oct, low: false };
  if (!CHROMATIC.includes(s) || !onNeck(f) || list.length >= SITAR_NECK.most || list.some((x) => semi(x) === semi(f))) return list;
  return [...list, f].sort((a, b) => semi(a) - semi(b));
}
// The notes along the neck with no fret, from the nut up: where one could be tied on.
export function spareFrets(list) {
  const out = [];
  for (const oct of [-1, 0, 1]) for (const s of CHROMATIC) if (onNeck({ s, oct }) && !list.some((x) => semi(x) === semi({ s, oct }))) out.push({ s, oct });
  return out;
}
// Frets as they are played (frets()'s own), written down to be edited: the
// open string left out, and only what a neck has room for.
export const fretsAsWritten = (played) => writeFrets(parseFrets(played.filter((f) => !f.open).map((f) => `${f.s}${f.ati ? '_' : ''}${f.oct < 0 ? '.' : f.oct > 0 ? "'" : ''}`).join(' ')));

export const FRET_SETS = {
  sitar: { name: 'Set for the raga', sitar: true },
  regular: { name: 'As it comes', sitar: true },
  all: { name: 'All twelve notes', notes: CHROMATIC.join('') },
  darbari: { name: 'Darbari', notes: 'SRgmPdn', tune: ATI_KOMAL },
  bhairavi: { name: 'Bhairavi', notes: 'SrgmPdn' },
  raga: { name: 'The raga’s own' },
  custom: { name: 'Your own', sitar: true },
};
export const isFretSet = (id) => Object.hasOwn(FRET_SETS, id);

// The notes a custom setting kept, from before frets could be tied on one by
// one: in order up the octave; at least Sa.
export function customNotes(text = '') {
  const kept = CHROMATIC.filter((s) => String(text).includes(s));
  return kept.length ? kept.join('') : 'S';
}

// The frets for a raga under a setting, from the nut up: { s, oct, ratio,
// inRaga, ati }, the sitar's own settings with the open string first
// ({ open: true }). `list` is the player's own frets as written; `custom` the
// older form, a choice of notes for every octave. The old { all } form still
// works: all twelve, or the raga's own.
export function frets(ragaId, { set, all, custom, list } = {}) {
  const id = isFretSet(set) ? set : all ? 'all' : 'raga';
  const kind = FRET_SETS[id];
  const own = ragaOf(ragaId);
  const raga = new Set(own.notes);
  const mine = id === 'custom' ? parseFrets(list) : null;
  if (id === 'sitar' || id === 'regular' || (mine && mine.length >= SITAR_NECK.fewest)) {
    const tied = id === 'sitar' ? sitarFretsFor(ragaId) : id === 'regular' ? parseFrets(SITAR_FRETS) : mine;
    return [
      { ...OPEN_STRING, inRaga: raga.has(OPEN_STRING.s), ati: false, open: true },
      ...tied.map((f) => ({ s: f.s, oct: f.oct, ratio: fretRatio(f), inRaga: raga.has(f.s), ati: f.low })),
    ];
  }
  const notes = new Set(id === 'raga' ? own.notes : id === 'custom' ? customNotes(custom) : kind.notes);
  // set for the raga, the frets sit where the raga tunes its notes
  const tune = id === 'raga' ? own.tune : kind.tune;
  const out = [];
  for (const oct of [-1, 0, 1, 2]) {
    for (const s of CHROMATIC) {
      if (!notes.has(s)) continue;
      const at = tune?.[s] ?? SWARA[s];
      const ratio = at * 2 ** oct;
      if (ratio < NECK_LOW || ratio > NECK_HIGH) continue;
      out.push({ s, oct, ratio, inRaga: raga.has(s), ati: at < SWARA[s] * 2 ** (-10 / 1200) });
    }
  }
  return out;
}

// ── The shared tuning ──────────────────────────────────────────────────────
const KEY = 'tp-music';
// the chikari: filling the rests by itself, following the music or at a set speed (strokes a minute), and how hard
// the sitar's frets: a setting (FRET_SETS), and the player's own frets as written (`fretList`; `customFrets` is
// the older choice of notes); a raga of the player's own
const DEFAULT_TUNING = { sa: 2, first: 'Pa', raga: 'yaman', customRaga: { notes: '', name: '' }, frets: 'sitar', customFrets: '', fretList: '', autoChikari: true, chikariFollow: true, chikariSpeed: 240, chikariLevel: 1 }; // Sa = D
let tuning = (() => {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) || 'null');
    if (saved && saved.sa >= 0 && saved.sa < 12 && FIRST_STRING[saved.first] && isRaga(saved.raga)) {
      // a visit from before the fret settings kept only whether all twelve were set
      const fretSet = isFretSet(saved.frets) ? saved.frets : saved.allFrets === false ? 'raga' : 'all';
      const customRaga = { notes: String(saved.customRaga?.notes || ''), name: String(saved.customRaga?.name || '').slice(0, 32) };
      return { ...DEFAULT_TUNING, ...saved, customRaga, frets: fretSet, autoChikari: saved.autoChikari !== false, chikariFollow: saved.chikariFollow !== false };
    }
  } catch {
    /* storage unavailable */
  }
  return DEFAULT_TUNING;
})();
const tuningListeners = new Set();
export const getTuning = () => tuning;
export const onTuning = (fn) => {
  tuningListeners.add(fn);
  return () => tuningListeners.delete(fn);
};
export function setTuning(next) {
  tuning = { ...tuning, ...next };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(tuning));
  } catch {
    /* storage unavailable */
  }
  tuningListeners.forEach((fn) => fn(tuning));
}
export const sa = () => saHz(tuning.sa);

// The tabla's rules, apart from the sound: which recorded stroke plays each
// bol, how the two drums are tuned to Sa, how a taal's theka falls in time at
// each laya, and how a tihai lands on sam. Nothing here touches Web Audio, so
// it is all tested (tablaRules.test.js).

// ── The strokes ────────────────────────────────────────────────────────────
// Each stroke is one or more takes in the sprite (./tablaSprite.js), played in
// turn so a repeated bol never sounds machine-made. `ring` strokes sound until
// something stops them; `closed` ones stop what is ringing on their drum, the
// way a hand on the skin does.
export const STROKES = {
  // dayan (right, tuned to Sa)
  na: { drum: 'dayan', takes: ['na'], gain: 0.92, ring: true }, // the kinar, the rim
  ta: { drum: 'dayan', takes: ['tas2', 'tas3', 'tas1'], gain: 0.9, ring: true },
  tin: { drum: 'dayan', takes: ['na_o'], gain: 0.95, ring: true }, // the sur, between rim and black
  tun: { drum: 'dayan', takes: ['tun1', 'tun2', 'tun3'], gain: 1.0, ring: true }, // the syahi, open
  ti: { drum: 'dayan', takes: ['te1', 'te2'], gain: 0.9, closed: true }, // the syahi, closed
  te: { drum: 'dayan', takes: ['te_m'], gain: 1.12, closed: true },
  ra: { drum: 'dayan', takes: ['re'], gain: 1.15, closed: true },
  tak: { drum: 'dayan', takes: ['na_s', 'te_ne'], gain: 0.92, closed: true }, // a short, damped Ta
  // bayan (left, the bass)
  ge: { drum: 'bayan', takes: ['ghe5', 'ghe3', 'ghe6', 'ghe2', 'ghe7'], gain: 1.0, ring: true },
  ga: { drum: 'bayan', takes: ['ghe1'], gain: 0.9, ring: true }, // a short Ge, for quick bols
  gumki: { drum: 'bayan', takes: ['ghe4', 'ghe8'], gain: 0.95, ring: true }, // the heel of the hand lifts the pitch
  ke: { drum: 'bayan', takes: ['ke1', 'ke2', 'ke3'], gain: 1.05, closed: true }, // flat palm
};

// The bols, as strokes on the two drums (dayan first).
export const BOLS = {
  Na: ['na'],
  Ta: ['ta'],
  Tin: ['tin'],
  Tun: ['tun'],
  Tu: ['tun'],
  Ti: ['ti'],
  Te: ['te'],
  Tit: ['ti'],
  Ra: ['ra'],
  Re: ['ra'],
  Ka: ['ke'],
  Ke: ['ke'],
  Ki: ['ke'],
  Kat: ['ke'],
  Ge: ['ge'],
  Ghe: ['ge'],
  Ga: ['ga'],
  Di: ['ga'],
  Dha: ['na', 'ge'],
  Dhin: ['tin', 'ge'],
  Dhi: ['tin', 'ge'],
  Dhet: ['te', 'ge'],
  Dhe: ['te', 'ge'],
  Tak: ['tak'],
};

// How a bol is written: Tak is the Ta that closes TiRaKiTa, short and damped.
export const bolLabel = (bol) => (bol === 'Tak' ? 'Ta' : bol);
export const isBol = (bol) => bol === '-' || Boolean(BOLS[bol]);

// Which take to play next for a stroke, given how many times it has played.
export const takeFor = (stroke, count) => {
  const s = STROKES[stroke];
  return s ? s.takes[count % s.takes.length] : null;
};

// ── Tuning ─────────────────────────────────────────────────────────────────
// The recordings' own pitches, measured take by take. This dayan's first mode
// rings at 315 Hz: its Tun, and most of its Tin. But the modes above it (557,
// 838 and 1137 Hz, the ones Na and Ta sound) are the 2nd, 3rd and 4th
// harmonics of 279 Hz, a whole tone lower, and that is the note heard in
// them. Retuned as one drum, Na and Ta rang a whole tone under the Sa the Tun
// was set to. So each take is retuned from the pitch heard in it, and all four
// ring at Sa. The bayan settles at 92 Hz after the stroke.
export const DAYAN_REF = 315; // the first mode: Tun
export const DAYAN_SUR = 279; // the note of the modes above it: Na and Ta
export const BAYAN_REF = 92;
export const TAKE_PITCH = { na: 279.2, na_s: 284.5, na_o: 311.7, tas1: 277.1, tas2: 280.0, tas3: 279.7, tun1: 314.6, tun2: 315.5, tun3: 315.6 };
// between the two, so no take is retuned further than it must be
const DAYAN_MID = Math.sqrt(DAYAN_REF * DAYAN_SUR);

const semis = (a, b) => 12 * Math.log2(a / b);

// The dayan sounds Sa, in whichever octave sits closest to the drum as recorded
// (so the retuning stays gentle): half an octave either side of it.
export function dayanTarget(saHz) {
  return saHz * 2 ** Math.round(Math.log2(DAYAN_MID / saHz));
}

// The bayan isn't tuned as exactly, but a player sets it near Sa or Pa, low:
// whichever of those lies closest to the drum as recorded.
export function bayanTarget(saHz) {
  let best = BAYAN_REF;
  let bestDist = Infinity;
  for (const r of [1, 3 / 2]) {
    for (let k = -4; k <= 1; k++) {
      const f = saHz * r * 2 ** k;
      const d = Math.abs(semis(f, BAYAN_REF));
      if (d < bestDist) {
        best = f;
        bestDist = d;
      }
    }
  }
  return best;
}

// The playback rate that retunes a take from the pitch heard in it. A closed
// stroke has no note of its own; it is the same skin, so it goes with Na.
export const rateFor = (drum, saHz, take) => (drum === 'dayan' ? dayanTarget(saHz) / (TAKE_PITCH[take] ?? DAYAN_SUR) : bayanTarget(saHz) / BAYAN_REF);

// ── The ring ───────────────────────────────────────────────────────────────
// The recorded dayan is a dry one: its Na has fallen 40 dB in under a third
// of a second, where a well-kept drum sings for a second. So under each open
// stroke the drum's own modes ring on, modelled: the syahi (the black spot)
// makes them whole-number multiples of Sa, and each stroke sounds a few.
// [harmonic of Sa, level, seconds to fall 60 dB], strongest first heard.
export const RING = {
  na: [[2, 0.5, 1.5], [3, 1, 1.3], [4, 0.3, 0.8]], // the rim: the 3rd loudest
  ta: [[2, 1, 1.2], [3, 0.22, 0.8]],
  tin: [[1, 1, 1.5], [2, 0.4, 1.1], [3, 0.15, 0.7]], // between rim and black: the 1st with the 2nd over it
  tun: [[1, 1, 1.9], [2, 0.1, 1.0]], // the open black: almost a pure note
};
// how loud the ring is under a stroke of full strength
export const RING_LEVEL = 0.11;
// A harder stroke brings up the higher modes, as it does on the skin.
export function ringOf(stroke, vel = 0.9) {
  const v = Math.min(1.2, Math.max(0.05, vel));
  return (RING[stroke] || []).map(([mul, level, t60], k) => ({ mul, level: level * RING_LEVEL * v ** (1 + 0.5 * k), t60 }));
}

// How long a take's end is faded over, so one cut short in the recording
// (the Ke takes stop 26 dB down) never ends on a click: seconds.
export const fadeFor = (dur) => Math.min(0.03, dur * 0.25);

// ── Taals ──────────────────────────────────────────────────────────────────
// The beats (matras), how they group into sections (vibhag), the clap marks
// (X is sam, the first beat; 0 is khali, the empty wave), and the theka, the
// basic pattern of bols. A beat can hold two or four quick bols.
export const TAALS = {
  teentaal: { name: 'Teentaal', vibhag: [4, 4, 4, 4], marks: ['X', '2', '0', '3'], bpm: 150, theka: ['Dha', 'Dhin', 'Dhin', 'Dha', 'Dha', 'Dhin', 'Dhin', 'Dha', 'Dha', 'Tin', 'Tin', 'Ta', 'Ta', 'Dhin', 'Dhin', 'Dha'] },
  jhaptaal: { name: 'Jhaptaal', vibhag: [2, 3, 2, 3], marks: ['X', '2', '0', '3'], bpm: 130, theka: ['Dhi', 'Na', 'Dhi', 'Dhi', 'Na', 'Ti', 'Na', 'Dhi', 'Dhi', 'Na'] },
  rupak: { name: 'Rupak', vibhag: [3, 2, 2], marks: ['0', '1', '2'], bpm: 120, theka: ['Tin', 'Tin', 'Na', 'Dhi', 'Na', 'Dhi', 'Na'] },
  ektaal: { name: 'Ektaal', vibhag: [2, 2, 2, 2, 2, 2], marks: ['X', '0', '2', '0', '3', '4'], bpm: 80, theka: ['Dhin', 'Dhin', ['Dha', 'Ge'], ['Ti', 'Ra', 'Ki', 'Tak'], 'Tu', 'Na', 'Kat', 'Ta', ['Dha', 'Ge'], ['Ti', 'Ra', 'Ki', 'Tak'], 'Dhin', 'Na'] },
  keherwa: { name: 'Keherwa', vibhag: [4, 4], marks: ['X', '0'], bpm: 130, theka: ['Dha', 'Ge', 'Na', 'Ti', 'Na', 'Ke', 'Dhi', 'Na'] },
  dadra: { name: 'Dadra', vibhag: [3, 3], marks: ['X', '0'], bpm: 140, theka: ['Dha', 'Dhi', 'Na', 'Dha', 'Tu', 'Na'] },
  // the fourteen beats of thumri and of many kirtans; '-' is a beat left to ring
  deepchandi: { name: 'Deepchandi', vibhag: [3, 4, 3, 4], marks: ['X', '2', '0', '3'], bpm: 110, theka: ['Dha', 'Dhin', '-', 'Dha', 'Dha', 'Tin', '-', 'Ta', 'Tin', '-', 'Dha', 'Dha', 'Dhin', '-'] },
};

// Laya: the theka at its own speed (thah), twice as many bols to a beat
// (dugun) or four times (chaugun). The beat stays where it is.
export const LAYA = { thah: 1, dugun: 2, chaugun: 4 };

// The bols of one beat at a laya, as [offset in beats, bol] pairs. At dugun,
// beat i holds theka cells 2i and 2i+1 (wrapping), each in half a beat.
export function beatBols(taal, beat, laya = 1) {
  const n = taal.theka.length;
  const out = [];
  for (let j = 0; j < laya; j++) {
    const cell = taal.theka[(beat * laya + j) % n];
    const bols = Array.isArray(cell) ? cell : [cell];
    bols.forEach((b, k) => out.push([(j + k / bols.length) / laya, b]));
  }
  return out;
}

// How hard each beat is played: sam strongest, the first beat of each vibhag
// a little stronger, the rest even.
export function accent(taal, beat) {
  if (beat === 0) return 1;
  let at = 0;
  for (const len of taal.vibhag) {
    if (beat === at) return 0.92;
    at += len;
  }
  return 0.82;
}

// The bayan's lift: in a theka the heel of the left hand leans into the skin
// after some strokes and the bass rises under the beat, most on sam. How far
// the bayan rises after beat `beat`, in semitones (0 for none); `rand` is a
// random source, so no two cycles lean alike.
export function bayanLift(taal, beat, rand = Math.random) {
  const a = accent(taal, beat);
  if (a >= 1) return 2 + rand() * 0.8;
  if (a > 0.9) return rand() < 0.6 ? 1 + rand() * 0.8 : 0;
  return rand() < 0.22 ? 0.5 + rand() * 0.7 : 0;
}

// ── Tihai ──────────────────────────────────────────────────────────────────
// A phrase played three times with a rest between, timed so its very last
// stroke falls on sam. Returned as [beat, bol] pairs counted from the start of
// the cycle it begins in; the last one is at `beats`, the next cycle's sam.
const TIHAI_PHRASE = ['Dha', '-', 'Ti', 'Ra', 'Ki', 'Tak', 'Dha'];

export function planTihai(beats, phrase = TIHAI_PHRASE, gap = 1) {
  const per = phrase.length * 3 + gap * 2; // in pulses
  // the fewest pulses to a beat that lets the whole tihai fit in one cycle
  let sub = 1;
  while (per - 1 > beats * sub) sub++;
  const step = 1 / sub;
  const start = beats - (per - 1) * step;
  const out = [];
  let p = 0;
  for (let r = 0; r < 3; r++) {
    for (const b of phrase) {
      if (b !== '-') out.push([start + p * step, b]);
      p++;
    }
    if (r < 2) p += gap;
  }
  return { start, sub, events: out };
}

// ── Humanising ─────────────────────────────────────────────────────────────
// A seeded random source, so a theka can be replayed exactly in the tests.
export function rng(seed = 1) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A real hand: a few milliseconds early or late, a little louder or softer,
// a few cents sharp or flat as the skin's tension shifts.
export function humanize(rand, { time = 0.004, vel = 0.06, cents = 6 } = {}) {
  return { dt: (rand() * 2 - 1) * time, vel: 1 + (rand() * 2 - 1) * vel, cents: (rand() * 2 - 1) * cents };
}

// ── The sprite ─────────────────────────────────────────────────────────────
// Where a stroke really starts in the decoded sprite: the first sample within
// 40 ms of where the manifest says, loud enough to be the attack. Decoders
// differ by a few milliseconds in how they trim an MP3's start; this finds it.
export function alignStart(data, sampleRate, at, dur) {
  const a = Math.max(0, Math.floor((at - 0.04) * sampleRate));
  const b = Math.min(data.length, Math.ceil((at + Math.min(dur, 0.06)) * sampleRate));
  let peak = 0;
  for (let i = a; i < b; i++) peak = Math.max(peak, Math.abs(data[i]));
  if (peak < 1e-4) return at;
  const thr = peak * 0.02;
  for (let i = a; i < b; i++) if (Math.abs(data[i]) > thr) return Math.max(0, i / sampleRate - 0.0015);
  return at;
}

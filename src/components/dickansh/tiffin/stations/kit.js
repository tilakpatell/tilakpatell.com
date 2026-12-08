// The stations' shared kit: the bands and the browning every free station
// (./free.js) scores by, and the seeded randomness. Pure.
//
// bandScore(v, [lo, hi]) → 0–1; bandNote(v, target, low, high) → a note or
//   null; tone(brown) → 'raw' … 'burnt', TONE_NOTE its notes; rng(seed);
//   shuffle(r, list); mid, mean, clamp01, TURN.

export const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const TURN = Math.PI * 2;

// a small, fast, seeded generator (mulberry32), as ../../dosa/rules.js's
export function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(r, list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// full marks inside the band; short of it falls off gently, past it (spilt,
// burnt) harder
export function bandScore(v, [lo, hi], { under = 2.5, over = 4 } = {}) {
  if (v < lo) return clamp01(1 - (lo - v) * under);
  if (v > hi) return clamp01(1 - (v - hi) * over);
  return 1;
}

// the browning every station shares: golden is [0.5, 0.7] of the meter
export const GOLDEN = [0.5, 0.7];
export function tone(brown) {
  if (brown < 0.15) return 'raw';
  if (brown < GOLDEN[0]) return 'pale';
  if (brown <= GOLDEN[1]) return 'golden';
  if (brown < 0.85) return 'crisp';
  return 'burnt';
}
export const TONE_NOTE = { raw: 'Raw', pale: 'Pale', crisp: 'Burnt a little', burnt: 'Burnt' };

export const mid = ([lo, hi]) => (lo + hi) / 2;
export const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);

// a meter's note: short, long or right
export const bandNote = (v, target, low, high) => (bandScore(v, target) >= 0.9 ? null : v < target[0] ? low : high);

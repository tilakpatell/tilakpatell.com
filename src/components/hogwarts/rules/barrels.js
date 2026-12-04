// The way into the Hufflepuff common room (the design’s §4.4, and
// docs/superpowers/specs/2026-12-03-hogwarts-houses-design.md): a stack of
// barrels by the kitchens, and the second from the bottom tapped in the
// rhythm of the house’s name, “Hel-ga Huf-fle-puff”. Five taps (E pressed at
// the barrels), judged by their gaps against each other, so any tempo will
// do; a long gap after the second. A wrong rhythm is a dull knock; the
// third in a row and a lid pops off the wrong barrel and soaks you in
// vinegar. Taps that trail off (more than LAPSE apart) start again. Pure.
//
//   BARRELS: { taps, gaps: [relative gaps], said, slack, lapse }
//   newTaps() → { taps: [], wrong: 0 }
//   tap(state, t) → { state, open, wrong, vinegar, line }   (t: seconds, any clock)
//   judge(times) → whether these tap times are the rhythm

export const BARRELS = {
  taps: 5,
  // Hel·ga — Huf·fle·puff: short, long, short, short
  gaps: [1, 2, 1, 1],
  said: 'Hel-ga Huf-fle-puff: a short tap, a pause, then three.',
  slack: 0.07, // how far a gap’s share of the whole may stray from the rhythm’s
  lapse: 1.6, // s between taps before the barrel forgets them
};

const share = (gaps) => {
  const sum = gaps.reduce((a, b) => a + b, 0);
  return gaps.map((g) => g / sum);
};
const WANT = share(BARRELS.gaps);

export function judge(times) {
  if (!Array.isArray(times) || times.length !== BARRELS.taps) return false;
  const gaps = times.slice(1).map((t, i) => t - times[i]);
  if (gaps.some((g) => !(g > 0.04))) return false;
  return share(gaps).every((s, i) => Math.abs(s - WANT[i]) <= BARRELS.slack);
}

export const newTaps = () => ({ taps: [], wrong: 0 });

const COUNT = ['One tap.', 'Two.', 'Three.', 'Four.'];

export function tap(state, t) {
  const last = state.taps[state.taps.length - 1];
  const taps = last != null && t - last > BARRELS.lapse ? [t] : [...state.taps, t];
  if (taps.length < BARRELS.taps) return { state: { ...state, taps }, open: false, wrong: false, vinegar: false, line: COUNT[taps.length - 1] };
  if (judge(taps)) return { state: { taps: [], wrong: 0 }, open: true, wrong: false, vinegar: false, line: 'The barrel knocks back, and its lid swings open on a round earthy passage.' };
  const wrong = state.wrong + 1;
  if (wrong >= 3) return { state: { taps: [], wrong: 0 }, open: false, wrong: true, vinegar: true, line: 'A lid pops off the wrong barrel and you’re soaked in vinegar.' };
  return { state: { taps: [], wrong }, open: false, wrong: true, vinegar: false, line: 'A dull knock. That wasn’t the rhythm.' };
}

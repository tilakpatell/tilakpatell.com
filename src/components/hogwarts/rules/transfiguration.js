// Transfiguration, a match into a needle (the staff’s design, part three):
// the lesson at your desk in Professor McGonagall’s classroom. A change is
// made by holding it in mind and letting it go at the right moment: hold E
// and your concentration climbs; let go while it is in the band and the
// match goes one stage further along (silvered, pointed, thinned, an eye
// pierced); let go too soon and nothing happens; hold on past the top and it
// slips back a stage. Each stage’s band is narrower than the last: the
// finishing touches are the hard ones. Four stages make a needle. Pure.
//
//   TRANSFIGURATION, STAGES, SAYS, newChange(), press(s), stepChange(s, dt) → { change, slipped },
//   release(s) → { change, grade: 'good' | 'close' | 'early' | null, says, points }, bandOf(stage), changeBot(s)

export const TRANSFIGURATION = {
  rate: 0.55, // of concentration a second, held
  top: 1.12, // past this it slips
  centre: 0.82, // the middle of every band
  half: 0.17, // the first band’s half-width
  narrow: 0.03, // each stage’s band this much narrower a side
  close: 0.08, // this far outside the band is close
  points: 10,
};

// what the match is at each stage, the last the needle
export const STAGES = ['A matchstick', 'A silvered matchstick', 'A silver splinter with a point', 'A thin silver pin', 'A needle, with an eye'];

export const SAYS = {
  good: 'Better. Keep it in mind and go again.',
  close: 'Almost. You let go a moment early.',
  early: 'Too soon. You let go before it had taken.',
  slip: 'Too long. It slipped back a stage: you can’t hold a change by force.',
  done: 'A needle. Silver, sharp, with an eye. She inspects it, and very nearly smiles.',
};

export const newChange = () => ({ stage: 0, focus: 0, holding: false, slips: 0, done: false });

export const bandOf = (stage) => {
  const half = Math.max(0.04, TRANSFIGURATION.half - TRANSFIGURATION.narrow * stage);
  return [TRANSFIGURATION.centre - half, TRANSFIGURATION.centre + half];
};

export const press = (s) => (s.done || s.holding ? s : { ...s, holding: true, focus: 0 });

export function stepChange(s, dt) {
  if (!s.holding || s.done) return { change: s, slipped: false };
  const focus = s.focus + TRANSFIGURATION.rate * dt;
  if (focus > TRANSFIGURATION.top) return { change: { ...s, holding: false, focus: 0, stage: Math.max(0, s.stage - 1), slips: s.slips + 1 }, slipped: true };
  return { change: { ...s, focus }, slipped: false };
}

export function release(s) {
  if (!s.holding || s.done) return { change: s, grade: null, says: null, points: 0 };
  const [lo, hi] = bandOf(s.stage);
  const f = s.focus;
  const base = { ...s, holding: false, focus: 0 };
  if (f >= lo && f <= hi) {
    const stage = s.stage + 1;
    const done = stage >= STAGES.length - 1;
    return { change: { ...base, stage, done }, grade: 'good', says: done ? SAYS.done : SAYS.good, points: done ? TRANSFIGURATION.points : 0 };
  }
  const grade = f >= lo - TRANSFIGURATION.close && f < lo ? 'close' : 'early';
  return { change: base, grade, says: SAYS[grade], points: 0 };
}

// the bot’s hands: hold, and let go at the band’s middle
export function changeBot(s) {
  if (s.done) return null;
  if (!s.holding) return 'press';
  return s.focus >= TRANSFIGURATION.centre ? 'release' : null;
}

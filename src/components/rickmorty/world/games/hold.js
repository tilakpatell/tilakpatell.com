// The hold kind (the plan's "stand in a ring while it fills and the hunters
// close in"): a place's extra, beside its own task. Pressed at its ring's
// spot, it starts; while Morty stands in the ring it fills, `s` seconds from
// empty to full, and out of it it drains (`drain` times as slowly), never
// below empty; full is the win. The place's hunters come for him while it
// runs (../dimensions/stage.js), so a catch, the place's own, is its loss.
// It's no story task: its win says nothing done, only its run kept
// (../dimensions/records.js). Pure and import-free; tested in Node.
//
//   newHold({ s, perks }) → game
//   stepHold(game, { start, inside }, dt) → game   events: start | won
//   holdNews(game) → null (it ticks no task; its loss is the place's catch)
//   holdReadout(snapshot, words) → { on, vitals, line }   for the HUD's meter
//   released(fill, n) → how many of the place's n hunters are after him at that fill: none
//     before `release[0]`, then one more at even steps to all at `release[1]`, so they close in
//
// `perks` are taken and none is read: the Clock Syrup would slow the fill,
// which would make it harder, not easier.

export const TUNING = Object.freeze({
  s: 8, // seconds in the ring, empty to full
  drain: 0.5, // out of it, it drains this fast against the fill
  r: 2.2, // metres: the ring's radius
  low: 0.25, // the meter's warning
  release: [0.45, 0.95], // the fills at which the first hunter (the farthest) and the last are set on him
  words: Object.freeze({
    in: (pct) => `In the ring: ${pct}% held`,
    out: 'Out of the ring: it’s draining. Get back in',
  }),
});

const FRAME = 0.1;

export function newHold({ s = TUNING.s } = {}) {
  return { phase: 'idle', s, fill: 0, inside: false, events: [] };
}

export function stepHold(prev, { start = false, inside = false } = {}, dt = 1 / 60) {
  if (prev.phase === 'won') return { ...prev, events: [] };
  const g = { ...prev, events: [], inside };
  if (g.phase === 'idle') {
    if (!start) return g;
    g.phase = 'run';
    g.events.push({ type: 'start' });
    return g;
  }
  const step = Math.min(Math.max(dt, 0), FRAME) / g.s;
  g.fill = Math.min(1, Math.max(0, g.fill + (inside ? step : -TUNING.drain * step)));
  if (g.fill >= 1) {
    g.phase = 'won';
    g.events.push({ type: 'won' });
  }
  return g;
}

export const holdNews = () => null;

export function holdReadout(g, words = TUNING.words) {
  if (!g || g.phase !== 'run') return { on: false, vitals: null, line: '' };
  const pct = Math.round(g.fill * 100);
  return { on: true, vitals: { value: pct, max: 100, low: !g.inside && g.fill < TUNING.low }, line: g.inside ? words.in(pct) : words.out };
}

export function released(fill, n) {
  const [a, b] = TUNING.release;
  if (n <= 0 || fill < a) return 0;
  if (fill >= b) return n;
  return Math.min(n, 1 + Math.floor(((fill - a) / (b - a)) * (n - 1) + 1e-9));
}

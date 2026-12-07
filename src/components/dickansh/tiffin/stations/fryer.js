// The fryer's kadai: medu vada, punugulu, mirchi bajji and poori. Drop the
// plate's number of pieces into the oil (tap, one at a time), fry the
// underside golden and turn each as it gets there, fry the other side and
// lift each out. Each piece browns at its own pace (seeded, a quarter
// either way), so they're ready one by one, not together; the meter is
// their mean. A poori fries fast and puffs up as its first side cooks.
//
// create(dish, { seed }) → a station (./kit.js's), its steps 'drop',
//   'side1' (tap a piece, 'p<i>', to turn it; next turns the rest) and
//   'side2' (tap one to lift it; next lifts the rest).
// view() → { pieces: [{ brown: [side0, side1] (0–1, golden [0.5, 0.7]), up
//   (the side facing up: 1 while side 0 fries, 0 once turned), puff (0–1),
//   out (lifted out) }],
//   inOil, lifted, count (the plate's number) }.

import { GOLDEN, rng, station, tone } from './kit';
import { countStep, pieceStep } from './steps';

// browning a second, by dish: golden after about 4 s a side, a poori's in 2.5
const RATE = { medu_vada: 0.13, punugulu: 0.16, mirchi_bajji: 0.14, poori: 0.22 };
const NOTE = { raw: 'Raw inside', pale: 'Pale', crisp: 'Too dark', burnt: 'Burnt' };

export function create(dish, { seed = 1 } = {}) {
  const r = rng(seed);
  const count = dish.count ?? 2;
  const rate = RATE[dish.id] ?? 0.14;
  const state = { pieces: [], lifted: false };
  const down = (p) => 1 - p.up;

  const drop = countStep({
    id: 'drop',
    label: 'Tap to drop them in',
    hint: `${count} to a plate`,
    option: { id: 'drop', label: 'Drop one in' },
    want: count,
    per: Math.min(0.35, 0.9 / count),
    get: (s) => s.pieces.length,
    set: (s, n) => {
      while (s.pieces.length < n) s.pieces.push({ brown: [0, 0], up: 1, puff: 0, out: false, rate: rate * (0.75 + 0.5 * r()) });
    },
    next: 'Fry',
    weight: 20,
  });
  // (each piece browns its side down until it's taken: turned over, or lifted out)
  const side = (id, label, next, take, weight) =>
    pieceStep({
      id,
      label,
      hint: 'Each as it goes golden',
      target: GOLDEN,
      count: (s) => s.pieces.length,
      get: (s, i) => s.pieces[i].brown[down(s.pieces[i])],
      advance: (s, dt, i) => {
        const p = s.pieces[i];
        p.brown[down(p)] = Math.min(1, p.brown[down(p)] + p.rate * dt);
        if (dish.id === 'poori') p.puff = Math.min(1, Math.max(p.puff, (p.brown[0] - 0.15) * 3));
      },
      take,
      next,
      weight,
      judge: (v) => NOTE[tone(v)] ?? null,
    });
  const side1 = side('side1', 'Turn each one at golden', 'Turn the rest', (s, i) => (s.pieces[i].up = 0), 40);
  const side2 = { ...side('side2', 'Lift each one out at golden', 'Lift the rest', (s, i) => (s.pieces[i].out = true), 40), end: (s) => (s.lifted = true) };

  const view = (s) => ({
    pieces: s.pieces.map((p) => ({ brown: [...p.brown], up: p.up, puff: p.puff, out: p.out })),
    inOil: s.pieces.length > 0 && !s.lifted,
    lifted: s.lifted,
    count,
  });
  return station({ kind: 'fryer', dish, steps: [drop, side1, side2], state, view });
}

// The fryer's kadai: medu vada, punugulu, mirchi bajji and poori. Drop the
// plate's number of pieces into the oil (tap, one at a time), fry the
// underside golden and turn each as it gets there, then the other side
// fries on its own for half a minute (the final cook: come back and lift
// them out at golden, or they burn). Each piece browns at its own pace
// (seeded, a quarter either way), so they're ready one by one, not
// together; the meter is their mean. A poori fries fast and puffs up.
//
// create(dish, { seed }) → a station (./kit.js's), its steps 'drop',
//   'side1' (tap a piece, 'p<i>', to turn it; next turns the rest) and
//   'side2' (the final cook; next lifts them all out).
// view() → { pieces: [{ brown: [side0, side1] (0–1, golden [0.5, 0.7]), up
//   (the side facing up: 1 while side 0 fries, 0 once turned), puff (0–1),
//   out (lifted out) }],
//   inOil, lifted, count (the plate's number) }.

import { GOLDEN, mid, rng, station, tone } from './kit';
import { countStep, finishStep, pieceStep } from './steps';

// browning a second, by dish: golden after about 4 s a side, a poori's in 2.5
const RATE = { medu_vada: 0.13, punugulu: 0.16, mirchi_bajji: 0.14, poori: 0.22 };
const FRY = { secs: 24, band: 9, burn: 15 }; // the final cook: golden after 24 s, for 9 s, burnt 15 s on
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
  // (then the other side fries on its own: golden in about half a minute, each at its own pace)
  const side2 = finishStep({
    id: 'side2',
    label: 'Frying the other side',
    hint: 'Go and cook something else; come back at golden',
    ...FRY,
    set: (s, t, k) => {
      const v = k(0, mid(GOLDEN));
      for (const p of s.pieces) {
        p.brown[1] = Math.min(1, v * (p.rate / rate));
        if (dish.id === 'poori') p.puff = Math.max(p.puff, 1);
      }
    },
    end: (s) => {
      for (const p of s.pieces) p.out = true;
      s.lifted = true;
    },
    weight: 40,
    low: 'Pale',
    high: 'Burnt',
  });

  const view = (s) => ({
    pieces: s.pieces.map((p) => ({ brown: [...p.brown], up: p.up, puff: p.puff, out: p.out })),
    inOil: s.pieces.length > 0 && !s.lifted,
    lifted: s.lifted,
    count,
  });
  return station({ kind: 'fryer', dish, steps: [drop, side1, side2], state, view });
}

// The fryer's kadai: medu vada, punugulu, mirchi bajji and poori. Drop the
// plate's number of pieces into the oil (tap, one at a time), fry the
// underside golden and turn them, fry the other side and lift them out.
// Each piece browns at its own pace (seeded), so the meter is their mean.
// A poori fries fast and puffs up as its first side cooks.
//
// create(dish, { seed }) → a station (./kit.js's), its steps 'drop',
//   'side1' (next turns them) and 'side2' (next lifts them).
// view() → { pieces: [{ brown: [side0, side1] (0–1, golden [0.5, 0.7]), up
//   (the side facing up: 1 while side 0 fries, 0 once turned), puff (0–1) }],
//   inOil, lifted, count (the plate's number) }.

import { GOLDEN, bandScore, mean, rng, station, tone } from './kit';
import { countStep, watchStep } from './steps';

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
      while (s.pieces.length < n) s.pieces.push({ brown: [0, 0], up: 1, puff: 0, rate: rate * (0.92 + 0.16 * r()) });
    },
    next: 'Fry',
    weight: 20,
  });
  const side = (id, label, next, weight) =>
    watchStep({
      id,
      label,
      hint: 'Turn them at golden',
      get: (s) => mean(s.pieces.map((p) => p.brown[down(p)])),
      advance: (s, dt) => {
        for (const p of s.pieces) {
          p.brown[down(p)] = Math.min(1, p.brown[down(p)] + p.rate * dt);
          if (dish.id === 'poori') p.puff = Math.min(1, Math.max(p.puff, (p.brown[0] - 0.15) * 3));
        }
      },
      next,
      weight,
      judge: (s) => {
        const sides = s.pieces.map((p) => p.brown[down(p)]);
        return { v: s.pieces.length ? mean(sides.map((b) => bandScore(b, GOLDEN))) : 0, note: NOTE[tone(mean(sides))] ?? null };
      },
    });
  const side1 = { ...side('side1', 'Fry the underside golden', 'Turn them', 40), end: (s) => s.pieces.forEach((p) => (p.up = 0)) };
  const side2 = { ...side('side2', 'Fry the other side', 'Lift them out', 40), end: (s) => (s.lifted = true) };

  const view = (s) => ({
    pieces: s.pieces.map((p) => ({ brown: [...p.brown], up: p.up, puff: p.puff })),
    inOil: s.pieces.length > 0 && !s.lifted,
    lifted: s.lifted,
    count,
  });
  return station({ kind: 'fryer', dish, steps: [drop, side1, side2], state, view });
}

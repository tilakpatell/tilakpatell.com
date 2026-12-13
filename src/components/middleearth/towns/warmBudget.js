// How long a town's page waits for its stage's warm-up (../nodes/stage.js's
// prepare) before it shows. On a graphics chip the warm-up is a compile and
// a few frames, and the town comes on with every shader made, its inner sets
// too. Drawn in software it is minutes: each warm draw is the whole town,
// hidden sets shown, and two visitors warming at once on two cores took
// Bree from under two minutes to over five (CI's Multiplayer, 2026-12-13).
// So the page gives the warm-up a budget; once it is spent the stage is told
// the page has moved on (its `alive`), stops at its next draw, and the town
// comes on as it did before it warmed, making what is left as it is met.
//
//   warmBudget(still, { ms, now }) → alive(): `still()` and the budget not spent

export const WARM_MS = 8000;

const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function warmBudget(still, { ms = WARM_MS, now = clock } = {}) {
  const from = now();
  return () => Boolean(still()) && now() - from < ms;
}

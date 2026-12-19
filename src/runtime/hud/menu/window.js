// A list longer than its window (the game UI's design, §5; §13: a list of any length draws at most 30 rows): only the
// rows in view are drawn, and the rule fades at the edge that has more. Pure.
//
//   windowOf({ count, first, size }) → { first, last, more: { before, after } }: rows first..last-1 are drawn
//   follow({ count, first, size, focus }) → the first row to draw so the row in focus is in view, moved as little as it can

export const WINDOW_MAX = 30;

const rows = (size) => Math.max(1, Math.min(WINDOW_MAX, Math.floor(size)));

export function windowOf({ count, first = 0, size = WINDOW_MAX }) {
  const n = rows(size);
  const top = Math.max(0, Math.min(first, count - n));
  const last = Math.min(count, top + n);
  return { first: top, last, more: { before: top > 0, after: last < count } };
}

export function follow({ count, first = 0, size = WINDOW_MAX, focus }) {
  const n = rows(size);
  let top = first;
  if (focus < top) top = focus;
  else if (focus >= top + n) top = focus - n + 1;
  return windowOf({ count, first: top, size: n }).first;
}

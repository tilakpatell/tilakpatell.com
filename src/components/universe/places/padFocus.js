// A controller in a dialog (places/StallDialog.jsx): the D-pad moves along its
// buttons, as Tab does, round from the last to the first, and A presses the
// one in focus, as Enter does; B shuts it, as Esc. Each a press, from up to
// down (games/pad.js's edges), and none held as it opened (HELD: the press
// that opened it was a controller's X). Pure.
//
//   HELD: a reading with every button the dialog hears held down
//   padStep(e) → 1 (down or right), −1 (up or left) or 0, e edges(now, before)
//   stepIn(n, i, d) → the index d along from i in n, round the ends (i −1: none in focus, from the
//     first going on, the last going back), or −1 with none

export const HELD = Object.freeze({ a: true, b: true, up: true, down: true, left: true, right: true });

export const padStep = (e) => (e?.down || e?.right ? 1 : e?.up || e?.left ? -1 : 0);

export function stepIn(n, i, d) {
  if (!(n > 0)) return -1;
  if (i < 0 || i >= n) return d < 0 ? n - 1 : 0;
  return (((i + d) % n) + n) % n;
}

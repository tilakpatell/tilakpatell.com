// Focus is one mark (the game UI's design, §3.7, A10): the row in focus has its words at full ink, a bar of the accent
// 3 u wide at its leading edge (in the skin's edge: edge.js's barOf) and a wash of ink at 0.05 across it (the count
// reads a box as over 0.05). With keys or a controller exactly one thing is in focus, always; by touch nothing is
// until it is touched. Pure; menu.css carries FOCUS's numbers and its test holds them equal.
//
//   FOCUS: { bar, ink, wash };  focusAt({ count, at, hand }) → the index in focus, or null

export const FOCUS = Object.freeze({ bar: 3, ink: 1, wash: 0.05 });

export function focusAt({ count, at = null, hand = 'keys' }) {
  if (!count) return null;
  if (hand === 'touch') return at == null ? null : Math.max(0, Math.min(count - 1, at));
  return Math.max(0, Math.min(count - 1, at ?? 0));
}

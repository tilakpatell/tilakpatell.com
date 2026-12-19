// The gestures' wheel and its rule (the game UI's design, §10.3). Held, up to eight gestures stand round the middle,
// the first at the top and the rest clockwise, each a glyph and a word; lean to one and let go. Let go in the middle
// and nothing happens. Pure.
//
//   WHEEL_MAX = 8;  DEAD = 0.35: a lean shorter than this share of the full lean picks none
//   slots(n) → [{ i, angle, x, y }]   angle in radians from the top, clockwise; x, y on a circle of 1 (y down)
//   pick({ n, x, y }) → the index leaned to, or null in the middle   (x, y: the lean, -1 to 1, y down)

export const WHEEL_MAX = 8;
export const DEAD = 0.35;

const counted = (n) => {
  if (!Number.isInteger(n) || n < 1 || n > WHEEL_MAX) throw new Error(`a wheel holds one to ${WHEEL_MAX} gestures, not ${n}`);
  return n;
};

export const slots = (n) =>
  Array.from({ length: counted(n) }, (_, i) => {
    const angle = (i / n) * 2 * Math.PI;
    return Object.freeze({ i, angle, x: Math.sin(angle), y: -Math.cos(angle) });
  });

export function pick({ n, x = 0, y = 0 }) {
  counted(n);
  if (Math.hypot(x, y) < DEAD) return null;
  const a = (Math.atan2(x, -y) + 2 * Math.PI) % (2 * Math.PI);
  return Math.round(a / ((2 * Math.PI) / n)) % n;
}

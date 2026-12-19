// Hover cursor-chase steering for active combat: turns mouse offset from the
// viewport centre into smooth turn, climb and coordinated banking inputs while
// leaving a radial deadzone at the middle inert. Pure (no DOM, no three.js).
//
// cursorSteer(x, y, w, h, opts) -> { turn, climb, roll, active }
//   x, y: pointer position in CSS px relative to the canvas
//   w, h: canvas width and height in CSS px
//   opts.invert: flips vertical climb (Controls -> Invert pitch)
//   turn: -1 (left) .. +1 (right)
//   climb: -1 (nose down) .. +1 (nose up)
//   roll: -0.42 .. +0.42 coordinated bank into the turn

export const CURSOR_AIM = Object.freeze({
  deadzone: 0.065, // share of min(w, h) left inert at the centre
  outer: 0.4, // share of min(w, h) where steering reaches full deflection
  curve: 1.65, // power response for fine micro-aim near the reticle
  bank: 0.42, // coordinated roll-into-turn share
});

export function cursorSteer(x, y, w, h, { invert = false, cx = w * 0.5, cy = h * 0.5 } = {}) {
  const span = Math.min(w, h);
  if (!(span > 0) || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(cx) || !Number.isFinite(cy)) {
    return { turn: 0, climb: 0, roll: 0, active: false };
  }
  const dx = x - cx;
  const dy = y - cy;
  const r = Math.hypot(dx, dy);
  const dead = span * CURSOR_AIM.deadzone;
  if (r <= dead) return { turn: 0, climb: 0, roll: 0, active: false };
  const outer = span * CURSOR_AIM.outer;
  const k = Math.min(1, (r - dead) / Math.max(1e-6, outer - dead));
  const mag = k ** CURSOR_AIM.curve;
  const turn = (dx / r) * mag;
  const climb = -(dy / r) * mag * (invert ? -1 : 1);
  return { turn, climb, roll: turn * CURSOR_AIM.bank, active: true };
}

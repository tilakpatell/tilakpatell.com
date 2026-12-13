// Where the masthead's sky puts its two Earths: pure, so the drawing
// (Sky.jsx) and its test agree. `sep` is the clock's separation
// (../clock/rules.js), 0 with nothing held, 1 with everything.
//
//   skyPlan(w, h, sep) → { a, b, gap, seam, mid }
//     a: this Earth, b: the other: { x, y, r } in the canvas's CSS pixels
//     gap: the dark between their edges; seam: 1 … 0, how hard the
//     boundary between them is wearing; mid: where it wears
//   stars(n) → [{ x, y, r, tw }], the same every time

const clamp01 = (v) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
// (out slowly, then quicker: the first front held is seen, the last one is not a lurch)
const ease = (k) => k * k * (3 - 2 * k);

export const NEAR = 0.02; // the gap with nothing held, as a share of the canvas's short side

export function skyPlan(w, h, sep) {
  const k = clamp01(sep);
  const base = Math.max(1, Math.min(w, h));
  const ra = base * 0.2;
  const rb = base * 0.17;
  const near = base * NEAR;
  // as far as the canvas lets them part, a margin kept at either edge
  const far = Math.max(near, Math.min(w * 0.46, w - 2 * (ra + rb) - base * 0.08));
  const gap = near + (far - near) * ease(k);
  const cx = w / 2;
  const cy = h * 0.4;
  return {
    a: { x: cx - gap / 2 - ra, y: cy, r: ra },
    b: { x: cx + gap / 2 + rb, y: cy - base * 0.03, r: rb },
    gap,
    seam: 1 - k,
    mid: { x: cx, y: cy - base * 0.015 },
  };
}

export const stars = (n) => Array.from({ length: n }, (_, i) => ({ x: ((i * 7919) % 1000) / 1000, y: ((i * 104729) % 997) / 997, r: 0.4 + ((i * 31) % 10) / 10, tw: (i % 7) / 7 }));

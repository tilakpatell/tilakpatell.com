// How many device pixels Ultra draws for each CSS one: Astra's rule, or the
// site's own where that is more (the owner, 2026-12-14: "make everything on
// astra level … EXACTLY FOR BASELINE unless its better"; the parity audit's
// pipeline 5). Pure.
//
// Astra (astra:src/main.js:76, src/render.js:114, 192): its Ultra mode is
// min(4096 / long edge, max(1.8, devicePixelRatio × 1.25)); on a card whose
// name is an RTX 4090, 5080, 5090 or 6000 its Auto draws 3840 px on the long
// edge; nothing is drawn past 4096 px a side. On a 1920 × 1080 window that
// is 3456 × 1944, where the site's row drew 2880 × 1620 (its least, 1.5).
//
// The site's own row is the screen's ratio, at least 1.5, at most 2
// (lib/device's BUDGETS.ultra). It is more than Astra's on a 4K monitor at
// 1× (5760 × 3240 against 4096 × 2304) and on a 5K Retina display (its own
// 5120 × 2880 against 4096 × 2304), and stays. So Ultra's ratio is the most
// of the three, and only the chip's longest side holds it
// (lib/three/renderer's fitRatio, runtime/webgpu.js's fitSide).
//
// High, Mid and Low are not raised here: Astra's Auto is min(1.4,
// devicePixelRatio) × its scale, under the site's High on every screen, and
// its Eco is 0.73, under the site's Low.
//
// ASTRA
// astraUltra(w, h, dpr) → Astra's Ultra ratio for a w × h CSS window
// astraStrong(w, h) → the ratio that draws 3840 px on the long edge
// ultra4kRatio(viewport) → the optional Ultra target for a map or flight
// strongCard(renderer) → whether Astra's own list names this card
// siteUltra(dpr, row) → the site's row: the screen's, at least its least, at most its most
// ultraRatio({ w, h, dpr, renderer, row }) → the most of them

export const ASTRA = Object.freeze({
  side: 4096, // _source: astra:src/render.js:192, the hard cap a side
  least: 1.8, // _source: astra:src/main.js:76, Ultra's least ratio
  over: 1.25, // _source: astra:src/main.js:76, Ultra's share over the screen's own
  long: 3840, // _source: astra:src/main.js:76, the 4K mode's and a strong card's long edge
  strong: /RTX\s*(4090|5080|5090|6000)/i, // _source: astra:src/render.js:114
});

const longOf = (w, h) => Math.max(1, w, h);

export const astraUltra = (w, h, dpr = 1, a = ASTRA) => Math.min(a.side / longOf(w, h), Math.max(a.least, dpr * a.over));

export const astraStrong = (w, h, a = ASTRA) => Math.min(a.side, a.long) / longOf(w, h);

// Map and flight can request Astra's 4K target independently of the card
// name. The site has already decided whether to run Ultra. Keep the aspect
// ratio on a tablet or a wide screen and leave a box still measuring alone.
export function ultra4kRatio(viewport) {
  const { w, h } = viewport ?? {};
  if (!(w > 1 && h > 1)) return 0;
  const ratio = astraStrong(w, h);
  // Three floors each side of the drawing buffer. Guard against 3839.999…
  return ratio * longOf(w, h) < ASTRA.long ? ratio * (1 + Number.EPSILON) : ratio;
}

export const strongCard = (renderer = '', a = ASTRA) => a.strong.test(String(renderer ?? ''));

export const siteUltra = (dpr = 1, { ratio = 2, minRatio = 1.5 } = {}) => Math.min(ratio, Math.max(dpr, minRatio));

export function ultraRatio({ w = 0, h = 0, dpr = 1, renderer = '', row } = {}) {
  const own = siteUltra(dpr, row);
  // (no window yet: the row's own, as before)
  if (!(w > 0 && h > 0)) return own;
  return Math.max(own, astraUltra(w, h, dpr), strongCard(renderer) ? astraStrong(w, h) : 0);
}

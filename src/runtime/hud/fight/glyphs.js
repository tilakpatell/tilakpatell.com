// The fight's glyphs as data (the design's frames, scripts/preview/combat-ui/glyphs.svg on claude/combat-ui-frames):
// original drawings in the sight's line, the site's own. Each is a list of strokes in a box of 24 about its middle
// (−12 to 12): `d` an SVG path, `c` a circle [x, y, r], `e` an ellipse [x, y, rx, ry], `dot` filled. The painter (paint.js)
// strokes them in the one weight. Pure data; glyphs.test.js holds every id present and every point inside its box.

export const GLYPHS = Object.freeze({
  'p-focus': [
    { c: [0.0, 0.0, 1.2], dot: true },
    { c: [0.0, 0.0, 5.0] },
    { d: 'M-8.5 -3A9 9 0 0 1 8.5 -3M-8.5 3A9 9 0 0 0 8.5 3' },
  ],
  'p-salvo': [
    {
      d: 'M-6 8V-3M-8 -1L-6 -3.5L-4 -1M0 8V-8M-2 -6L0 -8.5L2 -6M6 8V-3M4 -1L6 -3.5L8 -1',
    },
  ],
  'p-odds': [
    { d: 'M-9.5 -2.5L-4 -5L-1.5 0.5L-7 3Z' },
    { d: 'M2.79 -7.05L9.15 -5.7L7.8 0.66L1.44 -0.69Z' },
    { c: [-5.5, -1.0, 0.9], dot: true },
    { c: [5.2, -3.2, 0.9], dot: true },
  ],
  'p-quad': [{ c: [0.0, 0.0, 6.0] }, { d: 'M0 -10V-7M0 10V7M-10 0H-7M10 0H7' }],
  'p-portal': [{ d: 'M0 0.5A1.5 1.5 0 1 1 1.8 -1A4 4 0 1 1 -3.6 2.4A6.8 6.8 0 1 1 7 4' }],
  'p-wubba': [{ d: 'M-10 0H-6L-4 -4L-1 4L1.5 -2L3.5 1.5H9M7 -2L9.5 0.5L7 3' }],
  'p-magnets': [{ d: 'M-5.5 -8V1A5.5 5.5 0 0 0 5.5 1V-8M-7.5 -5H-3.5M3.5 -5H7.5' }],
  'p-heisenberg': [{ d: 'M-4.5 2V-2.5Q0 -5.5 4.5 -2.5V2M-9.5 3.5Q0 6.5 9.5 3.5' }],
  'p-tractor': [{ d: 'M-9 -8H-3M-6 -8L2.5 3M-6 -8L5.5 -0.5' }, { c: [5.0, 4.5, 3.5] }],
  'p-barrage': [
    { d: 'M0 -9V8' },
    {
      d: 'M-2.5 -3L-8 -6M-2.5 1L-9 0M-2.5 5L-8 6M2.5 -3L8 -6M2.5 1L9 0M2.5 5L8 6',
    },
  ],
  'p-ion': [{ d: 'M-7 9H7M-3.5 6L-5 1L-2 -3L-3.5 -8M3.5 6L2 1L5 -3L3.5 -8' }],
  'p-squadrons': [{ d: 'M-9 5L-6 2L-3 5M-1.5 -1L1.5 -4L4.5 -1M4 7L7 4L10 7' }],
  'p-orbital': [{ d: 'M0 -10V3M-3 0L0 3.5L3 0M-9 9Q0 4.5 9 9' }],
  'p-ground': [{ e: [0.0, 3.0, 7.5, 3.2] }, { d: 'M0 3V-8M-10 3H-8.5M8.5 3H10' }],
  'st-1': [{ d: 'M0 -9V9' }],
  'st-2': [{ d: 'M0 -9V5' }, { c: [0.0, 8.5, 1.2], dot: true }],
  'st-3': [{ d: 'M-7 -4.5A8 8 0 0 0 7 -4.5' }, { d: 'M0 -9V9' }],
  'st-4': [{ d: 'M-7 7L-2.5 -3L2.5 3L7 -7' }],
  'st-5': [{ d: 'M-7 3L0 -5L7 3M-7 8L0 0L7 8' }],
  'st-6': [{ d: 'M0 -9V9M-7 0H7' }, { c: [0.0, 0.0, 4.0] }],
  'st-7': [{ d: 'M-7 -8L-1 -1M1 1L7 8M7 -8L1 -1M-1 1L-7 8' }],
  'c-missile': [{ d: 'M0 -8L8 0L0 8L-8 0Z' }, { c: [0.0, 0.0, 1.2], dot: true }],
  'c-system': [{ d: 'M0 -8L8.5 7H-8.5Z' }, { d: 'M0 -2V2.5' }],
  'm-finisher': [{ d: 'M0 -11V11' }, { d: 'M-2.2 -6.6A7 7 0 0 0 -2.2 6.6M2.2 -6.6A7 7 0 0 1 2.2 6.6' }],
  'm-tail': [{ d: 'M-8 2L0 -4L8 2M-5 7L0 3.2L5 7' }],
  'm-pause': [{ d: 'M-3 -6V6M3 -6V6' }],
  // (Fire: a bolt of two short strokes, the second amendment; a power's mark is a ring, so Fire is not one)
  't-fire': [{ d: 'M2.5 -8.5L-3 -0.5' }, { d: 'M3 0.5L-2.5 8.5' }],
  't-boost': [{ d: 'M-6 2L0 -4L6 2M-6 8L0 2L6 8' }],
  't-target': [{ d: 'M-8 -4V-8H-4M4 -8H8V-4M8 4V8H4M-4 8H-8V4' }],
  't-line': [{ d: 'M-7 -5H7M-7 0H7M-7 5H3' }],
  't-rock-up': [{ d: 'M-6 3L0 -3L6 3' }],
  't-rock-down': [{ d: 'M-6 -3L0 3L6 -3' }],
  't-strike': [{ d: 'M-7 8L7 -8M3 -8H7V-4' }],
  't-guard': [{ d: 'M-8 4L0 -6L8 4' }, { d: 'M-8 4H8' }],
  't-dodge': [{ d: 'M-8 4Q-2 -6 8 -2M5 -5L8 -2L5 1' }],
  't-stance': [{ d: 'M-6 -6A8.5 8.5 0 1 1 -8 3M-6 -6V-2M-6 -6H-2' }],
  't-force': [
    { c: [0.0, 0.0, 1.2], dot: true },
    {
      d: 'M-5 -5A7 7 0 0 1 5 -5M-5 5A7 7 0 0 0 5 5M-8.5 -8.5A12 12 0 0 1 8.5 -8.5',
    },
  ],
  't-lock': [{ d: 'M-8 -3V-8H-3M3 -8H8V-3M8 3V8H3M-3 8H-8V3' }, { c: [0.0, 0.0, 1.2], dot: true }],
});

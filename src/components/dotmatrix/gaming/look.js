// Dot Matrix’s gaming world’s look (components/worlds/looks.js): scanned. The
// ground wears four of the site’s photo scans (lib/three/core: Poly Haven,
// CC0) under the one picture (lib/three/picture.js), whose film maps tone, so
// it is a look apart from the island’s dither (../look.js), which it does not
// draw. The retro district keeps the island’s look inside its plaza
// (docs/superpowers/specs/2026-12-15-dot-matrix-gaming-world-design.md).

export const LOOK = {
  art: 'scanned',
  tone: 'none',
  bloom: false,
  why: {
    tone: 'the one picture’s film maps tone (lib/three/picture.js’s filmOn), not the house’s Neutral',
  },
};

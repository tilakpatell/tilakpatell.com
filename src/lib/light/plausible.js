// Whether a surface's numbers are ones a real surface has: read over a
// material's texels (scripts/light/audit.mjs samples them by area off a ship's
// own file), against the ranges src/lib/light/physics.js gives. Pure.
//
// plausible({ metal: [texel metalness…], base: [[r, g, b]…], rough: [roughness…], name }) → {
//   share: { metal, grey, smooth }, mean: { metal, rough, base }, faults: [{ kind, share, why }] }
//   grey: texels whose metalness is neither paint (under 0.1) nor metal (over 0.9): a half mirror no material is
//   metal: texels over 0.9; smooth: texels under roughness 0.1
// LIMITS: the shares and levels past which a fault is called

import { luma } from './physics.js';

export const LIMITS = Object.freeze({
  // a fifth of a material's area in between: a mask is binary, its edges a few texels wide, not a fifth
  grey: 0.2,
  // a metal darker than any measured one (gunmetal's oxide 0.2) reads as a black mirror
  darkMetal: 0.15,
  // paint brighter than fresh snow, or darker than charcoal
  paintMost: 0.9,
  paintLeast: 0.02,
  // a hull mostly mirror-smooth: nothing outside a polished part is under 0.1
  smooth: 0.5,
});

const mean = (xs) => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length);

export function plausible({ metal, base, rough, name = '' }) {
  const n = metal.length;
  const grey = metal.filter((m) => m > 0.1 && m < 0.9).length / Math.max(1, n);
  const metalShare = metal.filter((m) => m >= 0.9).length / Math.max(1, n);
  const smooth = rough.filter((r) => r < 0.1).length / Math.max(1, n);
  const faults = [];
  if (grey > LIMITS.grey) faults.push({ kind: 'grey-metal', share: grey, why: 'metalness between paint and metal over much of it: a half mirror no material is' });
  const metalLum = base.filter((_, i) => metal[i] >= 0.9).map(luma);
  if (metalLum.length > n * 0.1 && mean(metalLum) < LIMITS.darkMetal) faults.push({ kind: 'dark-metal', share: metalShare, why: `metal with a reflectance of ${mean(metalLum).toFixed(2)}, darker than any metal: a black mirror in space` });
  const paintLum = base.filter((_, i) => metal[i] <= 0.1).map(luma);
  if (paintLum.length > n * 0.1) {
    const p = mean(paintLum);
    if (p > LIMITS.paintMost) faults.push({ kind: 'paint-too-bright', share: paintLum.length / n, why: `paint albedo ${p.toFixed(2)}, over fresh snow's` });
    if (p < LIMITS.paintLeast) faults.push({ kind: 'paint-too-dark', share: paintLum.length / n, why: `paint albedo ${p.toFixed(2)}, under charcoal's` });
  }
  if (smooth > LIMITS.smooth && !/glass|viewport|window|canopy|screen/i.test(name)) faults.push({ kind: 'mirror-hull', share: smooth, why: 'most of it under roughness 0.1: a mirror' });
  return {
    share: { metal: metalShare, grey, smooth },
    mean: { metal: mean(metal), rough: mean(rough), base: [0, 1, 2].map((c) => mean(base.map((b) => b[c]))) },
    faults,
  };
}

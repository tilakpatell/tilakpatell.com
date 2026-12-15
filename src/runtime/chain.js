// The classic chain's rules, pure: what a 'glsl' world's post chain may
// hold (webgl.js builds it) and what it draws at a quality row and a pace
// step. Three.js stays out of here, so the rules are tested in Node.
//
// The vocabulary, in the order a chain may hold it (CLASSIC):
//   { kind: 'render', scene, camera }
//   { kind: 'ao', scene, camera, radius?, thickness?, intensity?, samples? }
//       three's GTAOPass at half the drawn size, blended over what was
//       rendered: contact shade in corners and under what stands. After a
//       render, before bloom and output. On every level, at the pace's
//       sharpest step: the first thing shed when frames run late.
//   { kind: 'bloom', strength?, radius?, threshold?, knee?, peak?, falloff? }
//   { kind: 'shader', material, textureID? }
//   { kind: 'output', develop? }   the tone map and the sRGB encode, with a
//       static blue-noise dither under a step of 8 bits, so a dark gradient
//       does not band. With `develop: { level }` (a world lit in scene
//       light: lib/three/light/develop.js) the same draw is the lens, the
//       eye and the print: a veil of the frame's own blur with no
//       threshold, an exposure opened and closed by the neighbourhood, and
//       the grade on the mapped picture; `level` (low, mid, high, ultra)
//       says how large its chain of mips starts and how far it reaches,
//       never whether a part is there. A chain that develops names no
//       bloom of its own: the veil is its bloom.
//   { kind: 'smaa' }   three's SMAAPass, on the encoded picture: after
//       output. Drawn where the target has no samples because the pixels
//       are small (lib/three/finish's edgesAt); a chain that names none
//       gets one at its end.
//
// checkChain(passes) → passes, or throws
// chainLook({ row, ratio, level, ao }) → { samples, smaa, ao, dither }

import { edgesAt } from '../lib/three/finish';
import { NODE_PASSES } from '../lib/three/light/post';

export const CLASSIC = ['render', 'ao', 'bloom', 'shader', 'output', 'smaa'];

export function checkChain(passes) {
  let rendered = false;
  let output = false;
  let smaa = 0;
  const after = new Set();
  for (const p of passes) {
    const { kind } = p;
    if (!CLASSIC.includes(kind)) {
      if (NODE_PASSES.has(kind)) throw new Error(`a ${kind} pass needs the node renderer (a 'nodes' world): the classic chain takes ${CLASSIC.join(', ')}`);
      throw new Error(`unknown pass ${kind}`);
    }
    if (kind === 'ao') {
      if (!rendered) throw new Error('an ao pass follows a render');
      for (const later of ['bloom', 'output']) if (after.has(later)) throw new Error(`an ao pass comes before ${later}`);
      if (!p.scene || !p.camera) throw new Error('an ao pass needs its scene and camera');
    }
    if (kind === 'smaa') {
      if (!output) throw new Error('an smaa pass follows output');
      if (++smaa > 1) throw new Error('one smaa pass to a chain');
    }
    if (kind === 'output' && p.develop && after.has('bloom')) throw new Error('a developed output is its own bloom: the chain names no other');
    if (kind === 'render') rendered = true;
    if (kind === 'output') output = true;
    after.add(kind);
  }
  return passes;
}

// (`row`: lib/device's budget row, the visitor's video settings in its
// samples; `ratio`: device pixels a CSS one the scene is drawn at; `level`:
// the pace's step; `ao`: whether the chain asked for occlusion.) Every
// level draws the same things (the owner, 2026-12-14: Low and Mid get High's
// picture, made to run by amount): occlusion where asked, smoothed edges,
// the dither. What Mid and Low spare is the multisampled half-float target:
// their edges are SMAA's at every ratio (three passes over the drawn pixels,
// which on Low are the screen's own at most), never samples. Mid with its
// samples at 0 is the visitor's anti-aliasing turned off: none; Low's row
// has none of its own, so there it cannot be told apart and SMAA stays.
// A row whose `antialias` is false (Low's on a software renderer, where
// every sample and every pass is the processor's: lib/device's rowOf and
// docs/decisions/2026-12-14-low-on-a-software-renderer-is-not-multisampled.md)
// gets neither.
// The occlusion costs half the drawn size a side: at Low's 1× 1080p, 0.52 M
// pixels × GTAO's samples, and it is the first thing the pace sheds.
export function chainLook({ row, ratio = 1, level = 0, ao = false } = {}) {
  const high = row?.tier === 'high';
  const edges = row?.antialias === false ? { samples: 0, smaa: false } : high ? edgesAt(ratio, { cap: row.samples ?? 0, smaa: true }) : { samples: 0, smaa: Boolean(row) && (row.tier === 'low' || (row.samples ?? 0) > 0) };
  return { samples: edges.samples, smaa: edges.smaa, ao: Boolean(ao) && Boolean(row) && level === 0, dither: Boolean(row) };
}

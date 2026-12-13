// The classic chain's rules, pure: what a 'glsl' world's post chain may
// hold (webgl.js builds it) and what it draws at a quality row and a pace
// step. Three.js stays out of here, so the rules are tested in Node.
//
// The vocabulary, in the order a chain may hold it (CLASSIC):
//   { kind: 'render', scene, camera }
//   { kind: 'ao', scene, camera, radius?, thickness?, intensity?, samples? }
//       three's GTAOPass at half the drawn size, blended over what was
//       rendered: contact shade in corners and under what stands. After a
//       render, before bloom and output. High and Ultra only, at the pace's
//       sharpest step: the first thing shed when frames run late.
//   { kind: 'bloom', strength?, radius?, threshold?, knee?, peak?, falloff? }
//   { kind: 'shader', material, textureID? }
//   { kind: 'output' }   the tone map and the sRGB encode, with a static
//       blue-noise dither under a step of 8 bits (all but Low), so a dark
//       gradient does not band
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
    if (kind === 'render') rendered = true;
    if (kind === 'output') output = true;
    after.add(kind);
  }
  return passes;
}

// (`row`: lib/device's budget row, the visitor's video settings in its
// samples; `ratio`: device pixels a CSS one the scene is drawn at; `level`:
// the pace's step; `ao`: whether the chain asked for occlusion.) Only High
// and Ultra (the 'high' tier's rows) pay for anything new: Mid and Low keep
// the target they had, with no samples, as the owner's rule for anything
// that costs a frame has it.
export function chainLook({ row, ratio = 1, level = 0, ao = false } = {}) {
  const high = row?.tier === 'high';
  const edges = edgesAt(ratio, { cap: high ? (row.samples ?? 0) : 0, smaa: high });
  return { samples: edges.samples, smaa: edges.smaa, ao: Boolean(ao) && high && level === 0, dither: Boolean(row) && row.tier !== 'low' };
}

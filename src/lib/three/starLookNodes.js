// A sky's stars, drawn on the node renderer: the twin of starLook.js, its
// GLSL's sums in TSL, so a star that is a place looks the same on either
// renderer (scripts/twin-parity's galaxy:sky: cases hold the two together).
// The numbers are lib/space/starSky.js's, as starLook.js's are.
//
// The node renderer has no point size, so a star is a quad: an instanced
// square (its corners `aCorner`, from -0.5 to 0.5) as many pixels across as
// the GLSL's gl_PointSize would be, its middle where the star truly is; the
// quad's own coordinate stands in for gl_PointCoord, and the instance's index
// for gl_VertexID (which star the nose is on: uFocus). Everything else is
// starLook.js's, line for line: the light by how much of it arrives, its
// colour toward white the fainter it is, the beat of the one the nose is on,
// its waver, the halo and the spikes of the biggest, the soft round core
// never narrower than about two thirds of a pixel, and one too small for the
// pixels dimmed rather than widened.
//
// starNodeUniforms() → { uDpr, uTime, uLive, uFocus }: uniform nodes, fresh (starLook.js's starUniforms)
// starNodes(radius, u, { fade }) → { vertexNode, colorNode }: for a MeshBasicNodeMaterial over an
//   InstancedBufferGeometry with `aCorner` (vec2, per vertex) and, per instance, `position`
//   (the star's way, a unit vec3), `aStops`, `aColor` (its tint) and `aSeed`; `radius` how
//   far out the stars sit (starLook.js's starDefines(radius)); `fade` (a number or a node,
//   1 by default, as the galaxy's sky passes it) dims each star's light as starOut's does,
//   before its colour is told by it (the universe map's sky passes one of its own)

import * as tsl from 'three/tsl';
import { SHIMMER, SKY_STAR } from '../space/starSky';
import { NYQUIST_SIGMA_PX, createStarPsfNodes, planckianStarRgb, pogsonFlux, starClipZ } from '../../astra/sky/starPsfNode';

const { Fn, abs, attribute, cameraProjectionMatrix, clamp, dot, exp, float, fract, instanceIndex, length, max, min, mix, modelViewMatrix, select, sin, smoothstep, step, uniform, vec2, vec3, vec4, viewportSize } = tsl;

export { NYQUIST_SIGMA_PX, createStarPsfNodes, planckianStarRgb, pogsonFlux };
export const starNodeUniforms = () => ({ uDpr: uniform(1), uTime: uniform(0), uLive: uniform(1), uFocus: uniform(-1) });

export function starNodes(radius, u, { fade = 1, reversedDepth = 'auto', minSigmaPx = NYQUIST_SIGMA_PX } = {}) {
  const dir = attribute('position', 'vec3');
  const stops = attribute('aStops', 'float');
  const tint = attribute('aColor', 'vec3');
  const seed = attribute('aSeed', 'float');
  const corner = attribute('aCorner', 'vec2');

  // (starOut: per star, in the vertex stage)
  const bright0 = clamp(float(SKY_STAR.bright[0]).add(stops.mul(SKY_STAR.bright[1])), 0, SKY_STAR.bright[2]).mul(fade);
  const size0 = clamp(float(SKY_STAR.size[0]).add(max(stops, 0).mul(SKY_STAR.size[1])), SKY_STAR.size[0], SKY_STAR.size[2]);
  // its colour: toward white by how faint it is (lib/space/starSky.js's starHue)
  const grey = vec3(dot(tint, vec3(1 / 3)));
  const hue = mix(grey, tint, mix(float(SKY_STAR.sat[0]), float(SKY_STAR.sat[1]), smoothstep(0, SKY_STAR.bright[2], bright0)));
  // the one the nose is on: brighter, bigger, and beating
  const focus = float(1).sub(step(0.5, abs(float(instanceIndex).sub(u.uFocus))));
  const beat = focus.mul(float(0.75).add(sin(u.uTime.mul(6)).mul(0.25).mul(u.uLive)));
  const bright = max(bright0, focus.mul(0.6)).mul(beat.mul(0.9).add(1));
  const size = mix(size0, max(size0, SKY_STAR.big[1]), focus);
  const big = smoothstep(SKY_STAR.big[0], SKY_STAR.big[1], size);
  // subtle per-star chromatic variance seeded deterministically (no atmospheric flicker in vacuum)
  const a = fract(seed.mul(7.31).add(0.17));
  const b = fract(seed.mul(13.7).add(0.61));
  const w1 = mix(float(SHIMMER.rate[0]), float(SHIMMER.rate[1]), a);
  const lean = sin(u.uTime.mul(w1).add(seed.mul(40)))
    .mul(0.6)
    .add(sin(u.uTime.mul(w1).mul(b.mul(0.4).add(1.618)).add(b.mul(40))).mul(0.4))
    .mul(u.uLive)
    .mul(focus);
  const c = hue.mul(vec3(1, 0, -1).mul(lean.mul(SHIMMER.hue)).add(1));
  const color = max(c, 0)
    .mul(bright)
    .mul(big.mul(1.6).add(1))
    .mul(lean.mul(SHIMMER.amp).add(1))
    .toVarying('vStarColor');
  const want = size.mul(u.uDpr);
  const sigmaOpt = max(want.mul(0.22), 0.15);
  const sigmaEff = max(sigmaOpt, minSigmaPx);
  // quad width covers 3.2 sigma each side so Gaussian tails decay smoothly with zero square clip
  const px = max(sigmaEff.mul(6.4), 4.0).mul(big.mul(1.35).add(1));
  const vBig = big.toVarying('vStarBig');
  const vPx = px.toVarying('vStarPx');
  const vSigmaOpt = sigmaOpt.toVarying('vStarSigmaOpt');
  const vSigmaEff = sigmaEff.toVarying('vStarSigmaEff');

  // Reversed-Z safe far-plane clip Z (z = 0 under WebGPU reversed-Z, p.w * 0.99999 under standard-Z)
  const vertexNode = Fn(() => {
    const p = cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(dir.mul(radius), 1))).toVar();
    const off = corner.mul(px).div(viewportSize.mul(0.5)).mul(p.w);
    const clipZ = starClipZ(tsl, p, reversedDepth);
    return select(bright.greaterThan(0), vec4(p.xy.add(off), clipZ, p.w), vec4(2, 2, 2, 1));
  })();

  // Nyquist-clamped (sigma_eff >= 0.58 px), 2D-flux-conserving Gaussian PSF
  // Zero synthetic diffraction spikes, zero non-physical +0.4 linear floor inflation
  const pointCoord = vec2(corner.x.add(0.5), float(0.5).sub(corner.y)).toVarying('vStarCoord');
  const colorNode = Fn(() => {
    const q = pointCoord.sub(0.5).mul(vPx).toVar();
    const r = length(q).toVar();
    const ratio = vSigmaOpt.div(vSigmaEff);
    const fluxScale = min(float(1), ratio.mul(ratio));
    const core = exp(r.mul(r).negate().div(vSigmaEff.mul(vSigmaEff).mul(2))).mul(fluxScale);
    const wingSigma = vSigmaEff.mul(2.15);
    const scatterWing = exp(r.mul(r).negate().div(wingSigma.mul(wingSigma).mul(2))).mul(0.08).mul(fluxScale).mul(vBig);
    const windowEdge = float(1).sub(smoothstep(vPx.mul(0.42), vPx.mul(0.5), r));
    return vec4(color.mul(core.add(scatterWing)).mul(windowEdge), 1);
  })();

  return { vertexNode, colorNode };
}

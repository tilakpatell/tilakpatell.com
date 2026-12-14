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

import { Fn, abs, attribute, cameraProjectionMatrix, clamp, dot, exp, float, fract, instanceIndex, length, max, min, mix, modelViewMatrix, select, sin, smoothstep, step, uniform, vec2, vec3, vec4, viewportSize } from 'three/tsl';
import { SHIMMER, SKY_STAR } from '../space/starSky';

export const starNodeUniforms = () => ({ uDpr: uniform(1), uTime: uniform(0), uLive: uniform(1), uFocus: uniform(-1) });

export function starNodes(radius, u, { fade = 1 } = {}) {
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
  // its waver (lib/space/starSky.js's shimmerAt): two slow sines of its own
  const a = fract(seed.mul(7.31).add(0.17));
  const b = fract(seed.mul(13.7).add(0.61));
  const w1 = mix(float(SHIMMER.rate[0]), float(SHIMMER.rate[1]), a);
  const lean = sin(u.uTime.mul(w1).add(seed.mul(40)))
    .mul(0.6)
    .add(sin(u.uTime.mul(w1).mul(b.mul(0.4).add(1.618)).add(b.mul(40))).mul(0.4))
    .mul(u.uLive);
  const c = hue.mul(vec3(1, 0, -1).mul(lean.mul(SHIMMER.hue)).add(1));
  const color = max(c, 0)
    .mul(bright)
    .mul(big.mul(1.6).add(1))
    .mul(lean.mul(SHIMMER.amp).add(1))
    .toVarying('vStarColor');
  const want = size.mul(u.uDpr);
  const px = max(want, 3).mul(big.mul(2.2).add(1));
  const vBig = big.toVarying('vStarBig');
  const vPx = px.toVarying('vStarPx');
  const vWant = want.toVarying('vStarWant');

  // its quad: px across, round where the star is, at the far plane (as the GLSL's p.w * 0.99999); none with no light
  const vertexNode = Fn(() => {
    const p = cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(dir.mul(radius), 1))).toVar();
    const off = corner.mul(px).div(viewportSize.mul(0.5)).mul(p.w);
    return select(bright.greaterThan(0), vec4(p.xy.add(off), p.w.mul(0.99999), p.w), vec4(2, 2, 2, 1));
  })();

  // (STAR_FRAG: the quad's own coordinate as gl_PointCoord, y down as it is)
  const pointCoord = vec2(corner.x.add(0.5), float(0.5).sub(corner.y)).toVarying('vStarCoord');
  const colorNode = Fn(() => {
    const q = pointCoord.sub(0.5).mul(vPx).toVar(); // pixels from where the star is
    const r = length(q).toVar();
    // its light: as wide as the star, never narrower than the pixels can carry, and dimmed by what the widening spread
    const natural = vWant.mul(0.2);
    const sigma = max(natural, 0.65);
    const unit = vPx.div(vBig.mul(2.2).add(1)).toVar(); // (the core's width: the sprite is wider for a halo)
    const core = exp(r.mul(r).negate().div(sigma.mul(sigma).mul(2)))
      .mul(min(1, natural.div(0.65).add(0.4)))
      .mul(float(1).sub(smoothstep(0.38, 0.5, r.div(unit))));
    const d = r.div(unit).toVar();
    const halo = exp(d.mul(-3.2)).mul(0.22).mul(vBig);
    const spikes = exp(abs(q.x.div(unit)).mul(-26))
      .add(exp(abs(q.y.div(unit)).mul(-26)))
      .mul(exp(d.mul(-2.4)))
      .mul(0.5)
      .mul(vBig);
    // (GLSL's smoothstep(1.6, 1.1, d), its edges the wrong way round: written the right way round, the same)
    const fade = float(1).sub(smoothstep(1.1, 1.6, d));
    return vec4(color.mul(core.add(halo.add(spikes).mul(fade))), 1);
  })();

  return { vertexNode, colorNode };
}

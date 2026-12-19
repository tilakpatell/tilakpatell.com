// Middle-earth's picture finish: linear HDR in, display colour out, in ONE pass.
//
// The tone map is AgX Punchy (lib/three/filmTone's agxToneMapNode: a pure-TSL
// node, +0 GLSL), applied once and the sRGB encoding applied once after it
// (renderOutput with NoToneMapping, as lib/three/light/passes.js does after its
// own `tonemap` pass), so a pipeline never tone-maps twice. The renderer's
// exposure is read live (toneMappingExposure: the towns and the Road move it
// each frame), times AGX_GAIN. Punchy's curve sits well under the Neutral the
// towns were lit for (a grey card, 0.18 linear, reads 0.34 encoded at an
// exposure of 1 against Neutral's 0.48 at the towns' 1.4, and its contrast
// crushes deep reds), so the gain lifts the middle and the shadows back (1.45
// on the towns' 1.4 is an exposure near 2: the card at 0.49) while the shoulder
// keeps what Neutral clipped (a sunlit wall at 0.7 reads 0.76, not 0.97).
// Measured on the five shots of the audit: mean luma within a few per cent of
// the Neutral picture's, with the highlights rolling off.
//
// After the tone map, the stage's grade: saturation, a gentle S, the
// shadow/highlight tint, a vignette; then the fine film grain and the blue-noise
// dither that breaks 8-bit banding in dark skies and fog.
//
//   AGX_GAIN, GRAIN, POST_TIERS
//   dithered(vec4) → the same, dithered
//   toneNode(picture, gain?) → linear HDR picture → display-linear 0…1 (AgX Punchy)
//   finishNode(u, { gain, grain, dither }) → (picture) → the display-ready vec4;
//     `u` is lib/three/stage3dNodes's gradeUniforms()
//   bloomLook(bloom) → the bloom's numbers held to a selective HDR glow
//   maxAnisotropy(renderer) → the most a ground / stone / road texture takes (≤ 16)

import * as THREE from 'three';
import * as TSL from 'three/tsl';
import { agxToneMapNode } from '../../../../lib/three/filmTone';
import { createBlueNoiseDitherNode } from '../../../../astra/post/ditherNode';

const { Fn, clamp, dot, floor, fract, length, max, mix, renderOutput, screenCoordinate, sin, smoothstep, toneMappingExposure, uv, vec2, vec3, vec4 } = TSL;

export const AGX_GAIN = 1.45;
// the film grain's strength at its finest (one pixel, moving, strongest in the mid-tones)
export const GRAIN = 0.016;

// bloom is selective HDR: what is hotter than a lit wall glows (magma, the Eye,
// candles, Ithildin), a halo and never a haze. Numbers are the stage's classic
// ones (UnrealBloomPass's strength is a third of the node bloom's: stage.js).
export const BLOOM_HDR = Object.freeze({ threshold: [2.2, 2.8], strength: [0.04, 0.067] });
export function bloomLook({ strength, radius, threshold } = {}) {
  const [t0, t1] = BLOOM_HDR.threshold;
  const [s0, s1] = BLOOM_HDR.strength;
  return {
    strength: Math.min(s1, Math.max(s0, (strength ?? s1) * 0.12)),
    radius: radius ?? 0.5,
    threshold: Math.min(t1, Math.max(t0, (threshold ?? 1) + 1.4)),
  };
}

// what each quality tier draws of this finish (the chain's tiers are lib/device's)
export const POST_TIERS = Object.freeze({
  low: { occlusion: false, bloom: false, grain: false, dither: true },
  mid: { occlusion: false, bloom: true, grain: true, dither: true },
  high: { occlusion: true, bloom: true, grain: true, dither: true },
});

export const maxAnisotropy = (renderer) => Math.max(1, Math.min(16, renderer?.getMaxAnisotropy?.() ?? renderer?.capabilities?.getMaxAnisotropy?.() ?? 8));

// AgX Punchy, once: linear HDR → display-linear
export const toneNode = (colour, gain = AGX_GAIN) => agxToneMapNode(TSL, colour, { exposure: toneMappingExposure.mul(gain), punchy: true });

// the blue-noise (TPDF) dither at the last step: ±1/255, which breaks 8-bit banding in dark skies and fog
export const dithered = (colour) => createBlueNoiseDitherNode(TSL, colour, { levels: 255, strength: 1 });

export const finishNode =
  (u, { gain = AGX_GAIN, grain = true, dither = true } = {}) =>
  (picture) =>
    Fn(() => {
      const vUv = uv();
      const shown = renderOutput(toneNode(picture.sample(vUv), gain), THREE.NoToneMapping, THREE.SRGBColorSpace);
      const c = shown.rgb.toVar();
      const l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c.assign(max(mix(vec3(l), c, u.uSat), 0));
      c.assign(mix(c, c.mul(c).mul(c.mul(-2).add(3)), u.uContrast));
      c.addAssign(u.uShadow.mul(l.oneMinus()).mul(l.oneMinus()).add(u.uHigh.mul(l).mul(l)));
      const q = vUv.sub(0.5).mul(vec2(u.uAspect, 1));
      c.mulAssign(u.uVignette.mul(smoothstep(0.3, 1.05, length(q).mul(1.3))).oneMinus());
      if (grain) {
        // (35 mm: a pixel-fine grain, new each frame, strongest in the mid-tones and gone in the black)
        const n = fract(sin(dot(floor(screenCoordinate.xy).add(fract(u.uTime).mul(71)), vec2(12.9898, 78.233))).mul(43758.5453));
        c.addAssign(n.sub(0.5).mul(u.uGrain).mul(l.mul(l.oneMinus()).mul(4).add(0.25)));
      }
      const out = vec4(clamp(c, 0, 1), 1);
      return dither ? dithered(out) : out;
    })();

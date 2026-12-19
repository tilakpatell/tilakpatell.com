// Pure-TSL half-resolution bilateral Ground-Truth Ambient Occlusion (Jimenez 2016).
// Reversed-Z native (avoids a full-res 32-bit float depth inversion pass),
// 2-4 slices x 3-4 steps rotated by R2 / interleaved gradient noise, separable
// depth-aware bilateral blur, and Jimenez multi-bounce luminance compensation.
// Zero raw GLSL sites; clean dispose() and automatic quality-tier scaling.

import { HalfFloatType, LinearFilter } from 'three';
import {
  Fn,
  If,
  Loop,
  abs,
  acos,
  clamp,
  cos,
  cross,
  dot,
  exp,
  float,
  getViewPosition,
  int,
  interleavedGradientNoise,
  length,
  log2,
  max,
  min,
  mix,
  normalize,
  rtt,
  screenCoordinate,
  screenSize,
  sin,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';

const PI = Math.PI;
const HALF_PI = Math.PI * 0.5;
const R2_G = 1.324717957244746;
const R2_A1 = 1 / R2_G;
const R2_A2 = 1 / (R2_G * R2_G);

export const GTAO_TIERS = Object.freeze({
  ultra: Object.freeze({ enabled: true, slices: 4, steps: 4, resolutionScale: 0.5, blurRadius: 2 }),
  high: Object.freeze({ enabled: true, slices: 3, steps: 4, resolutionScale: 0.5, blurRadius: 2 }),
  mid: Object.freeze({ enabled: true, slices: 2, steps: 3, resolutionScale: 0.5, blurRadius: 1 }),
  low: Object.freeze({ enabled: true, slices: 2, steps: 3, resolutionScale: 0.35, blurRadius: 1 }),
  off: Object.freeze({ enabled: false, slices: 0, steps: 0, resolutionScale: 0, blurRadius: 0 }),
});

/** Resolves the GTAO configuration for a quality tier and backend (WebGPU / WebGL2 / classic). */
export function gtaoTierFor(quality = 'high', { webgpu = true, backend = null } = {}) {
  const kind = backend ?? (webgpu ? 'webgpu' : 'nodes-webgl');
  if (kind === 'webgl' || quality === 'off') return GTAO_TIERS.off;
  if (kind === 'nodes-webgl') {
    if (quality === 'low') return GTAO_TIERS.off;
    return quality === 'ultra' || quality === 'high' ? GTAO_TIERS.mid : GTAO_TIERS.low;
  }
  return GTAO_TIERS[quality] ?? GTAO_TIERS.high;
}

/** Roberts R2 quasi-random low-discrepancy sequence in [0, 1)^2. */
export function r2Noise(x, y) {
  const n = Math.floor(x) * 0.7548776662466927 + Math.floor(y) * 0.5698402909980532;
  const u = (0.5 + R2_A1 * n) % 1;
  const v = (0.5 + R2_A2 * (n + Math.floor(y))) % 1;
  return [u < 0 ? u + 1 : u, v < 0 ? v + 1 : v];
}

/** Reconstructs linear negative view-space Z from perspective NDC depth in [0, 1]. */
export function reconstructViewZ(depth, near, far, reversedZ = true) {
  const d = reversedZ ? 1 - depth : depth;
  const denom = (far - near) * d - far;
  if (Math.abs(denom) < 1e-8) return -far;
  return (near * far) / denom;
}

/** Returns true when a raw depth sample lies on the far sky plane. */
export const isSkyDepth = (depth, reversedZ = true) => (reversedZ ? depth <= 1e-7 : depth >= 1 - 1e-7);

/** Analytical cosine-weighted visibility integral over horizon arc [h1, h2] around projected normal n. */
export function integrateArc(h1, h2, n) {
  const cosN = Math.cos(n);
  const sinN = Math.sin(n);
  const a = -Math.cos(2 * h1 - n) + cosN + 2 * h1 * sinN;
  const b = -Math.cos(2 * h2 - n) + cosN + 2 * h2 * sinN;
  return Math.max(0, Math.min(1, 0.25 * (a + b)));
}

/** Depth-aware bilateral Gaussian blur weight using log2 linear depth differences. */
export function bilateralWeight(offset, deltaLogDepth, sigmaSpatial = 1.5, sigmaDepth = 0.08) {
  const ws = Math.exp(-(offset * offset) / (2 * sigmaSpatial * sigmaSpatial));
  const wd = Math.exp(-(deltaLogDepth * deltaLogDepth) / (2 * sigmaDepth * sigmaDepth));
  return ws * wd;
}

/**
 * Jimenez et al. (2016) multi-bounce ambient occlusion approximation (CPU twin).
 * Preserves warm saturation in sand, skin, gold, and foliage crevices instead of grey-black mud.
 */
export function aoMultiBounce(ao, albedo) {
  const x = Math.max(0, Math.min(1, Number(ao) || 0));
  return [0, 1, 2].map((i) => {
    const c = Math.max(0, Math.min(1, Number(albedo?.[i] ?? albedo ?? 0.5)));
    const a = 2.0404 * c - 0.3324;
    const b = -4.7951 * c + 0.6417;
    const k = 2.7552 * c + 0.6903;
    return Math.max(x, Math.min(1, ((x * a + b) * x + k) * x));
  });
}

/** Pure-TSL Jimenez multi-bounce AO node (returns vec3 colored visibility multiplier in [0, 1]). */
export function aoMultiBounceNode(aoScalar, albedoVec3) {
  const x = clamp(float(aoScalar), 0, 1);
  const c = clamp(vec3(albedoVec3), 0, 1);
  const a = c.mul(2.0404).sub(0.3324);
  const b = c.mul(-4.7951).add(0.6417);
  const k = c.mul(2.7552).add(0.6903);
  return clamp(max(vec3(x), x.mul(a).add(b).mul(x).add(k).mul(x)), 0, 1);
}

/**
 * Creates a reversed-Z-native, half-res bilateral GTAO pass in pure Three.js TSL.
 * Returns `{ node, textureNode, rawPass, blurH, blurV, uniforms, apply(colorNode, albedoNode), tier, dispose() }`.
 */
export function createGtaoNode({
  depthNode,
  normalNode,
  camera,
  quality = 'high',
  webgpu = true,
  backend = null,
  reversedZ = true,
  radius = 1.25,
  thickness = 0.85,
  strength = 0.85,
  falloffStart = 0.25,
  depthSigma = 0.085,
  resolutionScale = null,
  slices = null,
  steps = null,
  blurRadius = null,
} = {}) {
  const tier = gtaoTierFor(quality, { webgpu, backend });
  const sliceCount = Math.max(1, Math.min(4, Math.round(slices ?? (tier.slices || 2))));
  const stepCount = Math.max(1, Math.min(6, Math.round(steps ?? (tier.steps || 3))));
  const scale = Math.max(0.25, Math.min(1, resolutionScale ?? (tier.resolutionScale || 0.5)));
  const bRadius = Math.max(0, Math.min(4, Math.round(blurRadius ?? (tier.blurRadius || 1))));

  const uProj = uniform(camera.projectionMatrix);
  const uInvProj = uniform(camera.projectionMatrixInverse);
  const uRadius = uniform(radius);
  const uThickness = uniform(thickness);
  const uStrength = uniform(strength);
  const uFalloff = uniform(falloffStart);
  const uDepthSigma = uniform(depthSigma);
  const isSky = (d) => (reversedZ ? d.lessThanEqual(1e-7) : d.greaterThanEqual(1 - 1e-7));

  const readDepth = (coord) => depthNode.sample(clamp(coord, 0, 1)).level(0).r;

  const rawFn = Fn(() => {
    const centerUv = uv();
    const rawD = readDepth(centerUv);
    const outAo = float(1).toVar();
    const outLogZ = float(20).toVar();

    If(isSky(rawD).not(), () => {
      const posV = getViewPosition(centerUv, rawD, uInvProj).toVar();
      const negZ = max(posV.z.negate(), float(1e-3));
      outLogZ.assign(log2(negZ));

      const viewV = normalize(posV.negate());
      const normalV = normalize(normalNode.sample(centerUv).xyz);

      // Project world radius into screen-space UV radius; allow shrinking to 0 at grazing far distances
      // and fade smoothly past 80 m to prevent depth-quantization waves on flat desert horizons.
      const focalY = max(abs(uProj.element(1).element(1)), float(0.25));
      const aspect = max(screenSize.x.div(max(screenSize.y, float(1))), float(0.25));
      const projRadius = clamp(uRadius.mul(focalY).mul(0.5).div(negZ), float(0.0), float(0.18));
      const distFade = smoothstep(float(45), float(110), negZ).oneMinus();
      const invRadius = float(1).div(max(uRadius, float(1e-3)));

      // Interleaved gradient noise + R2 shift removes radial banding at 2-4 slices.
      const noiseAngle = interleavedGradientNoise(screenCoordinate.xy).mul(PI / sliceCount);
      const noiseStep = interleavedGradientNoise(screenCoordinate.xy.add(vec2(17.13, 31.71)));

      const visibility = float(0).toVar();
      const sliceAngleStep = PI / sliceCount;

      // Early-out far grazing desert pixels to prevent banding and save GPU cycles.
      If(distFade.greaterThan(0.01).and(projRadius.greaterThan(0.0005)), () => {
      Loop({ start: int(0), end: int(sliceCount), type: 'int', condition: '<' }, ({ i }) => {
        const phi = float(i).mul(sliceAngleStep).add(noiseAngle);
        const omega = vec2(cos(phi), sin(phi));
        const stepUv = vec2(omega.x.div(aspect), omega.y).mul(projRadius);

        // Slice plane tangent basis in view space (screen Y is flipped in WebGPU UV).
        const dirV = vec3(omega.x, omega.y.negate(), 0);
        const orthoDir = dirV.sub(viewV.mul(dot(dirV, viewV)));
        const axisV = normalize(cross(orthoDir, viewV));
        const projN = normalV.sub(axisV.mul(dot(normalV, axisV)));
        const projNLen = max(length(projN), float(1e-4));
        const signN = dot(orthoDir, projN).greaterThanEqual(0).select(float(1), float(-1));
        const cosN = clamp(dot(projN, viewV).div(projNLen), -1, 1);
        const nAngle = signN.mul(acos(cosN));

        const sliceUv = stepUv.toVar(); // (held out here: nothing of this slice is made again inside the march)
        const lowHorizon1 = cos(nAngle.sub(HALF_PI));
        const lowHorizon2 = cos(nAngle.add(HALF_PI));
        const c1 = lowHorizon1.toVar();
        const c2 = lowHorizon2.toVar();

        // (named: three calls every loop's counter `i`, and this one would hide the slice's)
        Loop({ start: int(0), end: int(stepCount), type: 'int', condition: '<', name: 'j' }, ({ j }) => {
          const s = float(j).add(0.25).add(noiseStep.mul(0.75)).div(stepCount);
          const distFrac = s.mul(s); // quadratically bias samples near tight crevices
          const uv1 = centerUv.add(sliceUv.mul(distFrac));
          const uv2 = centerUv.sub(sliceUv.mul(distFrac));

          const d1 = readDepth(uv1);
          If(isSky(d1).not(), () => {
            const hVec = getViewPosition(uv1, d1, uInvProj).sub(posV);
            const hLen = max(length(hVec), float(1e-4));
            const hCos = dot(hVec, viewV).div(hLen);
            const falloff = smoothstep(uFalloff, float(1), hLen.mul(invRadius)).oneMinus();
            const thin = smoothstep(uThickness.mul(uRadius), uThickness.mul(uRadius).mul(2), hLen).oneMinus();
            c2.assign(max(c2, mix(lowHorizon2, hCos, falloff.mul(thin))));
          });

          const d2 = readDepth(uv2);
          If(isSky(d2).not(), () => {
            const hVec = getViewPosition(uv2, d2, uInvProj).sub(posV);
            const hLen = max(length(hVec), float(1e-4));
            const hCos = dot(hVec, viewV).div(hLen);
            const falloff = smoothstep(uFalloff, float(1), hLen.mul(invRadius)).oneMinus();
            const thin = smoothstep(uThickness.mul(uRadius), uThickness.mul(uRadius).mul(2), hLen).oneMinus();
            c1.assign(max(c1, mix(lowHorizon1, hCos, falloff.mul(thin))));
          });
        });

        const h1 = clamp(acos(clamp(c1, -1, 1)).negate(), nAngle.sub(HALF_PI), nAngle.add(HALF_PI));
        const h2 = clamp(acos(clamp(c2, -1, 1)), nAngle.sub(HALF_PI), nAngle.add(HALF_PI));
        const sinN = sin(nAngle);
        const arc1 = cos(h1.mul(2).sub(nAngle)).negate().add(cosN).add(h1.mul(2).mul(sinN));
        const arc2 = cos(h2.mul(2).sub(nAngle)).negate().add(cosN).add(h2.mul(2).mul(sinN));
        visibility.addAssign(projNLen.mul(0.25).mul(arc1.add(arc2)));
      });
      outAo.assign(mix(float(1), clamp(visibility.div(sliceCount), 0, 1), distFade));
      });
    });

    return vec4(outAo, outLogZ, 0, 1);
  });

  const rtOpts = { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter };
  const rawPass = rtt(rawFn(), null, null, rtOpts);
  rawPass.setResolutionScale(scale);

  const makeBlur = (srcPass, axis) =>
    Fn(() => {
      const centerUv = uv();
      const center = srcPass.sample(centerUv).level(0);
      const texel = vec2(float(axis[0]).div(max(screenSize.x, float(1))), float(axis[1]).div(max(screenSize.y, float(1))));
      const acc = center.r.toVar();
      const wSum = float(1).toVar();
      const invTwoSigmaS2 = float(1 / (2 * Math.max(1, bRadius) * Math.max(1, bRadius)));
      const invTwoSigmaD2 = float(1).div(max(uDepthSigma.mul(uDepthSigma).mul(2), float(1e-5)));

      for (let k = -bRadius; k <= bRadius; k++) {
        if (k === 0) continue;
        const tap = srcPass.sample(clamp(centerUv.add(texel.mul(k)), 0, 1)).level(0);
        const dz = tap.g.sub(center.g);
        const w = exp(float(-(k * k)).mul(invTwoSigmaS2).sub(dz.mul(dz).mul(invTwoSigmaD2)));
        acc.addAssign(tap.r.mul(w));
        wSum.addAssign(w);
      }
      return vec4(acc.div(max(wSum, float(1e-4))), center.g, 0, 1);
    });

  let blurH = null;
  let blurV = null;
  let finalPass = rawPass;
  if (bRadius > 0) {
    blurH = rtt(makeBlur(rawPass, [1, 0])(), null, null, rtOpts);
    blurH.setResolutionScale(scale);
    blurV = rtt(makeBlur(blurH, [0, 1])(), null, null, rtOpts);
    blurV.setResolutionScale(scale);
    finalPass = blurV;
  }

  const aoNode = finalPass.sample(uv()).r;

  return {
    node: aoNode,
    textureNode: finalPass,
    rawPass,
    blurH,
    blurV,
    tier: { enabled: true, slices: sliceCount, steps: stepCount, resolutionScale: scale, blurRadius: bRadius },
    uniforms: { radius: uRadius, thickness: uThickness, strength: uStrength, falloffStart: uFalloff, depthSigma: uDepthSigma },
    apply(colorNode, albedoNode = null) {
      const mb = albedoNode ? aoMultiBounceNode(aoNode, albedoNode) : aoMultiBounceNode(aoNode, clamp(colorNode.rgb, 0.08, 0.85));
      const factor = mix(vec3(1, 1, 1), mb, clamp(uStrength, 0, 1));
      return vec4(colorNode.rgb.mul(factor), colorNode.a);
    },
    setResolutionScale(next) {
      const s = Math.max(0.25, Math.min(1, next));
      rawPass.setResolutionScale(s);
      blurH?.setResolutionScale(s);
      blurV?.setResolutionScale(s);
    },
    dispose() {
      blurV?.dispose?.();
      blurH?.dispose?.();
      rawPass.dispose?.();
    },
  };
}

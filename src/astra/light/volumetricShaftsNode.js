// Pure-TSL, physically bounded screen-space crepuscular god-rays and hangar/canyon
// light shafts. Reversed-Z safe, Henyey-Greenstein forward scattering (g = 0.72),
// interleaved-gradient-noise jittered (zero banding), half-resolution RTT, and
// strictly clamped so shafts never wash out AgX black levels. Zero raw GLSL sites.

import { Color, HalfFloatType, LinearFilter, Vector3, Vector4 } from 'three';
import {
  Fn,
  Loop,
  clamp,
  dot,
  float,
  int,
  interleavedGradientNoise,
  max,
  min,
  normalize,
  pow,
  rtt,
  screenCoordinate,
  smoothstep,
  step,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';

const PI = Math.PI;
const clampNum = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export const SHAFT_TIERS = Object.freeze({
  ultra: Object.freeze({ enabled: true, steps: 28, resolutionScale: 0.5 }),
  high: Object.freeze({ enabled: true, steps: 24, resolutionScale: 0.5 }),
  mid: Object.freeze({ enabled: true, steps: 16, resolutionScale: 0.375 }),
  low: Object.freeze({ enabled: true, steps: 12, resolutionScale: 0.25 }),
  off: Object.freeze({ enabled: false, steps: 0, resolutionScale: 0 }),
});

export const DEFAULT_SHAFT_G = 0.72;
export const DEFAULT_MAX_CONTRIBUTION = 0.38;

/** Resolves volumetric shaft step count and buffer scale for a quality tier. */
export function shaftsTierFor(quality = 'high') {
  return SHAFT_TIERS[quality] ?? SHAFT_TIERS.high;
}

/** Normalized Henyey-Greenstein scattering phase function (g in (-1, 1)). */
export function henyeyGreenstein(cosTheta, g = DEFAULT_SHAFT_G) {
  const c = clampNum(cosTheta, -1, 1);
  const gg = clampNum(g, -0.98, 0.98);
  const g2 = gg * gg;
  const denom = Math.max(1e-5, 1 + g2 - 2 * gg * c);
  return (1 - g2) / (4 * PI * denom * Math.sqrt(denom));
}

/** Projects a world-space unit direction toward the sun into [0, 1] screen UV + forward visibility. */
export function projectSunToScreen(sunDir, camera, out = { u: 0.5, v: 0.5, visibility: 0, cosForward: 0 }) {
  const v = new Vector4(sunDir.x ?? sunDir[0], sunDir.y ?? sunDir[1], sunDir.z ?? sunDir[2], 0);
  v.applyMatrix4(camera.matrixWorldInverse);
  const forwardDot = -v.z;
  const viewLen = Math.hypot(v.x, v.y, v.z) || 1;
  const cosForward = forwardDot / viewLen;
  v.applyMatrix4(camera.projectionMatrix);
  if (forwardDot <= 1e-4 || v.w <= 1e-5) {
    out.u = 0.5;
    out.v = 0.5;
    out.visibility = 0;
    out.cosForward = cosForward;
    return out;
  }
  const ndcX = v.x / v.w;
  const ndcY = v.y / v.w;
  const u = ndcX * 0.5 + 0.5;
  const sv = 0.5 - ndcY * 0.5; // WebGPU / screenUV top-down Y
  const edge = Math.max(Math.abs(ndcX), Math.abs(ndcY));
  const edgeFade = 1 - clampNum((edge - 0.85) / 1.15, 0, 1);
  const smoothEdge = edgeFade * edgeFade * (3 - 2 * edgeFade);
  const forwardFade = clampNum((cosForward - 0.05) / 0.35, 0, 1);
  out.u = u;
  out.v = sv;
  out.visibility = smoothEdge * forwardFade;
  out.cosForward = cosForward;
  return out;
}

/** CPU reference clamp enforcing the AgX-safe maximum additive volumetric contribution. */
export function clampShaftContribution(rgb, maxContribution = DEFAULT_MAX_CONTRIBUTION) {
  const cap = Math.max(0, Number(maxContribution) || 0);
  const r = Math.max(0, Number(rgb?.[0]) || 0);
  const g = Math.max(0, Number(rgb?.[1]) || 0);
  const b = Math.max(0, Number(rgb?.[2]) || 0);
  const peak = Math.max(r, g, b);
  if (peak <= cap || peak <= 1e-8) return [r, g, b];
  const s = cap / peak;
  return [r * s, g * s, b * s];
}

/**
 * Creates a bounded pure-TSL screen-space volumetric light-shaft node.
 * Returns `{ node, pass, uniforms, setSun, apply(colorNode), tier, dispose() }`.
 */
export function createVolumetricShaftsNode({
  depthNode,
  camera,
  sunDir = new Vector3(-0.98, 0.06, 0.15),
  sunColor = [1.35, 0.92, 0.56],
  quality = 'high',
  reversedZ = true,
  steps = null,
  resolutionScale = null,
  density = 0.82,
  decay = 0.93,
  weight = 0.11,
  intensity = 0.65,
  scatteringG = DEFAULT_SHAFT_G,
  maxContribution = DEFAULT_MAX_CONTRIBUTION,
} = {}) {
  const tier = shaftsTierFor(quality);
  const stepCount = Math.max(4, Math.min(32, Math.round(steps ?? (tier.steps || 16))));
  const scale = Math.max(0.25, Math.min(1, resolutionScale ?? (tier.resolutionScale || 0.5)));

  const sunWorld = new Vector3(
    sunDir?.x ?? sunDir?.[0] ?? 0,
    sunDir?.y ?? sunDir?.[1] ?? 1,
    sunDir?.z ?? sunDir?.[2] ?? 0,
  ).normalize();
  const colorObj = new Color();
  if (Array.isArray(sunColor)) colorObj.setRGB(sunColor[0], sunColor[1], sunColor[2]);
  else colorObj.set(sunColor);

  const tmpProj = { u: 0.5, v: 0.5, visibility: 0, cosForward: 0 };
  const tmpViewSun = new Vector3();
  const uSunScreen = uniform(new Vector4(0.5, 0.5, 0, 0)).onRenderUpdate((_frame, self) => {
    projectSunToScreen(sunWorld, camera, tmpProj);
    self.value.set(tmpProj.u, tmpProj.v, tmpProj.visibility, tmpProj.cosForward);
  });
  const uSunView = uniform(new Vector3(0, 0, -1)).onRenderUpdate((_frame, self) => {
    tmpViewSun.copy(sunWorld).transformDirection(camera.matrixWorldInverse).normalize();
    self.value.copy(tmpViewSun);
  });
  const uInvProj = uniform(camera.projectionMatrixInverse);
  const uSunColor = uniform(colorObj);
  const uDensity = uniform(clampNum(density, 0.1, 1.5));
  const uDecay = uniform(clampNum(decay, 0.7, 0.99));
  const uWeight = uniform(clampNum(weight, 0, 1));
  const uIntensity = uniform(Math.max(0, intensity));
  const uG = uniform(clampNum(scatteringG, -0.95, 0.95));
  const uMax = uniform(Math.max(0, maxContribution));

  const skyMaskAt = (coord) => {
    const inside = step(0, coord.x).mul(step(coord.x, 1)).mul(step(0, coord.y)).mul(step(coord.y, 1));
    const d = depthNode.sample(clamp(coord, 0, 1)).level(0).r;
    const isSky = reversedZ ? step(d, float(1e-5)) : step(float(1 - 1e-5), d);
    return inside.mul(isSky);
  };

  const shaftFn = Fn(() => {
    const startUv = uv();
    const sunUv = uSunScreen.xy;
    const vis = uSunScreen.z;
    const delta = startUv.sub(sunUv).mul(uDensity.div(stepCount));
    const jitter = interleavedGradientNoise(screenCoordinate.xy);

    const coord = startUv.sub(delta.mul(jitter)).toVar();
    const illum = float(1).toVar();
    const sum = float(0).toVar();

    Loop({ start: int(0), end: int(stepCount), type: 'int', condition: '<' }, () => {
      coord.subAssign(delta);
      const mask = skyMaskAt(coord);
      sum.addAssign(mask.mul(illum).mul(uWeight));
      illum.mulAssign(uDecay);
    });

    // View ray Henyey-Greenstein forward scattering weight (normalized peak ~1 near g = 0.72).
    const ndc = vec2(startUv.x.mul(2).sub(1), startUv.y.oneMinus().mul(2).sub(1));
    const viewClip = uInvProj.mul(vec4(ndc.x, ndc.y, 0.5, 1));
    const viewDir = normalize(viewClip.xyz.div(max(viewClip.w, float(1e-5))));
    const cosTheta = clamp(dot(viewDir, uSunView), -1, 1);
    const g2 = uG.mul(uG);
    const hgDenom = max(float(1).add(g2).sub(uG.mul(2).mul(cosTheta)), float(1e-4));
    const hg = float(1).sub(g2).div(pow(hgDenom, float(1.5)).mul(4 * PI));
    // Soft radial falloff around the sun disc so distant black sky stays crisp.
    const radial = smoothstep(0.0, 1.35, startUv.sub(sunUv).length()).oneMinus();
    const phaseBoost = min(hg.mul(0.85), float(2.5));

    const energy = sum.mul(phaseBoost).mul(radial).mul(vis).mul(uIntensity);
    const rawRgb = uSunColor.mul(energy);
    const peak = max(rawRgb.r, max(rawRgb.g, rawRgb.b));
    const capScale = min(float(1), uMax.div(max(peak, float(1e-6))));
    const clampedRgb = max(rawRgb.mul(capScale), vec3(0, 0, 0));
    return vec4(clampedRgb, 1);
  });

  const shaftPass = rtt(shaftFn(), null, null, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter });
  shaftPass.setResolutionScale(scale);
  const shaftNode = shaftPass.sample(uv()).rgb;

  return {
    node: shaftNode,
    pass: shaftPass,
    tier: { enabled: true, steps: stepCount, resolutionScale: scale },
    uniforms: {
      sunScreen: uSunScreen,
      sunColor: uSunColor,
      density: uDensity,
      decay: uDecay,
      weight: uWeight,
      intensity: uIntensity,
      scatteringG: uG,
      maxContribution: uMax,
    },
    setSun({ dir = null, color = null, intensity: nextIntensity = null } = {}) {
      if (dir) {
        if (Array.isArray(dir)) sunWorld.set(dir[0], dir[1], dir[2]).normalize();
        else sunWorld.copy(dir).normalize();
      }
      if (color) {
        if (Array.isArray(color)) uSunColor.value.setRGB(color[0], color[1], color[2]);
        else uSunColor.value.copy(color);
      }
      if (Number.isFinite(nextIntensity)) uIntensity.value = Math.max(0, nextIntensity);
    },
    apply(colorNode) {
      return vec4(colorNode.rgb.add(shaftNode), colorNode.a);
    },
    dispose() {
      shaftPass.dispose?.();
    },
  };
}

// A planet’s rings: a flat annulus with radial UVs, its optical depth banded
// like Saturn’s (C, B, the Cassini division, A with the Encke gap, F), ice and
// dust scattering as two Henyey-Greenstein lobes with an opposition surge,
// Beer-Lambert at grazing angles, and the planet’s own shadow worked out
// analytically (a ray against a sphere with the sun’s width as the penumbra).
// Under one or two suns, on a MeshBasicNodeMaterial.
//
// The CPU helpers (miePhase, planetShadowFactor, ringOpticalDepth,
// ringTransmittance) are the same formulae as the node graph.
//
// Preset radii are in planet radii; the planet shadow is in world units.

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { abs, cameraPosition, clamp, dot, exp, float, length, log, max, mix, normalize, normalWorld, positionWorld, pow, select, sin, smoothstep, sqrt, step, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { applyUniforms, hgPhase, presetOf, toColor, toDirection, toVector3 } from './hapkeMoonNode.js';

export const RING_PRESETS = Object.freeze({
  saturn: { innerRadius: 1.24, outerRadius: 2.33, gForward: 0.72, gBack: 0.3, forwardMix: 0.35, backSurge: 0.45, opticalDepth: 1, albedo: 0.62, tintInner: [0.62, 0.55, 0.46], tintOuter: [0.86, 0.82, 0.74], cassiniGap: [0.652, 0.72], enckeGap: [0.889, 0.901] },
  icy: { innerRadius: 1.45, outerRadius: 2.2, gForward: 0.66, gBack: 0.35, forwardMix: 0.3, backSurge: 0.6, opticalDepth: 0.7, albedo: 0.85, tintInner: [0.78, 0.85, 0.95], tintOuter: [0.92, 0.96, 1.0], cassiniGap: [0.6, 0.66], enckeGap: [0.86, 0.875] },
  dust: { innerRadius: 1.3, outerRadius: 2.8, gForward: 0.85, gBack: 0.2, forwardMix: 0.7, backSurge: 0.15, opticalDepth: 0.12, albedo: 0.35, tintInner: [0.55, 0.42, 0.32], tintOuter: [0.45, 0.36, 0.3], cassiniGap: null, enckeGap: null },
  shepherd: { innerRadius: 2.0, outerRadius: 2.6, gForward: 0.7, gBack: 0.3, forwardMix: 0.4, backSurge: 0.35, opticalDepth: 0.55, albedo: 0.5, tintInner: [0.7, 0.68, 0.64], tintOuter: [0.6, 0.58, 0.56], cassiniGap: [0.3, 0.55], enckeGap: [0.74, 0.78] },
});

// bands in u: [from, to, optical depth]; a soft edge on each side
const BANDS = [
  [0.015, 0.265, 0.12],
  [0.265, 0.652, 1.55],
  [0.652, 0.72, 0.55],
  [0.72, 0.945, 0.62],
  [0.981, 0.991, 0.35],
];
const SOFT = 0.004;
const CASSINI_DEPTH = 0.08;
const ENCKE_DEPTH = 0.02;

// ── CPU twins ──

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const band = (u, [from, to]) => smooth(from - SOFT, from + SOFT, u) * (1 - smooth(to - SOFT, to + SOFT, u));
const ripple = (u) => 1 + 0.16 * Math.sin(u * 430) + 0.09 * Math.sin(u * 1130 + 1.7);

/** Optical depth at radial coordinate u (0 inner edge, 1 outer). */
export function ringOpticalDepth(u, preset = RING_PRESETS.saturn) {
  if (u < 0 || u > 1) return 0;
  let tau = 0;
  for (const [from, to, depth] of BANDS) tau += depth * band(u, [from, to]);
  tau *= ripple(u);
  if (preset.cassiniGap) tau += (CASSINI_DEPTH - tau) * band(u, preset.cassiniGap);
  if (preset.enckeGap) tau += (ENCKE_DEPTH - tau) * band(u, preset.enckeGap);
  return Math.max(0, tau * preset.opticalDepth);
}

/**
 * Phase function in the cosine of the scattering angle (1 is straight on,
 * towards a viewer looking at the sun; -1 is straight back).
 */
export function miePhase(cosTheta, preset = RING_PRESETS.saturn) {
  const c = Math.min(1, Math.max(-1, cosTheta));
  const lobes = preset.forwardMix * hgPhase(-c, preset.gForward) + (1 - preset.forwardMix) * hgPhase(-c, -preset.gBack);
  return lobes + preset.backSurge * Math.pow(Math.max(-c, 0), 32);
}

/** How much of the sun reaches `pos` past the planet: 0 in the umbra, 1 in full light. */
export function planetShadowFactor(pos, sunDir, planetCenter, planetRadius, sunAngularRadius = 0.0093, shadowSoftness = 1) {
  const sun = toDirection(sunDir);
  const oc = toVector3(planetCenter).sub(toVector3(pos));
  const t = oc.dot(sun);
  if (oc.length() < planetRadius) return 0;
  if (t <= 0) return 1;
  const d = Math.sqrt(Math.max(oc.lengthSq() - t * t, 0));
  const half = Math.max(t * Math.tan(sunAngularRadius) * shadowSoftness, planetRadius * 1e-4);
  return smooth(planetRadius - half, planetRadius + half, d);
}

/** The fraction of light a slab of depth tau intercepts along a view at |cos| from its normal (Beer-Lambert). */
export function ringTransmittance(tau, absCosView) {
  return 1 - Math.exp(-tau / Math.max(absCosView, 0.05));
}

// ── Geometry ──

export function ringGeometryUV(innerRadius, outerRadius, thetaSegments = 128, radialSegments = 16) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  for (let j = 0; j <= thetaSegments; j++) {
    const v = j / thetaSegments;
    const cos = Math.cos(v * Math.PI * 2);
    const sinv = Math.sin(v * Math.PI * 2);
    for (let i = 0; i <= radialSegments; i++) {
      const u = i / radialSegments;
      const r = innerRadius + (outerRadius - innerRadius) * u;
      positions.push(r * cos, 0, r * sinv);
      normals.push(0, 1, 0);
      uvs.push(u, v);
    }
  }
  const row = radialSegments + 1;
  for (let j = 0; j < thetaSegments; j++) {
    for (let i = 0; i < radialSegments; i++) {
      const a = j * row + i;
      indices.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

// ── Nodes ──

const bandNode = (u, [from, to]) => smoothstep(from - SOFT, from + SOFT, u).mul(smoothstep(to - SOFT, to + SOFT, u).oneMinus());

function opticalDepthNode(u, p) {
  let tau = float(0);
  for (const [from, to, depth] of BANDS) tau = tau.add(bandNode(u, [from, to]).mul(depth));
  tau = tau.mul(sin(u.mul(430)).mul(0.16).add(sin(u.mul(1130).add(1.7)).mul(0.09)).add(1));
  if (p.cassiniGap) tau = mix(tau, float(CASSINI_DEPTH), bandNode(u, p.cassiniGap));
  if (p.enckeGap) tau = mix(tau, float(ENCKE_DEPTH), bandNode(u, p.enckeGap));
  return max(tau, 0).mul(p.opticalDepth).mul(step(0, u)).mul(step(u, 1));
}

const hgNode = (cosTheta, g) => float(1 - g * g).div(pow(cosTheta.mul(-2 * g).add(1 + g * g), 1.5));

const phaseNode = (cosTheta, p) => hgNode(cosTheta, p.gForward).mul(p.forwardMix)
  .add(hgNode(cosTheta, -p.gBack).mul(1 - p.forwardMix))
  .add(pow(max(cosTheta.negate(), 0), 32).mul(p.backSurge));

function shadowNode(pos, sunDir, u) {
  const oc = u.planetCenter.sub(pos);
  const t = dot(oc, sunDir);
  const d = sqrt(max(dot(oc, oc).sub(t.mul(t)), 0));
  const half = max(t.mul(u.sunTan).mul(u.shadowSoftness), u.planetRadius.mul(1e-4));
  const penumbra = smoothstep(u.planetRadius.sub(half), u.planetRadius.add(half), d);
  return select(length(oc).lessThan(u.planetRadius), float(0), select(t.greaterThan(0), penumbra, float(1)));
}

export function createMieRingMaterial({
  preset = 'saturn',
  planetCenter = [0, 0, 0],
  planetRadius = 1,
  sunDir = [1, 0.35, 0.2],
  sunColor = [1, 0.96, 0.9],
  sunIntensity = 2,
  sunAngularRadius = 0.0093,
  shadowSoftness = 1,
  secondarySunDir = [-1, 0.15, -0.3],
  secondarySunColor = [1, 0.6, 0.35],
  secondarySunIntensity = 0,
  radialMap = null,
  alphaScale = 1,
} = {}) {
  const p = presetOf(RING_PRESETS, preset, 'saturn');
  const uniforms = {
    planetCenter: uniform(toVector3(planetCenter)),
    planetRadius: uniform(planetRadius),
    sunDir: uniform(toDirection(sunDir)),
    sunColor: uniform(toColor(sunColor)),
    sunIntensity: uniform(sunIntensity),
    sunTan: uniform(Math.tan(sunAngularRadius)),
    shadowSoftness: uniform(shadowSoftness),
    secondarySunDir: uniform(toDirection(secondarySunDir)),
    secondarySunColor: uniform(toColor(secondarySunColor)),
    secondarySunIntensity: uniform(secondarySunIntensity),
    alphaScale: uniform(alphaScale),
  };

  const u = uv().x;
  let tau;
  let tint;
  if (radialMap) {
    const sample = texture(radialMap, vec2(u, 0.5));
    tau = log(clamp(sample.a, 0, 0.99).oneMinus()).negate().mul(p.opticalDepth);
    tint = sample.rgb;
  } else {
    tau = opticalDepthNode(u, p);
    tint = mix(vec3(...p.tintInner), vec3(...p.tintOuter), u);
  }

  const N = normalize(normalWorld);
  const V = normalize(cameraPosition.sub(positionWorld));
  const viewSide = dot(N, V);
  const sunLight = (dir, color, intensity) => {
    const sunSide = dot(N, dir);
    // seen from the unlit face, only what gets through the slab reaches the eye
    const through = exp(tau.negate().div(max(abs(sunSide), 0.05)));
    const face = select(viewSide.mul(sunSide).greaterThanEqual(0), float(1), through.mul(0.8).add(0.04));
    const phase = phaseNode(dot(dir.negate(), V), p);
    return color.mul(intensity).mul(phase).mul(face).mul(shadowNode(positionWorld, dir, uniforms));
  };
  const light = sunLight(uniforms.sunDir, uniforms.sunColor, uniforms.sunIntensity)
    .add(sunLight(uniforms.secondarySunDir, uniforms.secondarySunColor, uniforms.secondarySunIntensity));
  const alpha = exp(tau.negate().div(max(abs(viewSide), 0.05))).oneMinus().mul(uniforms.alphaScale).clamp(0, 1);

  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  material.colorNode = vec4(tint.mul(light).mul(p.albedo * 0.25), 1);
  material.opacityNode = alpha;

  const update = (next = {}) => {
    const { sunAngularRadius: angle, ...rest } = next;
    if (angle !== undefined) uniforms.sunTan.value = Math.tan(angle);
    applyUniforms(uniforms, rest);
  };
  return { material, uniforms, update };
}

export function createPlanetaryRing({
  preset = 'saturn',
  planetRadius = 1,
  innerRadius,
  outerRadius,
  thetaSegments = 192,
  radialSegments = 16,
  ...materialOpts
} = {}) {
  const p = presetOf(RING_PRESETS, preset, 'saturn');
  const geometry = ringGeometryUV(innerRadius ?? p.innerRadius * planetRadius, outerRadius ?? p.outerRadius * planetRadius, thetaSegments, radialSegments);
  const { material, uniforms, update } = createMieRingMaterial({ ...materialOpts, preset: p, planetRadius });
  const mesh = new THREE.Mesh(geometry, material);
  const dispose = () => {
    geometry.dispose();
    material.dispose();
  };
  return { mesh, geometry, material, uniforms, update, dispose };
}

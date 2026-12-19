// Airless bodies under Hapke’s photometry (1981, 1993): Lommel-Seeliger single
// scattering with a two-term Henyey-Greenstein particle, a shadow-hiding
// opposition surge and Hapke’s isotropic multiple-scattering approximation,
// under one or two suns. All lighting is analytical and written straight to
// colorNode on a MeshBasicNodeMaterial, so no scene light adds to it.
//
// The CPU helpers (hgPhase, hapkePhase, chandrasekharH, hapkeReflectance,
// craterProfile) are the same formulae as the node graph.
//
// `baseColor` and `mareColor` are linear tints over the radiance factor (the
// albedo itself is `w`). An `albedoMap` takes their place.

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { abs, cameraPosition, cross, dFdx, dFdy, dot, exp, float, floor, fract, length, max, min, mix, normalWorld, normalize, positionLocal, positionWorld, pow, sign, sin, smoothstep, sqrt, texture, uniform, uv, vec3 } from 'three/tsl';

export const MOON_PRESETS = Object.freeze({
  lunar: { w: 0.33, b0: 1.0, h: 0.06, g1: -0.32, g2: 0.3, c: 0.75, craterScale: 6, craterDepth: 0.012, roughness: 0.6, baseColor: [0.92, 0.89, 0.84], mareColor: [0.5, 0.5, 0.52], mareThreshold: 0.52 },
  mare: { w: 0.18, b0: 1.1, h: 0.07, g1: -0.34, g2: 0.28, c: 0.78, craterScale: 5, craterDepth: 0.007, roughness: 0.45, baseColor: [0.6, 0.6, 0.62], mareColor: [0.4, 0.4, 0.44], mareThreshold: 0.46 },
  icy: { w: 0.88, b0: 0.6, h: 0.04, g1: -0.28, g2: 0.42, c: 0.45, craterScale: 7, craterDepth: 0.006, roughness: 0.35, baseColor: [0.93, 0.96, 1.0], mareColor: [0.7, 0.74, 0.8], mareThreshold: 0.6 },
  regolith: { w: 0.28, b0: 1.4, h: 0.05, g1: -0.38, g2: 0.25, c: 0.8, craterScale: 9, craterDepth: 0.016, roughness: 0.85, baseColor: [0.82, 0.74, 0.64], mareColor: [0.55, 0.48, 0.41], mareThreshold: 0.55 },
  volcanic: { w: 0.55, b0: 0.8, h: 0.08, g1: -0.25, g2: 0.3, c: 0.6, craterScale: 4, craterDepth: 0.009, roughness: 0.5, baseColor: [1.0, 0.82, 0.4], mareColor: [0.45, 0.18, 0.08], mareThreshold: 0.5 },
});

export const presetOf = (presets, preset, fallback) => (typeof preset === 'string' ? presets[preset] : preset) ?? presets[fallback];

export const toVector3 = (v) => (Array.isArray(v) ? new THREE.Vector3(...v) : new THREE.Vector3().copy(v));
export const toDirection = (v) => toVector3(v).normalize();
export const toColor = (v) => (Array.isArray(v) ? new THREE.Color(...v) : new THREE.Color(v));

// ── CPU twins ──

/** Henyey-Greenstein, in the cosine of the phase angle; negative g is backscatter. Averages 1 over the sphere. */
export function hgPhase(cosG, g) {
  return (1 - g * g) / Math.pow(1 + g * g + 2 * g * cosG, 1.5);
}

/** The two-term particle phase function of a preset. */
export function hapkePhase(cosG, preset = MOON_PRESETS.lunar) {
  return preset.c * hgPhase(cosG, preset.g1) + (1 - preset.c) * hgPhase(cosG, preset.g2);
}

export function chandrasekharH(mu, w) {
  return (1 + 2 * mu) / (1 + 2 * mu * Math.sqrt(1 - w));
}

/** Radiance factor (I/F) for cosines of incidence mu0, emission mu and phase cosG. */
export function hapkeReflectance(mu0, mu, cosG, preset = MOON_PRESETS.lunar) {
  if (mu0 <= 0 || mu <= 0) return 0;
  const c = Math.min(1, Math.max(-0.9999, cosG));
  const surge = preset.b0 / (1 + Math.sqrt((1 - c) / (1 + c)) / preset.h);
  const single = (1 + surge) * hapkePhase(c, preset);
  const multiple = chandrasekharH(mu0, preset.w) * chandrasekharH(mu, preset.w) - 1;
  return (preset.w / 4) * (mu0 / (mu0 + mu)) * (single + multiple);
}

/** Crater height in crater radii at distance t (in radii) from its middle: a bowl and a raised rim. */
export function craterProfile(t) {
  const bowl = Math.min(t * t - 1, 0) * 0.45;
  return bowl + 0.14 * Math.exp(-(((t - 1) * 4) ** 2));
}

// ── Nodes ──

const hgNode = (cosG, g) => float(1 - g * g).div(pow(cosG.mul(2 * g).add(1 + g * g), 1.5));
const hNode = (mu, w) => mu.mul(2).add(1).div(mu.mul(2 * Math.sqrt(1 - w)).add(1));

function sunNode(N, V, L, preset) {
  const mu0 = dot(N, L);
  const lit = max(mu0, 0);
  const mu = max(dot(N, V), 1e-4);
  const c = max(min(dot(L, V), 1), -0.9999);
  const surge = float(preset.b0).div(sqrt(float(1).sub(c).div(c.add(1))).div(preset.h).add(1));
  const phase = hgNode(c, preset.g1).mul(preset.c).add(hgNode(c, preset.g2).mul(1 - preset.c));
  const bracket = surge.add(1).mul(phase).add(hNode(lit, preset.w).mul(hNode(mu, preset.w)).sub(1));
  return lit.div(lit.add(mu)).mul(preset.w / 4).mul(bracket);
}

/** The lit colour of a surface point under one or two suns. Directions are unit vectors towards the light and the eye. */
export function hapkeBrdfNode({ normal, viewDir, sunDir, sunColor, secondarySunDir, secondarySunColor, secondarySunIntensity = 1, albedo = vec3(1), preset = 'lunar' }) {
  const p = presetOf(MOON_PRESETS, preset, 'lunar');
  let light = sunColor.mul(sunNode(normal, viewDir, sunDir, p));
  if (secondarySunDir && secondarySunColor) {
    light = light.add(secondarySunColor.mul(sunNode(normal, viewDir, secondarySunDir, p)).mul(secondarySunIntensity));
  }
  return albedo.mul(light);
}

const hashNode = (p) => fract(sin(dot(p, vec3(127.1, 311.7, 74.7))).mul(43758.5453));

/** Trilinear value noise in [0, 1]. */
export function valueNoiseNode(p) {
  const i = floor(p);
  const f = fract(p);
  const s = f.mul(f).mul(f.mul(-2).add(3));
  const at = (x, y, z) => hashNode(i.add(vec3(x, y, z)));
  const near = mix(mix(at(0, 0, 0), at(1, 0, 0), s.x), mix(at(0, 1, 0), at(1, 1, 0), s.x), s.y);
  const far = mix(mix(at(0, 0, 1), at(1, 0, 1), s.x), mix(at(0, 1, 1), at(1, 1, 1), s.x), s.y);
  return mix(near, far, s.z);
}

const fbmNode = (p) => valueNoiseNode(p).mul(0.55)
  .add(valueNoiseNode(p.mul(2.13)).mul(0.3))
  .add(valueNoiseNode(p.mul(4.37)).mul(0.15));

// one crater a cell, over the eight cells that can reach p
function craterNode(p) {
  const base = floor(p.sub(0.5));
  let h = float(0);
  for (let k = 0; k < 8; k++) {
    const cell = base.add(vec3(k & 1, (k >> 1) & 1, (k >> 2) & 1));
    const jitter = vec3(hashNode(cell), hashNode(cell.add(17.3)), hashNode(cell.add(41.9))).mul(0.5).add(0.25);
    const radius = hashNode(cell.add(73.1)).mul(0.3).add(0.15);
    const t = min(length(p.sub(cell.add(jitter))).div(radius), 3);
    const bowl = min(t.mul(t).sub(1), 0).mul(0.45);
    const rim = exp(pow(abs(t.sub(1)).mul(4), 2).negate()).mul(0.14);
    h = h.add(bowl.add(rim).mul(radius));
  }
  return h;
}

// the normal of a height field h (world units) over the surface, from screen derivatives
function bumpedNormal(N, h) {
  const dpdx = dFdx(positionWorld);
  const dpdy = dFdy(positionWorld);
  const r1 = cross(dpdy, N);
  const r2 = cross(N, dpdx);
  const det = dot(dpdx, r1);
  const grad = r1.mul(dFdx(h)).add(r2.mul(dFdy(h))).mul(sign(det));
  return normalize(N.mul(abs(det)).sub(grad));
}

// a tangent-space normal map without tangent attributes (a cotangent frame from derivatives)
function mappedNormal(N, map) {
  const n = texture(map, uv()).xyz.mul(2).sub(1);
  const dp1 = dFdx(positionWorld);
  const dp2 = dFdy(positionWorld);
  const duv1 = dFdx(uv());
  const duv2 = dFdy(uv());
  const dp2perp = cross(dp2, N);
  const dp1perp = cross(N, dp1);
  const T = dp2perp.mul(duv1.x).add(dp1perp.mul(duv2.x));
  const B = dp2perp.mul(duv1.y).add(dp1perp.mul(duv2.y));
  const scale = float(1).div(sqrt(max(max(dot(T, T), dot(B, B)), 1e-20)));
  return normalize(T.mul(scale).mul(n.x).add(B.mul(scale).mul(n.y)).add(N.mul(n.z)));
}

export function createHapkeMoonMaterial({
  preset = 'lunar',
  radius = 1,
  sunDir = [1, 0.2, 0.3],
  sunColor = [1, 0.96, 0.9],
  sunIntensity = 3,
  secondarySunDir = [-1, 0.1, -0.2],
  secondarySunColor = [1, 0.6, 0.35],
  secondarySunIntensity = 0,
  ambientColor = [0.04, 0.05, 0.07],
  ambientIntensity = 0.15,
  albedoMap = null,
  normalMap = null,
  heightMap = null,
  craterStrength = 1,
  mareContrast = 1,
} = {}) {
  const p = presetOf(MOON_PRESETS, preset, 'lunar');
  const uniforms = {
    sunDir: uniform(toDirection(sunDir)),
    sunColor: uniform(toColor(sunColor)),
    sunIntensity: uniform(sunIntensity),
    secondarySunDir: uniform(toDirection(secondarySunDir)),
    secondarySunColor: uniform(toColor(secondarySunColor)),
    secondarySunIntensity: uniform(secondarySunIntensity),
    ambientColor: uniform(toColor(ambientColor)),
    ambientIntensity: uniform(ambientIntensity),
    craterStrength: uniform(craterStrength),
    mareContrast: uniform(mareContrast),
  };

  const q = normalize(positionLocal).mul(p.craterScale);
  // craters at two scales; with a normal map only the fine ones are added
  const fine = craterNode(q.mul(3.7)).div(3.7);
  let relief = fine.mul(p.roughness);
  if (!normalMap) relief = relief.add(craterNode(q)).add(fbmNode(q.mul(2)).sub(0.5).mul(p.roughness * 0.6));
  let height = relief.mul(p.craterDepth * radius * 4);
  if (heightMap) height = height.add(texture(heightMap, uv()).r.sub(0.5).mul(p.craterDepth * radius * 4));

  const geomN = normalize(normalWorld);
  const surfaceN = normalMap ? mappedNormal(geomN, normalMap) : geomN;
  const N = bumpedNormal(surfaceN, height.mul(uniforms.craterStrength));

  let albedo;
  if (albedoMap) {
    albedo = texture(albedoMap, uv()).rgb;
  } else {
    const t = p.mareThreshold;
    const mare = smoothstep(t - 0.08, t + 0.08, fbmNode(q.mul(0.35).add(vec3(5.2, 1.3, 9.7))));
    const grain = valueNoiseNode(q.mul(11)).mul(0.16).add(0.92);
    albedo = mix(vec3(...p.baseColor), vec3(...p.mareColor), mare.mul(uniforms.mareContrast).clamp(0, 1)).mul(grain);
  }

  const lit = hapkeBrdfNode({
    normal: N,
    viewDir: normalize(cameraPosition.sub(positionWorld)),
    sunDir: uniforms.sunDir,
    sunColor: uniforms.sunColor.mul(uniforms.sunIntensity).mul(smoothstep(-0.06, 0.06, dot(geomN, uniforms.sunDir))),
    secondarySunDir: uniforms.secondarySunDir,
    secondarySunColor: uniforms.secondarySunColor.mul(smoothstep(-0.06, 0.06, dot(geomN, uniforms.secondarySunDir))),
    secondarySunIntensity: uniforms.secondarySunIntensity,
    albedo,
    preset: p,
  });
  const material = new MeshBasicNodeMaterial();
  material.colorNode = lit.add(albedo.mul(uniforms.ambientColor).mul(uniforms.ambientIntensity));

  const update = (next = {}) => applyUniforms(uniforms, next);
  return { material, uniforms, update };
}

/** Writes new sun values into a uniform set; keys left out stay as they are. */
export function applyUniforms(uniforms, next) {
  for (const [key, value] of Object.entries(next)) {
    const u = uniforms[key];
    if (!u || value === undefined || value === null) continue;
    if (typeof u.value === 'number') u.value = value;
    else if (u.value.isColor) u.value.copy(toColor(value));
    else if (/Dir$/.test(key)) u.value.copy(toDirection(value));
    else u.value.copy(toVector3(value));
  }
}

export function createHapkeMoon({ radius = 1, segments = 128, ...materialOpts } = {}) {
  const geometry = new THREE.SphereGeometry(radius, segments, Math.max(8, Math.floor(segments / 2)));
  const { material, uniforms, update } = createHapkeMoonMaterial({ ...materialOpts, radius });
  const mesh = new THREE.Mesh(geometry, material);
  const dispose = () => {
    geometry.dispose();
    material.dispose();
  };
  return { mesh, material, uniforms, update, dispose };
}

// Animated shadow-casting multi-layer cyclone & trade-wind cloud deck (pure TSL).
// evaluateCloudDensity() is shared between the standalone 1.007R cloud shell
// and the planet surface shader's projected cloud-shadow tap so shadows align
// with billowing cumulus and spiraling cyclone arms.

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import {
  Fn, abs, clamp, dot, float, max, min, mix, normalWorld, normalize,
  positionLocal, pow, sin, smoothstep, uniform, vec3, vec4,
} from 'three/tsl';
import { applyUniforms, toColor, toDirection } from '../space/hapkeMoonNode.js';
import { resolvePlanetConfig } from './planetArchetypes.js';
import { createCubeSphereGeometry, createPlanetNoise, planetVortex, spinYNode } from './planetNoiseNode.js';

export const CLOUD_SHELL_RATIO = 1.007;

// Seeded supercell centers on the sphere for swirling cyclone systems
const CYCLONES = [
  { dir: [0.58, 0.42, 0.69], r: 0.055, twist: 3.4 },
  { dir: [-0.68, -0.34, 0.64], r: 0.048, twist: -3.1 },
  { dir: [-0.18, 0.54, -0.82], r: 0.044, twist: 3.0 },
  { dir: [0.48, -0.58, -0.65], r: 0.042, twist: -2.9 },
];

/**
 * Shared 3D pole-free cloud density field on unit sphere direction P.
 * uCloud = vec4(cover, sharpness, drift, scale)
 * Returns { cover, thick, detail, eyewall } all in [0..1].
 */
export function evaluateCloudDensity(P, uTime, uCloud, n, { octaves = 5, storm = 0.25 } = {}) {
  const lat = P.y;
  // Differential latitude rotation: brisk equatorial trade winds, slower mid-latitudes
  const diffRate = float(0.65).add(float(0.55).mul(float(1.0).sub(lat.mul(lat))));
  const driftAngle = uTime.mul(uCloud.z).mul(diffRate);
  const q = spinYNode(P, driftAngle).toVar();

  // Gentle planetary-scale Rossby/cyclone eddies (strong on Kamino/ocean_storm)
  const eyewall = float(0.0).toVar();
  const stormNode = storm?.isNode ? storm : float(storm);
  const swirlGain = float(0.32).add(stormNode.mul(0.88));
  for (let i = 0; i < CYCLONES.length; i++) {
    const c = CYCLONES[i];
    const axis = spinYNode(normalize(vec3(...c.dir)), uTime.mul(uCloud.z).mul(0.42 + i * 0.08));
    q.assign(planetVortex(q, axis, float(c.r).mul(float(0.75).add(stormNode.mul(0.55))), float(c.twist).mul(swirlGain)));
    const dist = float(1.0).sub(clamp(dot(P, axis), -1.0, 1.0));
    // bright eyewall collar right outside the dark calm eye
    eyewall.assign(max(eyewall, smoothstep(0.004, 0.014, dist).mul(smoothstep(0.022, 0.055, dist).oneMinus())));
  }

  // Tangent curl advection produces silky filamentary comma fronts & wisps
  const curl = n.curl(q, float(1.85).mul(float(0.8).add(stormNode.mul(0.35)))).toVar();
  const adv = normalize(q.add(curl.mul(0.24))).toVar();

  // Latitude-banded trade-wind stretch (ITCZ & mid-latitude storm tracks)
  const s = adv.mul(uCloud.w).toVar();
  const stretched = vec3(s.x, s.y.mul(1.65), s.z).toVar();
  const warp = vec3(
    n.noise(stretched.mul(0.65).add(vec3(3.1, 1.7, 5.4))),
    n.noise(stretched.mul(0.65).add(vec3(7.9, 6.2, 1.9))),
    n.noise(stretched.mul(0.65).add(vec3(2.4, 9.5, 8.1))),
  ).toVar();

  const octNode = octaves?.isNode ? octaves : float(octaves);
  const macro = n.fbm(stretched.mul(0.42).add(vec3(5.0, 2.0, 7.0)), min(octNode, 3.0));
  const cumulus = n.fbm(stretched.mul(1.38).add(warp.mul(1.15)).add(vec3(0.0, uTime.mul(uCloud.z).mul(0.25), 0.0)), octNode).toVar();
  const wisp = n.fbm(stretched.mul(3.4).add(warp.mul(2.1)).add(vec3(11.3, 4.1, 2.7)), min(octNode, 4.0)).toVar();

  // Subtle ITCZ equatorial & mid-latitude storm belt weighting
  const belt = float(0.14).mul(float(0.6).sub(abs(abs(lat).sub(0.38)))).mul(stormNode.oneMinus().mul(0.7).add(0.3));
  const field = cumulus.mul(0.68).add(macro.mul(0.28)).add(wisp.mul(0.24)).add(belt).add(eyewall.mul(stormNode).mul(0.28)).toVar();

  const thresh = mix(0.48, -0.34, clamp(uCloud.x, 0.0, 1.0)).toVar();
  const soft = float(0.34).div(max(uCloud.y, 0.35)).toVar();
  const cover = smoothstep(thresh.sub(0.04), thresh.add(soft), field).mul(smoothstep(0.0, 0.04, uCloud.x)).mul(0.96);
  const thick = smoothstep(thresh.add(0.02), thresh.add(soft.mul(2.6)), field);
  const detail = clamp(wisp.mul(0.5).add(0.5), 0.0, 1.0);
  return { cover, thick, detail, eyewall };
}

/** Standalone pure-TSL cloud shell material (1.007R) with self-shadowing & sunset scatter. */
export function createPlanetCloudMaterial(input = 'terrestrial', overrides = {}) {
  const cfg = input?.archetype && input?.clouds ? input : resolvePlanetConfig(input);
  const cl = { ...cfg.clouds, ...overrides };
  const uniforms = {
    uTime: uniform(overrides.time ?? 0),
    uSeed: uniform(new THREE.Vector3(...cfg.seedVec)),
    uCloud: uniform(new THREE.Vector4(cl.cover ?? 0.4, cl.sharpness ?? 1.8, cl.drift ?? 0.0045, cl.scale ?? 2.8)),
    uCloudColor: uniform(toColor(cl.color ?? '#f6f8fc')),
    uSunset: uniform(toColor(overrides.sunset ?? cfg.atmo?.sunset ?? '#ff8a4c')),
    uStorm: uniform(cl.storm ?? cfg.params?.stormIntensity ?? 0.25),
    uLightning: uniform(cl.lightning ?? 0.0),
    uSunDir: uniform(toDirection(overrides.sunDir ?? [1, 0.28, 0.38])),
    uSunColor: uniform(toColor(overrides.sunColor ?? [1, 0.96, 0.9])),
    uSunIntensity: uniform(overrides.sunIntensity ?? 1.35),
    uSecondarySunDir: uniform(toDirection(overrides.secondarySunDir ?? [-1, 0.1, -0.2])),
    uSecondarySunColor: uniform(toColor(overrides.secondarySunColor ?? [1, 0.62, 0.36])),
    uSecondarySunIntensity: uniform(overrides.secondarySunIntensity ?? 0),
    uRotInv: uniform(new THREE.Matrix3()),
    uOpacity: uniform(overrides.opacity ?? 1.0),
  };

  const n = createPlanetNoise(uniforms.uSeed, { octaves: 6 });
  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });

  const evalColor = Fn(() => {
    const P = normalize(positionLocal).toVar();
    const Ng = normalize(normalWorld).toVar();
    const c = evaluateCloudDensity(P, uniforms.uTime, uniforms.uCloud, n, { octaves: 5, storm: uniforms.uStorm });

    // Self-shadowing height tap shifted toward primary sun
    const sunObj = normalize(uniforms.uRotInv.mul(uniforms.uSunDir));
    const ahead = evaluateCloudDensity(normalize(P.add(sunObj.mul(0.011))), uniforms.uTime, uniforms.uCloud, n, { octaves: 3, storm: uniforms.uStorm });
    const selfShade = clamp(ahead.thick.sub(c.thick).mul(1.65).add(0.18), 0.0, 0.85).toVar();
    const powder = float(0.72).add(float(0.28).mul(c.thick)).mul(float(0.9).add(float(0.2).mul(c.detail)));

    const lit = vec3(0.0).toVar();
    const addSun = (L, C, I) => {
      const mu = dot(Ng, L).toVar();
      // Warm amber sunset scattering right across the terminator, crisp pitch-black night cut-off
      const twilight = smoothstep(-0.06, 0.22, mu);
      const termTint = mix(uniforms.uSunset.mul(1.15), vec3(1.0), twilight);
      const wrap = smoothstep(-0.07, 0.14, mu).mul(float(0.28).add(float(0.72).mul(max(mu, 0.0).pow(0.78))));
      const shade = float(1.0).sub(selfShade.mul(smoothstep(0.0, 0.5, mu).oneMinus().mul(0.65).add(0.35)));
      lit.addAssign(C.mul(I).mul(termTint).mul(wrap).mul(shade).mul(powder));
    };
    addSun(uniforms.uSunDir, uniforms.uSunColor, uniforms.uSunIntensity);
    addSun(uniforms.uSecondarySunDir, uniforms.uSecondarySunColor, uniforms.uSecondarySunIntensity);

    // Rare animated night-side lightning flashes inside storm eyewalls (Kamino)
    const night = smoothstep(-0.02, -0.18, max(dot(Ng, uniforms.uSunDir), dot(Ng, uniforms.uSecondarySunDir)));
    const flashNoise = n.noise(P.mul(22.0).add(vec3(uniforms.uTime.mul(4.5), uniforms.uTime.mul(-3.1), 7.2)));
    const pulse = pow(max(sin(uniforms.uTime.mul(11.3).add(flashNoise.mul(19.0))), 0.0), 18.0);
    const bolt = smoothstep(0.45, 0.85, flashNoise).mul(pulse).mul(c.eyewall.add(c.thick.mul(0.35))).mul(night).mul(uniforms.uLightning);
    lit.addAssign(vec3(0.62, 0.84, 1.0).mul(bolt).mul(3.4));

    const alpha = clamp(c.cover.mul(uniforms.uOpacity), 0.0, 1.0);
    return vec4(uniforms.uCloudColor.mul(lit), alpha);
  });

  const out = evalColor();
  material.colorNode = out.rgb;
  material.opacityNode = out.a;
  material.uniforms = uniforms;

  const update = (next = {}) => {
    const mapped = { ...next };
    if (next.time !== undefined) mapped.uTime = next.time;
    if (next.sunDir !== undefined) mapped.uSunDir = next.sunDir;
    if (next.sunColor !== undefined) mapped.uSunColor = next.sunColor;
    if (next.sunIntensity !== undefined) mapped.uSunIntensity = next.sunIntensity;
    if (next.secondarySunDir !== undefined) mapped.uSecondarySunDir = next.secondarySunDir;
    if (next.secondarySunColor !== undefined) mapped.uSecondarySunColor = next.secondarySunColor;
    if (next.secondarySunIntensity !== undefined) mapped.uSecondarySunIntensity = next.secondarySunIntensity;
    if (next.opacity !== undefined) mapped.uOpacity = next.opacity;
    if (next.cloudCover !== undefined) uniforms.uCloud.value.x = next.cloudCover;
    if (next.matrixWorldInverse) uniforms.uRotInv.value.setFromMatrix4(next.matrixWorldInverse);
    applyUniforms(uniforms, mapped);
  };

  return { material, uniforms, update };
}

/** Build the 1.007R cube-sphere cloud deck mesh. */
export function createPlanetCloudShell(input = 'terrestrial', { radius = 1, segments = 48, ...opts } = {}) {
  const geometry = createCubeSphereGeometry(radius * CLOUD_SHELL_RATIO, segments);
  const { material, uniforms, update } = createPlanetCloudMaterial(input, opts);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'planet-clouds';
  mesh.renderOrder = 1;
  const dispose = () => {
    geometry.dispose();
    material.dispose();
  };
  return { mesh, geometry, material, uniforms, update, dispose };
}

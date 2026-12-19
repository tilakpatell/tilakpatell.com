// Universal Pole-Free 3D Multi-Archetype Planet Surface Shader (pure TSL).
// Combines evaluateArchetypeField (all 8 archetypes), GGX microfacet specular
// (IOR 1.333 oceans + metallic ecumenopolis + ice), #3492 Hapke Lommel-Seeliger
// retroreflection for barren/moon bodies, Minnaert limb softening for gas giants,
// projected offset cloud shadows, analytic Cassini ring-on-planet striations,
// and #3495 Rayleigh/Mie/ozone multi-scattering inscatter (zero grey night halo!).
//
// Uniform contract (shared with src/astra/light/):
//   uSunDir, uSunColor, uSunIntensity, uSecondarySunDir, uSecondarySunColor,
//   uSecondarySunIntensity, uAmbientColor, uAmbientIntensity (default 0.0),
//   uAtmo, uAtmoP (vec4(top, falloff, density, glow)), uSunset, uCenter, uR, uTime.

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import {
  Fn, acos, atan, cameraPosition, clamp, cross, dFdx, dFdy, dot, float, length, max, mix,
  normalize, positionLocal, positionWorld, pow, select, smoothstep, sqrt, texture, transpose,
  uniform, vec2, vec3, vec4,
} from 'three/tsl';
import { inscatter } from '../../lib/three/atmosphereNodes.js';
import { applyUniforms, hapkeBrdfNode, toColor, toDirection } from '../space/hapkeMoonNode.js';
import { resolvePlanetConfig } from './planetArchetypes.js';
import { createCraterField, evaluateArchetypeField, makeLodHelpers } from './planetArchetypeFields.js';
import { evaluateCloudDensity } from './planetCloudNode.js';
import { createPlanetNoise, ringShadowNode } from './planetNoiseNode.js';

/** Physically-based GGX microfacet specular (Schlick Fresnel, Height-Correlated Smith). */
export function ggxSpecularNode(N, L, V, roughness, f0Vec) {
  const H = normalize(L.add(V).add(vec3(1e-5)));
  const nl = max(dot(N, L), 0.0).toVar();
  const nv = max(dot(N, V), 1e-3).toVar();
  const nh = max(dot(N, H), 0.0).toVar();
  const vh = max(dot(V, H), 0.0).toVar();
  const a = max(roughness.mul(roughness), 0.004).toVar();
  const a2 = a.mul(a).toVar();
  const d = nh.mul(nh).mul(a2.sub(1.0)).add(1.0).toVar();
  const D = a2.div(d.mul(d).mul(Math.PI));
  const vis = float(0.5).div(max(mix(nl.mul(nv).mul(2.0), nl.add(nv), a), 1e-4));
  const fres = f0Vec.add(f0Vec.oneMinus().mul(pow(vh.oneMinus(), 5.0)));
  return fres.mul(D.mul(vis).mul(nl)).min(vec3(6.0));
}

/** Compose dual-sun physically-based lighting for any planet archetype field. */
export function composePlanetLighting({
  P,
  Ng,
  N,
  V,
  s,
  sunList,
  uSunset,
  archetype = 'terrestrial',
  moonPreset = 'lunar',
  cloudShadow = float(0.0),
  ringShadow = float(1.0),
  ambient = vec3(0.0),
  hasAtmo = true,
  atmoMarch = null,
  uCenter = null,
  uR = null,
}) {
  const col = vec3(0.0).toVar();
  const isBarren = archetype === 'barren';
  const isGas = archetype === 'gas_giant';

  if (isBarren) {
    const [L0, C0] = sunList[0];
    const [L1, C1] = sunList[1];
    const lit0 = smoothstep(-0.04, 0.08, dot(Ng, L0)).mul(ringShadow);
    const lit1 = smoothstep(-0.04, 0.08, dot(Ng, L1));
    const hapke = hapkeBrdfNode({
      normal: N,
      viewDir: V,
      sunDir: L0,
      sunColor: C0.mul(lit0).mul(3.2),
      secondarySunDir: L1,
      secondarySunColor: C1.mul(lit1).mul(3.2),
      secondarySunIntensity: 1.0,
      albedo: s.alb.mul(s.ao),
      preset: moonPreset,
    });
    col.addAssign(hapke);
  } else {
    const nv = max(dot(N, V), 1e-3).toVar();
    const f0 = mix(mix(vec3(0.035), vec3(0.02), s.wet), s.alb, s.metal).toVar(); // IOR 1.333 water -> 0.02
    const diffTint = s.alb.mul(s.metal.oneMinus()).mul(s.ao).toVar();
    for (let i = 0; i < sunList.length; i++) {
      const [L, C] = sunList[i];
      const mu = dot(Ng, L).toVar();
      // Terminator atmospheric reddening (only when planet has an atmosphere)
      const sunC = hasAtmo
        ? C.mul(mix(mix(uSunset, vec3(1.0), 0.35), vec3(1.0), smoothstep(-0.03, 0.22, mu)))
        : C;
      const horizon = smoothstep(isGas ? -0.10 : -0.045, isGas ? 0.14 : 0.09, mu);
      const ndl = max(dot(N, L), 0.0).toVar();
      // Minnaert limb darkening for creamy Cassini gas giants; Lambertian for solid crust
      const diffuse = isGas
        ? diffTint.mul(pow(max(ndl, 1e-4), 0.84)).mul(pow(nv, 0.28)).mul(1.08)
        : diffTint.mul(ndl);
      const spec = ggxSpecularNode(N, L, V, s.rough, f0);
      // Secondary broad ocean sheen (solar aureole reflection on waves)
      const oceanSheen = isGas
        ? vec3(0.0)
        : ggxSpecularNode(N, L, V, float(0.28), vec3(0.02)).mul(s.wet).mul(0.55);
      const sh = i === 0 ? float(1.0).sub(cloudShadow).mul(ringShadow) : float(1.0).sub(cloudShadow.mul(0.45));
      col.addAssign(sunC.mul(horizon).mul(sh).mul(diffuse.add(spec).add(oceanSheen)));
    }
  }

  // Optional starlight/planet-shine ambient (default 0.0 for crisp ink-black night side)
  col.addAssign(s.alb.mul(s.ao).mul(ambient));

  // Emissive HDR layer (night city lights, blazing Mustafar magma, Kamino hubs)
  col.addAssign(s.emit);

  // Physical aerial perspective & Rayleigh/Mie limb scatter on the planet's sunlit face
  if (hasAtmo && atmoMarch && uCenter && uR) {
    const ro = cameraPosition.sub(uCenter).div(uR).toVar();
    const rd = positionWorld.sub(uCenter).div(uR).sub(ro).toVar();
    const tm = length(rd).toVar();
    const sc = atmoMarch(ro, rd.div(max(tm, 1e-5)), tm).toVar();
    const near = mix(0.28, 1.0, smoothstep(0.0, 0.35, tm)).toVar();
    // Keep subtle crisp blue Rayleigh veil on sunlit disc; zero lift on dark side
    col.assign(col.mul(mix(1.0, sc.w, near.mul(0.55))).add(sc.xyz.mul(near.mul(0.52))));
  }

  // Suppress stray negative/NaN pixels
  return max(col, vec3(0.0));
}

/**
 * Create a standalone pure-TSL universal photoreal planet surface material.
 * Accepts any planet ID, custom planet config object, LOOKS entry, or exoplanet descriptor.
 */
export function createPlanetSurfaceMaterial(input = 'terrestrial', overrides = {}) {
  const cfg = input?.archetype && input?.paletteLinear ? input : resolvePlanetConfig(input);
  const pr = cfg.params;
  const cl = cfg.clouds;
  const at = cfg.atmo;
  const rg = cfg.ring;
  const hasAtmo = Boolean(at?.enabled && at.density > 0.01);
  const hasClouds = Boolean(cl?.cover > 0.01 && overrides.castCloudShadows !== false);
  const hasRing = Boolean(rg && rg.density > 0.005);

  const palNodes = cfg.paletteLinear.map((rgb) => uniform(new THREE.Color(rgb[0], rgb[1], rgb[2])));
  const uSunDir0 = uniform(toDirection(overrides.sunDir ?? [1, 0.28, 0.38]));
  const uSunDir1 = uniform(toDirection(overrides.secondarySunDir ?? [-1, 0.1, -0.2]));
  const uSunColor0 = uniform(toColor(overrides.sunColor ?? [1, 0.96, 0.9]));
  const uSunColor1 = uniform(toColor(overrides.secondarySunColor ?? [1, 0.62, 0.36]));
  const uSunIntensity = uniform(overrides.sunIntensity ?? 1.42);
  const uSecondarySunIntensity = uniform(overrides.secondarySunIntensity ?? 0.0);

  const blankAlb = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  blankAlb.needsUpdate = true;
  const blankNrm = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
  blankNrm.needsUpdate = true;
  const blankLut = new THREE.DataTexture(new Uint8Array([255, 255, 255, 200]), 1, 1);
  blankLut.needsUpdate = true;

  const uniforms = {
    uTime: uniform(overrides.time ?? 0),
    uSeed: uniform(new THREE.Vector3(...cfg.seedVec)),
    uR: uniform(overrides.radius ?? 1),
    uCenter: uniform(new THREE.Vector3()),
    uRot: uniform(new THREE.Matrix3()),
    uMaxOct: uniform(overrides.maxOctaves ?? 8),
    uSunDir: uSunDir0,
    uSunColor: uSunColor0,
    uSunIntensity,
    uSecondarySunDir: uSunDir1,
    uSecondarySunColor: uSunColor1,
    uSecondarySunIntensity,
    uAmbientColor: uniform(toColor(overrides.ambientColor ?? [0.02, 0.03, 0.05])),
    uAmbientIntensity: uniform(overrides.ambientIntensity ?? 0.0),
    uAtmo: uniform(toColor(at?.color ?? '#6eaeff')),
    uAtmoP: uniform(new THREE.Vector4(at?.top ?? 1.055, at?.falloff ?? 4.2, hasAtmo ? at.density : 0, at?.glow ?? 0.8)),
    uSunset: uniform(toColor(at?.sunset ?? '#ff8a4c')),
    uCloud: uniform(new THREE.Vector4(cl?.cover ?? 0, cl?.sharpness ?? 1.8, cl?.drift ?? 0.0045, cl?.scale ?? 2.8)),
    uCloudShadow: uniform(new THREE.Vector2(cl?.shadowOffset ?? 0.014, cl?.shadowStrength ?? 0.68)),
    uRing: uniform(new THREE.Vector4(rg?.inner ?? 1.28, rg?.outer ?? 2.34, hasRing ? rg.density : 0, 0)),
    uRingNormal: uniform(new THREE.Vector3(0, 1, 0)),
    uHasRingLut: uniform(overrides.ringLut ? 1.0 : 0.0),
    uRingLut: texture(overrides.ringLut ?? blankLut),
    uHasAlbedoMap: uniform(overrides.albedoMap ? 1.0 : 0.0),
    uAlbedoMap: texture(overrides.albedoMap ?? blankAlb),
    // 1 = the map was uploaded flipped (flipY, ordinary images); 0 = KTX2 and data textures
    uAlbedoFlipY: uniform(overrides.albedoMap ? (overrides.albedoMap.flipY ? 1.0 : 0.0) : 1.0),
    uHasNormalMap: uniform(overrides.normalMap ? 1.0 : 0.0),
    uNormalMap: texture(overrides.normalMap ?? blankNrm),
    uNormalFlipY: uniform(overrides.normalMap ? (overrides.normalMap.flipY ? 1.0 : 0.0) : 1.0),
    uNormalStrength: uniform(overrides.normalStrength ?? 0.24),
    uP0: uniform(new THREE.Vector4(pr.oceanLevel, pr.mountainRelief, pr.iceCaps, pr.cityDensity)),
    uP1: uniform(new THREE.Vector4(pr.lavaActivity, pr.bandTurbulence, pr.craterDensity, pr.crimsonFissures)),
    uP2: uniform(new THREE.Vector4(pr.stormIntensity, pr.desertBelt, pr.continentScale, cl?.cover ?? 0)),
    uPal: palNodes,
  };

  // Atmosphere inscatter adapter reading live scaled primary & secondary sun colors
  const sunColScaled0 = uSunColor0.mul(uSunIntensity).mul(0.85);
  const sunColScaled1 = uSunColor1.mul(uSecondarySunIntensity).mul(0.85);
  const atmoMarch = hasAtmo
    ? inscatter(
      { uAtmo: uniforms.uAtmo, uAtmoP: uniforms.uAtmoP, uSunset: uniforms.uSunset, uSunDir: [uSunDir0, uSunDir1], uSunCol: [sunColScaled0, sunColScaled1] },
      { steps: overrides.atmoSteps ?? 8, scatter: true, ozone: at.ozone ?? 1.0, fill: at.fill ?? 0.14 },
    )
    : null;

  const n = createPlanetNoise(uniforms.uSeed, { octaves: overrides.maxOctaves ?? 8 });
  const craters = createCraterField(n);
  const p = {
    oceanLevel: uniforms.uP0.x, mountainRelief: uniforms.uP0.y, iceCaps: uniforms.uP0.z, cityDensity: uniforms.uP0.w,
    lavaActivity: uniforms.uP1.x, bandTurbulence: uniforms.uP1.y, craterDensity: uniforms.uP1.z, crimsonFissures: uniforms.uP1.w,
    stormIntensity: uniforms.uP2.x, desertBelt: uniforms.uP2.y, continentScale: uniforms.uP2.z,
  };

  const material = new MeshBasicNodeMaterial({ fog: false, toneMapped: false });
  material.colorNode = Fn(() => {
    const P = normalize(positionLocal).toVar();
    const lx = length(dFdx(P));
    const ly = length(dFdy(P));
    const foot = max(max(sqrt(lx.mul(ly)), float(0.4).mul(max(lx, ly))), 1e-6).toVar();
    const { octs, fade } = makeLodHelpers(foot, uniforms.uMaxOct);
    const R = uniforms.uRot;
    const Ng = normalize(R.mul(P)).toVar();
    const sunObj = normalize(transpose(R).mul(uSunDir0)).toVar();
    const night = smoothstep(-0.02, -0.18, max(dot(Ng, uSunDir0), dot(Ng, uSunDir1).mul(uSecondarySunIntensity.clamp(0, 1)))).toVar();

    const s = evaluateArchetypeField(cfg.archetype, P, {
      n, pal: palNodes, p, foot, octs, fade, night, uTime: uniforms.uTime, craters,
    });

    // Optional high-res equirectangular map blend (e.g. Cassini 4K albedo + 2K normal, seam-safe mip gradients)
    const eqU = atan(P.z, P.x.negate()).div(Math.PI * 2).add(0.5);
    const eqVBase = acos(clamp(P.y, -1.0, 1.0)).div(Math.PI); // 0 at the north pole
    const eqVAlb = mix(eqVBase, float(1.0).sub(eqVBase), uniforms.uAlbedoFlipY);
    const eqVNrm = mix(eqVBase, float(1.0).sub(eqVBase), uniforms.uNormalFlipY);
    const ua = vec2(dFdx(eqU), dFdy(eqU));
    const ub = vec2(dFdx(eqU.add(0.5).fract()), dFdy(eqU.add(0.5).fract()));
    const du = select(dot(ua, ua).lessThan(dot(ub, ub)), ua, ub);
    const vx = dFdx(eqVBase);
    const vy = dFdy(eqVBase);
    const mapAlb = uniforms.uAlbedoMap.sample(vec2(eqU, eqVAlb))
      .grad(vec2(du.x, mix(vx, vx.negate(), uniforms.uAlbedoFlipY)), vec2(du.y, mix(vy, vy.negate(), uniforms.uAlbedoFlipY))).rgb;
    s.alb.assign(mix(s.alb, mapAlb, uniforms.uHasAlbedoMap));
    const mapNm = uniforms.uNormalMap.sample(vec2(eqU, eqVNrm))
      .grad(vec2(du.x, mix(vx, vx.negate(), uniforms.uNormalFlipY)), vec2(du.y, mix(vy, vy.negate(), uniforms.uNormalFlipY))).xyz.mul(2.0).sub(1.0);
    const east = normalize(vec3(P.z, 0.0, P.x.negate()).add(vec3(1e-5, 0.0, 0.0)));
    const mapGrad = east.mul(mapNm.x).add(cross(P, east).mul(mapNm.y)).mul(uniforms.uNormalStrength);
    s.grad.assign(mix(s.grad, mapGrad.add(s.grad.mul(0.25)), uniforms.uHasNormalMap));

    // Tangential gradient normal perturbation (crisp terminator relief shadows)
    const Gt = s.grad.sub(P.mul(dot(s.grad, P)));
    const N = normalize(R.mul(normalize(P.sub(Gt)))).toVar();
    const V = normalize(cameraPosition.sub(positionWorld)).toVar();

    // Projected offset cloud shadow directly onto oceans & continents below
    let cloudShadow = float(0.0);
    if (hasClouds) {
      const shifted = normalize(P.add(sunObj.mul(uniforms.uCloudShadow.x)));
      const c = evaluateCloudDensity(shifted, uniforms.uTime, uniforms.uCloud, n, { octaves: 4, storm: p.stormIntensity });
      cloudShadow = c.cover.mul(uniforms.uCloudShadow.y);
    }

    // Analytic + 5-tap LUT Cassini striated ring shadow on planet surface
    const ringShadow = hasRing
      ? ringShadowNode(P, sunObj, uniforms.uRing.x, uniforms.uRing.y, uniforms.uRingNormal, uniforms.uRing.z, uniforms.uRingLut, uniforms.uHasRingLut)
      : float(1.0);

    return composePlanetLighting({
      P, Ng, N, V, s,
      sunList: [[uSunDir0, uSunColor0.mul(uSunIntensity)], [uSunDir1, uSunColor1.mul(uSecondarySunIntensity)]],
      uSunset: uniforms.uSunset,
      archetype: cfg.archetype,
      moonPreset: cfg.moonPreset,
      cloudShadow,
      ringShadow,
      ambient: uniforms.uAmbientColor.mul(uniforms.uAmbientIntensity),
      hasAtmo,
      atmoMarch,
      uCenter: uniforms.uCenter,
      uR: uniforms.uR,
    });
  }, 'vec3')();

  material.uniforms = uniforms;
  material.userData.planetConfig = cfg;

  const update = (next = {}) => {
    const mapped = { ...next };
    if (next.time !== undefined) mapped.uTime = next.time;
    if (next.sunDir !== undefined) mapped.uSunDir = next.sunDir;
    if (next.sunColor !== undefined) mapped.uSunColor = next.sunColor;
    if (next.sunIntensity !== undefined) mapped.uSunIntensity = next.sunIntensity;
    if (next.secondarySunDir !== undefined) mapped.uSecondarySunDir = next.secondarySunDir;
    if (next.secondarySunColor !== undefined) mapped.uSecondarySunColor = next.secondarySunColor;
    if (next.secondarySunIntensity !== undefined) mapped.uSecondarySunIntensity = next.secondarySunIntensity;
    if (next.ambientColor !== undefined) mapped.uAmbientColor = next.ambientColor;
    if (next.ambientIntensity !== undefined) mapped.uAmbientIntensity = next.ambientIntensity;
    if (next.planetCenter !== undefined) mapped.uCenter = next.planetCenter;
    if (next.radius !== undefined) mapped.uR = next.radius;
    if (next.ringNormal !== undefined) mapped.uRingNormal = next.ringNormal;
    if (next.ringInner !== undefined) uniforms.uRing.value.x = next.ringInner;
    if (next.ringOuter !== undefined) uniforms.uRing.value.y = next.ringOuter;
    if (next.ringOpacity !== undefined) uniforms.uRing.value.z = next.ringOpacity;
    if (next.albedoMap) {
      next.albedoMap.wrapS = THREE.RepeatWrapping;
      next.albedoMap.colorSpace = THREE.SRGBColorSpace;
      next.albedoMap.anisotropy = 16;
      next.albedoMap.needsUpdate = true;
      uniforms.uAlbedoMap.value = next.albedoMap;
      uniforms.uHasAlbedoMap.value = 1.0;
      uniforms.uAlbedoFlipY.value = next.albedoMap.flipY ? 1.0 : 0.0;
    }
    if (next.normalMap) {
      next.normalMap.wrapS = THREE.RepeatWrapping;
      next.normalMap.colorSpace = THREE.NoColorSpace;
      next.normalMap.anisotropy = 16;
      next.normalMap.needsUpdate = true;
      uniforms.uNormalMap.value = next.normalMap;
      uniforms.uHasNormalMap.value = 1.0;
      uniforms.uNormalFlipY.value = next.normalMap.flipY ? 1.0 : 0.0;
    }
    if (next.ringLut) {
      next.ringLut.wrapS = THREE.ClampToEdgeWrapping;
      next.ringLut.wrapT = THREE.ClampToEdgeWrapping;
      next.ringLut.colorSpace = THREE.NoColorSpace;
      next.ringLut.generateMipmaps = false;
      next.ringLut.minFilter = THREE.LinearFilter;
      next.ringLut.magFilter = THREE.LinearFilter;
      next.ringLut.needsUpdate = true;
      uniforms.uRingLut.value = next.ringLut;
      uniforms.uHasRingLut.value = 1.0;
    }
    if (next.matrixWorld) {
      uniforms.uCenter.value.setFromMatrixPosition(next.matrixWorld);
      uniforms.uRot.value.setFromMatrix4(next.matrixWorld);
    }
    applyUniforms(uniforms, mapped);
  };

  const disposeBlanks = () => { blankAlb.dispose(); blankNrm.dispose(); blankLut.dispose(); };
  return { material, uniforms, config: cfg, update, disposeBlanks };
}

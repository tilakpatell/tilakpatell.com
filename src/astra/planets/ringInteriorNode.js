// Real-time WebGPU/TSL Cassini ring LUT + oblate ellipsoid umbra, inside-ring
// Barré-Brisebois backlit translucent ice-boulder wrap-SSS, and 3-layer additive
// Henyey-Greenstein (g = 0.80) volumetric ring-ice mist slab.
// Exact 1:1 physical parameters from agy-space-ilm-v002 webgpu_space_look_manifest/1.0
// (replicating gal_92a & gal_92b at 60-120 FPS; zero orbital gravel from afar!).

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import {
  Fn, abs, cameraPosition, clamp, cos, dot, exp, float, fwidth, length,
  max, mix, normalWorld, normalize, positionLocal, positionWorld, pow, select,
  sin, smoothstep, sqrt, texture, uniform, uv, vec2, vec3, vec4,
} from 'three/tsl';
import { applyUniforms, toColor, toDirection, toVector3 } from '../space/hapkeMoonNode.js';
import { ringGeometryUV } from '../space/mieRingNode.js';

export const CASSINI_RING_LUT_URL = '/astra/planets/cassini_ring_lut_2048x4.png';
export const CASSINI_GIANT_ALBEDO_URL = '/astra/planets/cassini_giant_albedo_4k.webp';
export const CASSINI_GIANT_NORMAL_URL = '/astra/planets/cassini_giant_normal_2k.webp';
export const ICE_BOULDERS_GLB_URL = '/astra/planets/ice_boulders_lod0.glb';
export const ICE_BOULDER_THICKNESS_URL = '/astra/planets/ice_boulder_thickness_1k.png';

export const CASSINI_PARAMS = Object.freeze({
  oblatenessY: 0.902,
  rInnerRatio: 74000 / 60268,
  rOuterRatio: 141000 / 60268,
  penumbraRad: 0.0028,
  slantMinCosView: 0.34,
  slantMinCosSun: 0.24,
  boulderRevealStart: 1800,
  boulderRevealFull: 450,
  mistSlabHalfM: 39,
  mistG: 0.80,
  mistScatterColor: Object.freeze([0.86, 0.91, 0.98]),
  iceSssTint: Object.freeze([0.38, 0.78, 1.15]),
  iceSssWeight: 0.85,
  iceCoatWeight: 0.65,
  iceCoatRoughness: 0.10,
});

/** Distance-based LOD reveal for inside-ring ice boulders (0 from orbit, 1 inside plane). */
export function ringBoulderReveal(distance, { start = CASSINI_PARAMS.boulderRevealStart, full = CASSINI_PARAMS.boulderRevealFull } = {}) {
  if (!Number.isFinite(distance)) return 0;
  if (distance >= start) return 0;
  if (distance <= full) return 1;
  const t = (start - distance) / Math.max(start - full, 1e-4);
  return t * t * (3 - 2 * t);
}

/** CPU oblate-ellipsoid umbra/penumbra shadow test (matches GPU oblateShadowNode). */
export function oblatePlanetShadowCpu(pos, sunDir, planetCenter, planetRadius, { oblatenessY = CASSINI_PARAMS.oblatenessY, penumbraRad = CASSINI_PARAMS.penumbraRad } = {}) {
  const invY = 1 / Math.max(oblatenessY, 0.2);
  const ox = planetCenter[0] - pos[0];
  const oy = (planetCenter[1] - pos[1]) * invY;
  const oz = planetCenter[2] - pos[2];
  const sx = sunDir[0];
  const sy = sunDir[1] * invY;
  const sz = sunDir[2];
  const sLen = Math.hypot(sx, sy, sz) || 1;
  const dx = sx / sLen, dy = sy / sLen, dz = sz / sLen;
  const ocLen = Math.hypot(ox, oy, oz);
  if (ocLen < planetRadius) return 0;
  const t = ox * dx + oy * dy + oz * dz;
  if (t <= 0) return 1;
  const d = Math.sqrt(Math.max(ocLen * ocLen - t * t, 0));
  const half = Math.max(t * Math.tan(penumbraRad), planetRadius * 1e-3);
  const k = Math.min(1, Math.max(0, (d - (planetRadius - half)) / (2 * half)));
  return k * k * (3 - 2 * k);
}

function oblateShadowNode(pos, sunDir, uCenter, uRadius, uInvY, uPenumbraTan) {
  const oc = uCenter.sub(pos).mul(vec3(1.0, uInvY, 1.0)).toVar();
  const sd = normalize(sunDir.mul(vec3(1.0, uInvY, 1.0))).toVar();
  const t = dot(oc, sd).toVar();
  const d = sqrt(max(dot(oc, oc).sub(t.mul(t)), 0.0));
  const half = max(t.mul(uPenumbraTan), uRadius.mul(1e-3));
  const pen = smoothstep(uRadius.sub(half), uRadius.add(half), d);
  return select(length(oc).lessThan(uRadius), float(0.0), select(t.greaterThan(0.0), pen, float(1.0)));
}

/**
 * Silky 2048x4 packed-LUT Cassini planetary ring (falls back cleanly to analytic
 * C/B/Cassini/A/Encke/F ringlets when `lutTexture` is null) with oblate planet umbra.
 */
export function createCassiniRingMaterial({
  planetCenter = [0, 0, 0],
  planetRadius = 1,
  innerRadius = CASSINI_PARAMS.rInnerRatio,
  outerRadius = CASSINI_PARAMS.rOuterRatio,
  oblatenessY = CASSINI_PARAMS.oblatenessY,
  sunDir = [1, 0.24, 0.3],
  sunColor = [1, 0.96, 0.9],
  sunIntensity = 2.6,
  penumbraRad = CASSINI_PARAMS.penumbraRad,
  tintInner = [0.68, 0.60, 0.50],
  tintOuter = [0.90, 0.85, 0.77],
  density = 1.0,
  lutTexture = null,
} = {}) {
  const blank = new THREE.DataTexture(new Uint8Array([220, 204, 180, 210]), 1, 1);
  blank.needsUpdate = true;
  const uniforms = {
    uPlanetCenter: uniform(toVector3(planetCenter)),
    uPlanetRadius: uniform(planetRadius),
    uInner: uniform(innerRadius),
    uOuter: uniform(outerRadius),
    uInvY: uniform(1 / Math.max(oblatenessY, 0.2)),
    uSunDir: uniform(toDirection(sunDir)),
    uSunColor: uniform(toColor(sunColor)),
    uSunIntensity: uniform(sunIntensity),
    uPenumbraTan: uniform(Math.tan(penumbraRad)),
    uTintInner: uniform(toColor(tintInner)),
    uTintOuter: uniform(toColor(tintOuter)),
    uDensity: uniform(density),
    uHasLut: uniform(lutTexture ? 1.0 : 0.0),
    uLut: texture(lutTexture ?? blank),
  };

  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  });

  const evalRing = Fn(() => {
    const r = length(positionLocal.xz);
    const u = clamp(r.sub(uniforms.uInner).div(max(uniforms.uOuter.sub(uniforms.uInner), 1e-4)), 0.0, 1.0).toVar();
    const span = fwidth(u);

    // Packed 2048x4 LUT (5-tap radial AA filter; v=0.25 backscatter, v=0.75 fwd-scatter/trans)
    const backSum = vec4(0.0).toVar();
    const fwdSum = vec4(0.0).toVar();
    for (let i = -2; i <= 2; i++) {
      const ui = clamp(u.add(span.mul(i * 0.22)), 0.001, 0.999);
      backSum.addAssign(uniforms.uLut.sample(vec2(ui, 0.25)).mul(0.2));
      fwdSum.addAssign(uniforms.uLut.sample(vec2(ui, 0.75)).mul(0.2));
    }

    // Analytic silky fallback (C, B, Cassini, A, Encke, Keeler, F)
    const band = (a, b) => smoothstep(a - 0.004, a + 0.004, u).mul(smoothstep(b - 0.004, b + 0.004, u).oneMinus());
    const ripple = sin(u.mul(430.0)).mul(0.14).add(sin(u.mul(1130.0).add(1.7)).mul(0.08)).add(sin(u.mul(2750.0).add(0.4)).mul(0.04)).add(1.0);
    let tau = band(0.01, 0.268).mul(0.16)
      .add(band(0.268, 0.65).mul(1.75))
      .add(band(0.65, 0.718).mul(0.06))
      .add(band(0.718, 0.936).mul(0.68))
      .add(band(0.982, 0.992).mul(0.38))
      .mul(ripple);
    tau = mix(tau, float(0.02), band(0.886, 0.896));
    tau = mix(tau, float(0.03), band(0.931, 0.935));
    const aAnalytic = float(1.0).sub(exp(tau.negate()));
    const colAnalytic = mix(uniforms.uTintInner, uniforms.uTintOuter, u).mul(float(0.82).add(ripple.mul(0.18)));

    const a0 = clamp(mix(aAnalytic, backSum.a, uniforms.uHasLut).mul(uniforms.uDensity), 0.0, 0.995).toVar();
    const backRgb = mix(colAnalytic, backSum.rgb, uniforms.uHasLut);
    const fwdRgb = mix(colAnalytic.mul(vec3(0.88, 0.94, 1.04)), fwdSum.rgb, uniforms.uHasLut);

    const N = normalize(normalWorld);
    const V = normalize(cameraPosition.sub(positionWorld));
    const L = uniforms.uSunDir;
    const absNV = max(abs(dot(N, V)), CASSINI_PARAMS.slantMinCosView);
    const aSlant = float(1.0).sub(pow(max(float(0.0), float(1.0).sub(a0)), float(1.0).div(absNV)));

    // Exact manifest Mie phase blend & double-sided diffuse + translucent shading
    const fwdW = smoothstep(-0.10, 0.72, dot(V.negate(), L)).mul(0.78);
    const albedo = mix(backRgb, fwdRgb, fwdW);
    const sameSide = dot(N, V).mul(dot(N, L)).greaterThanEqual(0.0);
    const transRatio = mix(float(0.55), fwdSum.a.mul(2.2), uniforms.uHasLut);
    const sideGain = select(sameSide, float(0.66).add(float(0.34).mul(fwdW)), clamp(transRatio.mul(0.62).add(0.12), 0.08, 0.95));
    const shadow = oblateShadowNode(positionWorld, L, uniforms.uPlanetCenter, uniforms.uPlanetRadius, uniforms.uInvY, uniforms.uPenumbraTan);
    const lit = albedo.mul(uniforms.uSunColor).mul(uniforms.uSunIntensity).mul(sideGain).mul(shadow);
    return vec4(lit, clamp(aSlant, 0.0, 1.0));
  });

  const out = evalRing();
  material.colorNode = out.rgb;
  material.opacityNode = out.a;
  material.uniforms = uniforms;

  const setLut = (tex) => {
    if (!tex) return;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    uniforms.uLut.value = tex;
    uniforms.uHasLut.value = 1.0;
  };

  const update = (next = {}) => {
    const mapped = { ...next };
    if (next.planetCenter !== undefined) mapped.uPlanetCenter = next.planetCenter;
    if (next.planetRadius !== undefined) mapped.uPlanetRadius = next.planetRadius;
    if (next.sunDir !== undefined) mapped.uSunDir = next.sunDir;
    if (next.sunColor !== undefined) mapped.uSunColor = next.sunColor;
    if (next.sunIntensity !== undefined) mapped.uSunIntensity = next.sunIntensity;
    if (next.density !== undefined) mapped.uDensity = next.density;
    if (next.lutTexture) setLut(next.lutTexture);
    applyUniforms(uniforms, mapped);
  };

  return { material, uniforms, setLut, update, dispose: () => { blank.dispose(); material.dispose(); } };
}

/** Build a silky Cassini ring mesh (256 theta segments). */
export function createCassiniRing({ planetRadius = 1, innerRadius, outerRadius, thetaSegments = 256, ...opts } = {}) {
  const inner = innerRadius ?? planetRadius * CASSINI_PARAMS.rInnerRatio;
  const outer = outerRadius ?? planetRadius * CASSINI_PARAMS.rOuterRatio;
  const geometry = ringGeometryUV(inner, outer, thetaSegments, 8);
  const ringMat = createCassiniRingMaterial({ ...opts, planetRadius, innerRadius: inner, outerRadius: outer });
  const mesh = new THREE.Mesh(geometry, ringMat.material);
  mesh.name = 'cassini-ring';
  return {
    mesh,
    geometry,
    ...ringMat,
    dispose: () => { geometry.dispose(); ringMat.dispose(); },
  };
}

/**
 * 4-ALU Barré-Brisebois backlit translucent wrap-SSS node for crystalline ring-ice boulders.
 * sssMask in [0..1] (0 = dark chondrite rock, 0.9 = pure glacier water ice).
 */
export function backlitIceWrapNode(N, V, L, thickness, { distortion = 0.3, power = 3.0, weight = CASSINI_PARAMS.iceSssWeight, tint = CASSINI_PARAMS.iceSssTint } = {}) {
  // Edge-only Barré-Brisebois backlit wrap-SSS (keeps dark boulder cores crisp, no marshmallow washout)
  const vdh = pow(clamp(dot(V, L.negate().add(N.mul(distortion))), 0.0, 1.0), power);
  const rim = pow(clamp(float(1.0).sub(abs(dot(N, V))), 0.0, 1.0), 2.8);
  const wrap = vdh.mul(float(0.14).add(rim.mul(0.86)));
  return vec3(...tint).mul(wrap).mul(thickness).mul(weight);
}

/** 3-layer additive Henyey-Greenstein (g = 0.80) volumetric ring-ice mist slab for inside-ring flight. */
export function createRingMistSlab({ innerRadius = 1.23, outerRadius = 2.34, halfThickness = 0.04, sunDir = [1, 0.24, 0.3], sunColor = [1, 0.95, 0.86] } = {}) {
  const g = CASSINI_PARAMS.mistG;
  const uniforms = {
    uSunDir: uniform(toDirection(sunDir)),
    uSunColor: uniform(toColor(sunColor)),
    uDensity: uniform(0.32),
    uOpacity: uniform(0.0),
    uScatter: uniform(new THREE.Color(...CASSINI_PARAMS.mistScatterColor)),
  };
  const mat = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  });
  const evalMist = Fn(() => {
    const u = uv().x;
    const edge = smoothstep(0.0, 0.12, u).mul(smoothstep(0.88, 1.0, u).oneMinus());
    const V = normalize(cameraPosition.sub(positionWorld));
    const cosT = dot(V.negate(), uniforms.uSunDir);
    const gg = g * g;
    const hg = float((1 - gg) / (4 * Math.PI)).div(pow(max(float(1 + gg).sub(cosT.mul(2 * g)), 0.04), 1.5)).min(2.8);
    const dist = length(cameraPosition.sub(positionWorld));
    const nearFade = smoothstep(0.15, 1.2, dist);
    const wisp = float(0.72).add(sin(uv().y.mul(84.0).add(u.mul(36.0))).mul(0.18)).add(cos(u.mul(140.0)).mul(0.1));
    const a = clamp(edge.mul(nearFade).mul(wisp).mul(uniforms.uDensity).mul(uniforms.uOpacity), 0.0, 0.75);
    return vec4(uniforms.uScatter.mul(uniforms.uSunColor).mul(hg.mul(0.55).add(0.18)).mul(a), 1.0);
  });
  mat.colorNode = evalMist();
  mat.uniforms = uniforms;

  const group = new THREE.Group();
  group.name = 'ring-ice-mist';
  const geos = [];
  for (const frac of [-0.65, 0.0, 0.65]) {
    const geo = ringGeometryUV(innerRadius, outerRadius, 96, 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = frac * halfThickness;
    mesh.renderOrder = 4;
    geos.push(geo);
    group.add(mesh);
  }
  return {
    group,
    material: mat,
    uniforms,
    setReveal: (k) => { uniforms.uOpacity.value = Math.min(1, Math.max(0, k)); group.visible = k > 0.005; },
    update: (next = {}) => applyUniforms(uniforms, next),
    dispose: () => { geos.forEach((gg) => gg.dispose()); mat.dispose(); },
  };
}

/** Dual-shell Cassini-exact additive atmosphere (inner warm Mie 1.007R + outer blue Rayleigh 1.028R). */
export function createDualShellAtmosphere({ radius = 1, oblatenessY = CASSINI_PARAMS.oblatenessY, segments = 64, sunDir = [1, 0.24, 0.3], sunColor = [1, 0.96, 0.9] } = {}) {
  const uSunDir = uniform(toDirection(sunDir));
  const uSunColor = uniform(toColor(sunColor));
  const makeShell = ({ radiusMult, dayColor, termColor, rimPower, opacityScale, termLo, termHi, feather }) => {
    const geo = new THREE.SphereGeometry(radius * radiusMult, segments, Math.round(segments * 0.66));
    geo.scale(1, oblatenessY, 1);
    const mat = new MeshBasicNodeMaterial({
      side: THREE.FrontSide,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      toneMapped: false,
    });
    const N = normalize(normalWorld);
    const V = normalize(cameraPosition.sub(positionWorld));
    const ndv = clamp(dot(N, V), 0.0, 1.0);
    const ndl = dot(N, uSunDir);
    const rim = pow(ndv.oneMinus(), rimPower);
    const term = smoothstep(termLo, termHi, ndl);
    const col = mix(vec3(...termColor), vec3(...dayColor), smoothstep(0.0, 0.42, ndl));
    const edge = feather ? pow(clamp(ndv.div(0.46), 0.0, 1.0), 1.7) : float(1.0);
    mat.colorNode = col.mul(uSunColor).mul(rim).mul(term).mul(edge).mul(opacityScale);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 2;
    return { mesh, geo, mat };
  };
  const inner = makeShell({ radiusMult: 1.007, dayColor: [0.98, 0.88, 0.68], termColor: [0.95, 0.56, 0.24], rimPower: 3.1, opacityScale: 0.39, termLo: -0.06, termHi: 0.32, feather: false });
  const outer = makeShell({ radiusMult: 1.028, dayColor: [0.28, 0.60, 1.00], termColor: [0.88, 0.52, 0.24], rimPower: 3.6, opacityScale: 1.55, termLo: -0.04, termHi: 0.30, feather: true });
  const group = new THREE.Group();
  group.name = 'cassini-dual-atmosphere';
  group.add(inner.mesh, outer.mesh);
  return {
    group,
    uniforms: { uSunDir, uSunColor },
    update: ({ sunDir: d, sunColor: c } = {}) => {
      if (d) uSunDir.value.copy(toDirection(d));
      if (c) uSunColor.value.copy(toColor(c));
    },
    dispose: () => { inner.geo.dispose(); inner.mat.dispose(); outer.geo.dispose(); outer.mat.dispose(); },
  };
}

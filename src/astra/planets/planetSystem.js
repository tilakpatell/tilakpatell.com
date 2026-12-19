// Complete assembled pure-TSL photoreal planet builder:
//   - Normalized 3D cube-sphere surface (createPlanetSurfaceMaterial) + optional oblateness
//   - Optional animated 1.007R shadow-casting cloud shell (createPlanetCloudShell)
//   - Optional #3495 Rayleigh/Mie/ozone multi-scattering atmosphere shell (or
//     gal_92a dual-shell Mie/Rayleigh atmosphere for Cassini gas giants)
//   - Optional silky 2048x4 LUT Cassini ring (createCassiniRing) with synced oblate
//     planet umbra, 5-tap ring-on-planet striations, and proximity-revealed HG mist slab
//
// Zero new raw GLSL sites, zero new RAF loops, zero new renderers.

import * as THREE from 'three';
import { createAtmosphere } from '../../lib/three/atmosphereNodes.js';
import { toColor, toDirection } from '../space/hapkeMoonNode.js';
import { resolvePlanetConfig } from './planetArchetypes.js';
import { CLOUD_SHELL_RATIO, createPlanetCloudShell } from './planetCloudNode.js';
import { createCubeSphereGeometry } from './planetNoiseNode.js';
import { createPlanetSurfaceMaterial } from './planetSurfaceNode.js';
import {
  CASSINI_GIANT_ALBEDO_URL,
  CASSINI_GIANT_NORMAL_URL,
  CASSINI_PARAMS,
  CASSINI_RING_LUT_URL,
  createCassiniRing,
  createDualShellAtmosphere,
  createRingMistSlab,
  ringBoulderReveal,
} from './ringInteriorNode.js';

const UP = new THREE.Vector3(0, 1, 0);

/** Build a full photoreal planet group for any named, custom, LOOKS, or exoplanet descriptor. */
export function createPhotorealPlanet(input = 'terrestrial', {
  radius = 1,
  segments = 56,
  cloudSegments = 44,
  atmoSteps = 10,
  sunDir = [1, 0.28, 0.38],
  sunColor = [1, 0.96, 0.9],
  sunIntensity = 1.42,
  secondarySunDir = [-1, 0.1, -0.2],
  secondarySunColor = [1, 0.62, 0.36],
  secondarySunIntensity = 0,
  ambientColor = [0.02, 0.03, 0.05],
  ambientIntensity = 0.0,
  maxOctaves = 8,
  includeCloudShell = true,
  includeAtmosphere = true,
  includeRing = true,
  includeRingMist = true,
  useCassiniAssets = true,
  albedoMap = null,
  normalMap = null,
  ringLut = null,
  oblateness = null,
} = {}) {
  const config = resolvePlanetConfig(input);
  const oblateY = oblateness ?? (config.archetype === 'gas_giant' ? (config.oblateness ?? CASSINI_PARAMS.oblatenessY) : 1.0);
  const group = new THREE.Group();
  group.name = `photoreal-planet-${config.id}`;

  const primaryDir = toDirection(sunDir);
  const primaryCol = toColor(sunColor);
  const secondaryDir = toDirection(secondarySunDir);
  const secondaryCol = toColor(secondarySunColor);

  // Surface cube-sphere (zero pole pinching, optional gas-giant oblateness)
  const surfaceGeo = createCubeSphereGeometry(radius, segments);
  const surf = createPlanetSurfaceMaterial(config, {
    radius,
    maxOctaves,
    atmoSteps,
    sunDir: primaryDir,
    sunColor: primaryCol,
    sunIntensity,
    secondarySunDir: secondaryDir,
    secondarySunColor: secondaryCol,
    secondarySunIntensity,
    ambientColor,
    ambientIntensity,
    albedoMap,
    normalMap,
    ringLut,
    castCloudShadows: includeCloudShell && config.clouds.cover > 0.01,
  });
  const surface = new THREE.Mesh(surfaceGeo, surf.material);
  surface.name = 'planet-surface';
  if (oblateY !== 1.0) surface.scale.set(1, oblateY, 1);
  group.add(surface);

  let reach = radius;

  // Animated 1.007R cloud deck shell
  let clouds = null;
  if (includeCloudShell && config.clouds.cover > 0.01) {
    clouds = createPlanetCloudShell(config, {
      radius,
      segments: cloudSegments,
      sunDir: primaryDir,
      sunColor: primaryCol,
      sunIntensity,
      secondarySunDir: secondaryDir,
      secondarySunColor: secondaryCol,
      secondarySunIntensity,
    });
    if (oblateY !== 1.0) clouds.mesh.scale.set(1, oblateY, 1);
    group.add(clouds.mesh);
    reach = Math.max(reach, radius * CLOUD_SHELL_RATIO);
  }

  // Atmosphere: Cassini dual-shell Mie/Rayleigh for oblate Saturnian giants; #3495 scatter for all others
  let atmosphere = null;
  let dualAtmo = null;
  if (includeAtmosphere && config.atmo.enabled && config.atmo.density > 0.01) {
    const at = config.atmo;
    if (config.cassiniTextures && oblateY < 0.96) {
      dualAtmo = createDualShellAtmosphere({
        radius,
        oblatenessY: oblateY,
        segments: 72,
        sunDir: primaryDir,
        sunColor: [primaryCol.r * sunIntensity, primaryCol.g * sunIntensity, primaryCol.b * sunIntensity],
      });
      group.add(dualAtmo.group);
      reach = Math.max(reach, radius * 1.028);
    } else {
      atmosphere = createAtmosphere({
        radius,
        top: at.top,
        colour: at.color,
        density: at.density,
        falloff: at.falloff,
        sunset: at.sunset,
        glow: at.glow,
        steps: atmoSteps,
        segments: [96, 64],
        inner: 0.996,
        scatter: true,
        ozone: at.ozone ?? 1.0,
        fill: at.fill ?? 0.14,
        suns: [
          { dir: primaryDir.toArray(), colour: [primaryCol.r * sunIntensity, primaryCol.g * sunIntensity, primaryCol.b * sunIntensity] },
          { dir: secondaryDir.toArray(), colour: [secondaryCol.r * secondarySunIntensity, secondaryCol.g * secondarySunIntensity, secondaryCol.b * secondarySunIntensity] },
        ],
      });
      atmosphere.mesh.name = 'planet-atmosphere';
      atmosphere.mesh.renderOrder = 2;
      if (oblateY !== 1.0) atmosphere.mesh.scale.set(1, oblateY, 1);
      group.add(atmosphere.mesh);
      reach = Math.max(reach, radius * at.top);
    }
  }

  // Silky 2048x4 LUT Cassini ring + oblate umbra + optional inside-ring HG mist slab
  let ring = null;
  let ringMist = null;
  const ringNormalLocal = UP.clone();
  if (includeRing && config.ring && config.ring.density > 0.005) {
    const rg = config.ring;
    ring = createCassiniRing({
      planetRadius: radius,
      innerRadius: radius * rg.inner,
      outerRadius: radius * rg.outer,
      oblatenessY: oblateY,
      tintInner: rg.tintInner,
      tintOuter: rg.tintOuter,
      density: rg.density,
      sunDir: primaryDir,
      sunColor: primaryCol,
      sunIntensity: sunIntensity * 1.55,
      lutTexture: ringLut,
    });
    ring.mesh.renderOrder = 3;
    if (Array.isArray(rg.tilt)) {
      ring.mesh.rotation.set(rg.tilt[0] ?? 0, 0, rg.tilt[1] ?? 0);
    }
    ring.mesh.updateMatrix();
    ringNormalLocal.copy(UP).applyQuaternion(ring.mesh.quaternion).normalize();
    surf.uniforms.uRingNormal.value.copy(ringNormalLocal);
    group.add(ring.mesh);
    if (includeRingMist) {
      ringMist = createRingMistSlab({
        innerRadius: radius * rg.inner,
        outerRadius: radius * rg.outer,
        halfThickness: radius * 0.025,
        sunDir: primaryDir,
        sunColor: primaryCol,
      });
      ringMist.group.quaternion.copy(ring.mesh.quaternion);
      ringMist.setReveal(0);
      group.add(ringMist.group);
    }
    reach = Math.max(reach, radius * rg.outer);
  }

  // Lazy-load tiny Cassini web-ready assets when running in a browser
  const ownedTex = [];
  let gone = false;
  if (useCassiniAssets && typeof window !== 'undefined' && typeof Image !== 'undefined') {
    const loader = new THREE.TextureLoader();
    const take = (url, cb) => {
      loader.load(url, (tex) => {
        if (gone) { tex.dispose(); return; }
        ownedTex.push(tex);
        cb(tex);
      }, undefined, () => {});
    };
    if (config.cassiniTextures && !albedoMap) take(CASSINI_GIANT_ALBEDO_URL, (t) => surf.update({ albedoMap: t }));
    if (config.cassiniTextures && !normalMap) take(CASSINI_GIANT_NORMAL_URL, (t) => surf.update({ normalMap: t }));
    if (ring && !ringLut) take(CASSINI_RING_LUT_URL, (t) => { ring.setLut(t); surf.update({ ringLut: t }); });
  }

  const center = new THREE.Vector3();
  const invMat = new THREE.Matrix4();
  const camLocal = new THREE.Vector3();
  let curI0 = sunIntensity;
  let curI1 = secondarySunIntensity;

  const syncSuns = () => {
    const c0 = [primaryCol.r * curI0, primaryCol.g * curI0, primaryCol.b * curI0];
    const c1 = [secondaryCol.r * curI1, secondaryCol.g * curI1, secondaryCol.b * curI1];
    surf.update({
      sunDir: primaryDir, sunColor: primaryCol, sunIntensity: curI0,
      secondarySunDir: secondaryDir, secondarySunColor: secondaryCol, secondarySunIntensity: curI1,
    });
    clouds?.update({
      sunDir: primaryDir, sunColor: primaryCol, sunIntensity: curI0,
      secondarySunDir: secondaryDir, secondarySunColor: secondaryCol, secondarySunIntensity: curI1,
    });
    atmosphere?.set({ suns: [{ dir: primaryDir.toArray(), colour: c0 }, { dir: secondaryDir.toArray(), colour: c1 }] });
    dualAtmo?.update({ sunDir: primaryDir, sunColor: c0 });
    ring?.update({ sunDir: primaryDir, sunColor: primaryCol, sunIntensity: curI0 * 1.55 });
    ringMist?.update({ uSunDir: primaryDir, uSunColor: primaryCol });
  };

  const setSuns = (suns = []) => {
    const list = suns.length ? suns : [{ dir: primaryDir, color: primaryCol, intensity: curI0 }];
    const s0 = list[0];
    primaryDir.copy(toDirection(s0.dir));
    primaryCol.copy(toColor(s0.color ?? s0.colour ?? '#fff5e6'));
    curI0 = s0.intensity ?? 1.0;
    const s1 = list[1];
    if (s1) {
      secondaryDir.copy(toDirection(s1.dir));
      secondaryCol.copy(toColor(s1.color ?? s1.colour ?? '#ff9e5c'));
      curI1 = s1.intensity ?? 1.0;
    } else {
      curI1 = 0;
    }
    syncSuns();
  };

  const update = (timeSec = 0, camera = null) => {
    group.updateWorldMatrix(true, false);
    center.setFromMatrixPosition(group.matrixWorld);
    invMat.copy(group.matrixWorld).invert();
    surf.update({ time: timeSec, matrixWorld: group.matrixWorld, ringNormal: ringNormalLocal });
    clouds?.update({ time: timeSec, matrixWorldInverse: invMat });
    atmosphere?.update(center);
    if (ring) {
      const worldR = radius * group.matrixWorld.getMaxScaleOnAxis();
      ring.update({ planetCenter: center, planetRadius: worldR });
      if (ringMist && camera?.position) {
        camLocal.copy(camera.position).applyMatrix4(invMat);
        const hPlane = Math.abs(camLocal.dot(ringNormalLocal));
        const reveal = ringBoulderReveal(hPlane / Math.max(radius, 1e-4), { start: 0.22, full: 0.04 });
        ringMist.setReveal(reveal);
      }
    }
  };

  update(0);

  const dispose = () => {
    gone = true;
    surfaceGeo.dispose();
    surf.material.dispose();
    surf.disposeBlanks?.();
    clouds?.dispose();
    atmosphere?.dispose();
    dualAtmo?.dispose();
    ring?.dispose();
    ringMist?.dispose();
    for (const t of ownedTex) t.dispose();
    ownedTex.length = 0;
  };

  return { group, surface, clouds, atmosphere: atmosphere ?? dualAtmo, ring, ringMist, config, radius, reach, update, setSuns, dispose };
}

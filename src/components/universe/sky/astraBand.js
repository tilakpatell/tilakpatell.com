// Astra's observer sky is evaluated along camera rays. Unlike the low
// tier's baked sky, it needs no new band cubes when crossing a sector.
import * as THREE from 'three';
import { SKY_VERT, skyMaterial } from './shaders';
import { discWays } from './galaxies';
import { canSurvey, createSurvey } from './survey';
import { ASTRA_BAND } from './astraBandShader';

// Red and green are consecutive slices of Astra terrain.js's 512² field.
// Only those two channels enter night.js, so skip the erosion pass.
function cloudField() {
  const n = 512;
  const data = new Uint8Array(n * n * 2);
  let state = 118009;
  for (let i = 0; i < data.length; i += 2) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    data[i] = state >>> 24;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    data[(y * n + x) * 2 + 1] = data[2 * (((y + 17) % n) * n + (x + 37) % n)];
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createAstraBand({ renderer, level, universe = 0n }) {
  const survey = canSurvey(renderer, false, level) ? createSurvey(renderer, level) : null;
  const salt = Number(BigInt.asUintN(32, universe ^ (universe >> 32n))) / 4294967296;
  const u = {
    uSpace: { value: new THREE.Matrix3() },
    uCore: { value: new THREE.Vector3(1, 0, 0) },
    uDiscEye: { value: new THREE.Vector3() },
    uSpiral: { value: new THREE.Vector4() },
    uCloudKey: { value: new THREE.Vector4() },
    uTerrainNoise: { value: cloudField() },
    uDustSun: { value: new THREE.Vector4(0, 0, 0, 0) },
    uDustPlane: { value: new THREE.Vector4(0, 1, 0, 6) },
    uDustTint: { value: new THREE.Vector4() },
    uBand: { value: 0 }, uLit: { value: 0 }, uDeep: { value: 0 },
    uGasA: { value: null }, uGasB: { value: null }, uGas: { value: 0 }, uGasMix: { value: 0 },
    ...survey?.uniforms,
  };
  if (survey) {
    u.uStars = u.uAllSky;
    u.uGalacticDetail = u.uSurvey;
  }
  const material = skyMaterial({
    name: 'sky.astra', vertexShader: SKY_VERT, fragmentShader: ASTRA_BAND, uniforms: u,
    defines: { DISC_STEPS: level === 'mid' ? 5 : 10, ...(survey && { SKY_SURVEY: 1 }) },
    side: THREE.BackSide, depthTest: true,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(5200, 48, 24), material);
  mesh.renderOrder = -20;
  mesh.frustumCulled = false;
  let gone = false;
  let galaxy;
  return {
    mesh, live: true,
    setVantage(vantage) {
      if (gone) return;
      const { disc, axis, core, band } = vantage;
      if (u.uLit.value) survey?.update(vantage);
      u.uCore.value.fromArray(core);
      u.uBand.value = band;
      if (galaxy !== vantage.galaxy) {
        galaxy = vantage.galaxy;
        const frame = discWays(axis);
        u.uSpace.value.set(...frame.u, ...frame.v, ...axis);
        const { seed, arms, kind, wind } = disc;
        // Same handedness and arm pitch as the externally viewed galaxy.
        u.uSpiral.value.set(seed * 2 * Math.PI, wind * (seed < .5 ? -.72 : .72), arms, kind === 'elliptical' ? 1 / (.97 - .51 * seed) : 0);
        const key = seed + salt;
        u.uCloudKey.value.set(key * 91, key * 67, key * 93, kind === 'ring' ? 1 : kind === 'barred' ? -1 : 0);
      }
      u.uDiscEye.value.fromArray(disc.eye).applyMatrix3(u.uSpace.value);
    },
    // Map distances are compressed. Use the system's full-light radius as
    // its irradiance unit and the map's orbital plane for zodiacal light.
    setSun(light, star, at) {
      const sun = u.uDustSun.value;
      if (!star?.full || star.glow) {
        sun.w = 0;
        return;
      }
      const r = Math.hypot(...star.at.map((x, i) => x - at[i])) / star.full;
      const [x, y, z] = light.dir;
      sun.set(-x, -y, -z, r < 96 ? r : 0);
      const [red, green, blue] = light.colour;
      u.uDustTint.value.set(.42 + .58 * red, .36 + .55 * green, .31 + .51 * blue, salt * Math.PI * 2);
    },
    setGas(a, b, mix = 0) {
      u.uGasA.value = a;
      u.uGasB.value = b ?? a;
      u.uGasMix.value = mix;
      u.uGas.value = a ? 1 : 0;
    },
    setDeep(k) { u.uDeep.value = THREE.MathUtils.clamp(k, 0, 2); },
    prepare() { return Promise.resolve(); },
    bake() { if (!gone) u.uLit.value = 1; },
    dispose() {
      if (gone) return;
      gone = true;
      survey?.dispose();
      u.uTerrainNoise.value.dispose();
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}

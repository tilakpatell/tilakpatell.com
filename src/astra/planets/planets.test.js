import * as THREE from 'three';
import * as GPU from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import {
  ARCHETYPES,
  ARCHETYPE_ALIASES,
  ARCHETYPE_IDS,
  ASTEROID_ARCHETYPES_URL,
  CASSINI_PARAMS,
  MILKY_WAY_VELVET_PARAMS,
  NAMED_PLANET_PRESETS,
  classifyExoplanet,
  cloneWithInstancedAttributes,
  createBakedAsteroidBelt,
  createCassiniRing,
  createCubeSphereGeometry,
  createDualShellAtmosphere,
  createPhotorealPlanet,
  createPlanetCloudShell,
  createPlanetSurfaceMaterial,
  createRingMistSlab,
  equilibriumTemperature,
  extractArchetypeGeometries,
  fromGalaxyLook,
  getPlanetPreset,
  hashSeedVec,
  normalizeArchetype,
  normalizeUnitGeometry,
  oblatePlanetShadowCpu,
  resolvePlanetConfig,
  ringBoulderReveal,
  ringShadowCpu,
  velvetMilkyWayGradeCpu,
} from './index.js';

const canvas = { style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => null, width: 1, height: 1 };
const renderer = new GPU.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
renderer.backend.renderer = renderer;
renderer.backend.extensions = { has: () => false };
// (three r187 shares bind groups through the renderer's bindings, which init() makes: none here, so each group is its own)
renderer._bindings = { getSharedBindGroup: (group) => group };

function buildNodeMesh(mesh, Builder) {
  const builder = new Builder(mesh, renderer);
  builder.scene = new THREE.Scene();
  builder.camera = new THREE.PerspectiveCamera();
  builder.material = mesh.material;
  builder.context.material = mesh.material;
  const warn = console.warn;
  console.warn = () => {};
  try {
    builder.build();
  } finally {
    console.warn = warn;
  }
  return builder;
}

const compileNodeMesh = (mesh) => buildNodeMesh(mesh, GPU.GLSLNodeBuilder).fragmentShader;

describe('planetArchetypes: universal preset table & deterministic resolver', () => {
  it('defines all 8 canonical archetypes with valid physical albedos and aliases', () => {
    expect([...ARCHETYPE_IDS].sort()).toEqual(['barren', 'desert', 'ecumenopolis', 'gas_giant', 'ice', 'ocean_storm', 'terrestrial', 'volcanic']);
    expect(ARCHETYPES.volcanic.bondAlbedo).toBe(0.06);
    expect(ARCHETYPES.barren.bondAlbedo).toBe(0.12);
    expect(ARCHETYPES.ecumenopolis.bondAlbedo).toBe(0.14);
    expect(ARCHETYPES.terrestrial.bondAlbedo).toBe(0.30);
    expect(ARCHETYPES.desert.bondAlbedo).toBe(0.34);
    expect(ARCHETYPES.ocean_storm.bondAlbedo).toBe(0.38);
    expect(ARCHETYPES.gas_giant.bondAlbedo).toBe(0.42);
    expect(ARCHETYPES.ice.bondAlbedo).toBe(0.62);
    for (const [alias, target] of Object.entries(ARCHETYPE_ALIASES)) {
      expect(normalizeArchetype(alias), alias).toBe(target);
    }
  });

  it('resolves every named planet preset cleanly with finite planetShineColor and 8 palette entries', () => {
    expect(Object.keys(NAMED_PLANET_PRESETS).length).toBeGreaterThanOrEqual(65);
    for (const id of Object.keys(NAMED_PLANET_PRESETS)) {
      const cfg = getPlanetPreset(id);
      expect(ARCHETYPE_IDS, id).toContain(cfg.archetype);
      expect(cfg.paletteLinear, id).toHaveLength(8);
      for (const rgb of cfg.paletteLinear) {
        expect(rgb.every((v) => Number.isFinite(v) && v >= 0 && v <= 1), id).toBe(true);
      }
      expect(cfg.planetShineColor.every((v) => Number.isFinite(v) && v >= 0 && v <= 1), id).toBe(true);
    }
    expect(resolvePlanetConfig('crimson_salt').hasCrimsonSalt).toBe(true);
    expect(resolvePlanetConfig('kamino').hasLightning).toBe(true);
    expect(resolvePlanetConfig('coruscant').hasCityLights).toBe(true);
    expect(resolvePlanetConfig('saturn').ring).toBeTruthy();
    expect(resolvePlanetConfig('saturn').oblateness).toBeCloseTo(CASSINI_PARAMS.oblatenessY, 3);
    expect(resolvePlanetConfig('saturn').cassiniTextures).toBe(true);
  });

  it('is deterministic per seed and handles custom planet parameter objects with clamping', () => {
    expect(hashSeedVec('tatooine-42')).toEqual(hashSeedVec('tatooine-42'));
    expect(hashSeedVec('tatooine-42')).not.toEqual(hashSeedVec('tatooine-43'));

    const custom = resolvePlanetConfig({
      seed: 9001,
      archetype: 'ocean',
      oceanLevel: 0.4,
      mountainRelief: 1.6,
      cloudCover: 0.55,
      atmoColor: '#48c8ff',
      atmoDensity: 2.5,
      cityDensity: 0.9,
      lavaActivity: 0.2,
      ringInner: 1.4,
      ringOuter: 2.5,
      ringDensity: 0.85,
      iceCaps: 0.25,
      bandTurbulence: 0.7,
      customPalette: ['#04152e', '#14a2b8', '#1d5e3a'],
    });
    expect(custom.archetype).toBe('terrestrial');
    expect(custom.params.oceanLevel).toBe(0.4);
    expect(custom.params.cityDensity).toBe(0.9);
    expect(custom.clouds.cover).toBe(0.55);
    expect(custom.atmo.enabled).toBe(true);
    expect(custom.atmo.density).toBe(2.5);
    expect(custom.ring).toMatchObject({ inner: 1.4, outer: 2.5, density: 0.85 });
    expect(custom.palette[0]).toBe('#04152e');

    // Out-of-range / NaN clamping
    const clamped = resolvePlanetConfig({
      archetype: 'lava',
      oceanLevel: 99,
      cloudCover: -5,
      atmoDensity: Number.NaN,
      lavaActivity: 42,
    });
    expect(clamped.params.oceanLevel).toBe(1);
    expect(clamped.clouds.cover).toBe(0);
    expect(clamped.atmo.density).toBe(0);
    expect(clamped.params.lavaActivity).toBe(1.5);
  });

  it('classifies procedural exoplanets astrophysically across orbital zones and masses', () => {
    const tEarth = equilibriumTemperature({ semiMajorAxisAu: 1.0, starClass: 'G', bondAlbedo: 0.3 });
    expect(tEarth).toBeGreaterThan(240);
    expect(tEarth).toBeLessThan(270);

    expect(classifyExoplanet({ semiMajorAxisAu: 0.04, massEarth: 1.0, starClass: 'G', seed: 1 }).archetype).toBe('volcanic');
    expect(classifyExoplanet({ semiMajorAxisAu: 0.55, massEarth: 0.9, starClass: 'G', seed: 2 }).archetype).toBe('desert');
    expect(classifyExoplanet({ semiMajorAxisAu: 3.5, massEarth: 1.0, starClass: 'G', seed: 3 }).archetype).toBe('ice');
    expect(classifyExoplanet({ semiMajorAxisAu: 5.2, massEarth: 95, starClass: 'G', seed: 4 }).archetype).toBe('gas_giant');
    expect(classifyExoplanet({ semiMajorAxisAu: 1.0, massEarth: 0.02, radiusEarth: 0.27, starClass: 'G', seed: 5 }).archetype).toBe('barren');
    // Cool M-dwarf habitable zone sits close in (~0.2 AU)
    const mHab = classifyExoplanet({ semiMajorAxisAu: 0.18, massEarth: 1.2, starClass: 'M', seed: 7 });
    expect(['terrestrial', 'ocean_storm', 'desert']).toContain(mHab.archetype);
  });

  it('maps galaxy LOOKS / planetLook rows cleanly via fromGalaxyLook', () => {
    const mapped = fromGalaxyLook({
      name: 'Kepler-Test',
      family: 'lush',
      flags: ['STORMS'],
      pal: { deep: '#102030', shallow: '#204060', forest: '#183820', grass: '#305828', rock: '#404040', snow: '#eef0f2', beach: '#908060', murk: '#203020' },
      p: { sea: 0.65, mountains: 0.4, caps: 0.05 },
      clouds: { cover: 0.7, sharp: 1.2, scale: 2.5, drift: 0.006, color: '#a0b0c0' },
      atmo: { color: '#7090b0', top: 1.06, falloff: 3.5, density: 2.4, glow: 0.8, sunset: '#d09070' },
    });
    expect(mapped.archetype).toBe('ocean_storm');
    expect(mapped.clouds.cover).toBe(0.7);
    expect(mapped.atmo.enabled).toBe(true);
  });
});

describe('geometry, ring shadows, oblate umbra, and velvet sky CPU twins', () => {
  it('builds a normalized pole-free cube-sphere with exact radius and unit normals', () => {
    const geo = createCubeSphereGeometry(5, 8);
    const pos = geo.attributes.position;
    const nor = geo.attributes.normal;
    expect(pos.count).toBeGreaterThan(300);
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getY(i), pos.getZ(i));
      const nl = Math.hypot(nor.getX(i), nor.getY(i), nor.getZ(i));
      expect(r).toBeCloseTo(5, 4);
      expect(nl).toBeCloseTo(1, 4);
    }
    geo.dispose();
  });

  it('computes ring-on-planet shadow striations with bright Cassini gap and dark B-ring', () => {
    const sunDir = [0, 0.5, 0.866025]; // sun above +Y equatorial plane
    // Point on -Y hemisphere such that ray toward sun crosses ring plane y=0 at r in B-ring (~1.75) vs Cassini (~2.00)
    const ptForR = (targetR) => {
      const y = -0.45;
      const t = -y / sunDir[1];
      const z = targetR - sunDir[2] * t;
      return [0, y, z];
    };
    const bRing = ringShadowCpu(ptForR(1.28 + 0.45 * (2.34 - 1.28)), sunDir, { inner: 1.28, outer: 2.34, opacity: 1.0 });
    const cassini = ringShadowCpu(ptForR(1.28 + 0.68 * (2.34 - 1.28)), sunDir, { inner: 1.28, outer: 2.34, opacity: 1.0 });
    const unlitHemi = ringShadowCpu([0, 0.5, 0], sunDir, { inner: 1.28, outer: 2.34, opacity: 1.0 });
    expect(bRing).toBeLessThan(0.15);
    expect(cassini).toBeGreaterThan(0.75);
    expect(unlitHemi).toBe(1);
  });

  it('computes oblate planet umbra, boulder LOD reveal, and velvet Milky Way toe without NaN', () => {
    expect(oblatePlanetShadowCpu([-1.8, 0, 0], [1, 0, 0], [0, 0, 0], 1)).toBeLessThan(0.01);
    expect(oblatePlanetShadowCpu([1.8, 0, 0], [1, 0, 0], [0, 0, 0], 1)).toBe(1);
    expect(oblatePlanetShadowCpu([0, 0, 1.8], [1, 0, 0], [0, 0, 0], 1)).toBe(1);

    expect(ringBoulderReveal(2500)).toBe(0);
    expect(ringBoulderReveal(100)).toBe(1);
    expect(ringBoulderReveal(1125)).toBeCloseTo(0.5, 2);
    expect(ringBoulderReveal(Number.NaN)).toBe(0);

    expect(MILKY_WAY_VELVET_PARAMS.toeLo).toBeCloseTo(0.0062, 5);
    const dark = velvetMilkyWayGradeCpu([0.001, 0.001, 0.001], 0.88);
    const bright = velvetMilkyWayGradeCpu([0.2, 0.14, 0.09], 0.88);
    expect(dark[0]).toBeLessThan(0.0002);
    expect(bright[0]).toBeGreaterThan(bright[2]);
    expect(bright.every((v) => Number.isFinite(v))).toBe(true);
  });
});

describe('pure-TSL planet materials compile cleanly across all 8 archetypes', () => {
  it('compiles every archetype surface shader through both node builders without errors', () => {
    const geo = new THREE.SphereGeometry(1, 8, 6);
    for (const id of ['naboo', 'tatooine', 'saturn', 'hoth', 'mustafar', 'coruscant', 'kamino', 'luna']) {
      const { material, uniforms, update, disposeBlanks } = createPlanetSurfaceMaterial(id, { maxOctaves: 4, atmoSteps: 4 });
      expect(material.isNodeMaterial, id).toBe(true);
      expect(uniforms.uSunDir.value.length(), id).toBeCloseTo(1, 5);
      expect(uniforms.uAmbientIntensity.value, id).toBe(0);
      const mesh = new THREE.Mesh(geo, material);
      const frag = compileNodeMesh(mesh);
      expect(frag.length, id).toBeGreaterThan(200);
      // (a fresh material: one already built for GLSL keeps its GLSL functions)
      const wgsl = createPlanetSurfaceMaterial(id, { maxOctaves: 4, atmoSteps: 4 });
      expect(buildNodeMesh(new THREE.Mesh(geo, wgsl.material), GPU.WGSLNodeBuilder).fragmentShader.length, id).toBeGreaterThan(200);
      wgsl.material.dispose();
      wgsl.disposeBlanks();
      update({ time: 3.5, sunDir: [0, 1, 0], sunIntensity: 2.0, secondarySunIntensity: 0.4 });
      expect(uniforms.uTime.value, id).toBe(3.5);
      expect(uniforms.uSunIntensity.value, id).toBe(2.0);
      material.dispose();
      disposeBlanks();
    }
    geo.dispose();
  }, 60000);

  it('follows each map’s flipY, so images and KTX2 textures both stand north-up', () => {
    const image = new THREE.Texture();
    const ktx2 = new THREE.CompressedTexture([], 4, 4);
    expect([image.flipY, ktx2.flipY]).toEqual([true, false]);
    const planet = createPlanetSurfaceMaterial('naboo', { albedoMap: ktx2, normalMap: image });
    expect(planet.uniforms.uAlbedoFlipY.value).toBe(0);
    expect(planet.uniforms.uNormalFlipY.value).toBe(1);
    planet.update({ albedoMap: image, normalMap: ktx2 });
    expect(planet.uniforms.uAlbedoFlipY.value).toBe(1);
    expect(planet.uniforms.uNormalFlipY.value).toBe(0);
    planet.update({ albedoMap: ktx2 });
    expect(planet.uniforms.uAlbedoFlipY.value).toBe(0);
    planet.material.dispose();
    planet.disposeBlanks();
  });

  it.each([GPU.GLSLNodeBuilder, GPU.WGSLNodeBuilder])('binds each planet’s own uniforms in %p', (Builder) => {
    const geometry = new THREE.SphereGeometry(1, 8, 6);
    const terrestrial = createPlanetSurfaceMaterial({ archetype: 'terrestrial', seed: 11 }, { sunIntensity: 2 });
    const giant = createPlanetSurfaceMaterial({ archetype: 'gas_giant', seed: 22 }, { sunIntensity: 4 });
    try {
      const meshes = [terrestrial, giant].map(({ material }) => new THREE.Mesh(geometry, material));
      const builders = meshes.map((mesh) => buildNodeMesh(mesh, Builder));
      for (const [index, [own, other]] of [[terrestrial, giant], [giant, terrestrial]].entries()) {
        const { fragmentShader, uniforms } = builders[index];
        const bound = uniforms.fragment.map(({ node }) => node);
        expect(fragmentShader.length).toBeGreaterThan(200);
        for (const name of ['uSunIntensity', 'uSeed', 'uAtmoP']) {
          expect(bound).toContain(own.uniforms[name]);
          expect(bound).not.toContain(other.uniforms[name]);
        }
      }
    } finally {
      geometry.dispose();
      for (const planet of [terrestrial, giant]) {
        planet.material.dispose();
        planet.disposeBlanks();
      }
    }
  });

  it('builds and compiles cloud shell, Cassini ring, dual atmosphere, ring mist, and full planet system', () => {
    const clouds = createPlanetCloudShell('kamino', { radius: 2, segments: 6 });
    expect(compileNodeMesh(clouds.mesh).length).toBeGreaterThan(100);
    clouds.dispose();

    const ring = createCassiniRing({ planetRadius: 2, thetaSegments: 16 });
    expect(compileNodeMesh(ring.mesh).length).toBeGreaterThan(100);
    ring.dispose();

    const dual = createDualShellAtmosphere({ radius: 2, segments: 12 });
    expect(dual.group.children).toHaveLength(2);
    expect(compileNodeMesh(dual.group.children[0]).length).toBeGreaterThan(50);
    dual.dispose();

    const mist = createRingMistSlab({ innerRadius: 2.5, outerRadius: 4.5 });
    mist.setReveal(0.6);
    expect(mist.group.visible).toBe(true);
    expect(compileNodeMesh(mist.group.children[0]).length).toBeGreaterThan(50);
    mist.dispose();

    const saturn = createPhotorealPlanet('saturn', { radius: 3, segments: 8, atmoSteps: 4, useCassiniAssets: false });
    expect(saturn.ring).toBeTruthy();
    expect(saturn.ringMist).toBeTruthy();
    expect(saturn.reach).toBeGreaterThan(3 * 2.2);
    saturn.setSuns([{ dir: [1, 0.2, 0.3], color: '#fff4e4', intensity: 1.8 }]);
    const cam = new THREE.PerspectiveCamera();
    cam.position.set(5, 0, 0).applyQuaternion(saturn.ring.mesh.quaternion);
    saturn.update(1.5, cam);
    expect(saturn.ringMist.group.visible).toBe(true);
    cam.position.set(0, 20, 5);
    saturn.update(1.6, cam);
    expect(saturn.ringMist.group.visible).toBe(false);
    saturn.dispose();
  }, 20000);
});

describe('asteroidArchetypes: quantized-safe unit normalization & instanced swap', () => {
  it('normalizes offset/scaled geometry to centered unit mean radius and preserves instanced attributes', () => {
    expect(ASTEROID_ARCHETYPES_URL).toBe('/models/universe/props/asteroid-archetypes-aaa.glb');
    const raw = new THREE.BoxGeometry(4, 2, 2);
    const mat4 = new THREE.Matrix4().compose(new THREE.Vector3(10, -5, 3), new THREE.Quaternion(), new THREE.Vector3(1.5, 1.5, 1.5));
    const norm = normalizeUnitGeometry(raw, mat4, { vertexColors: true });
    expect(norm.getAttribute('color')).toBeTruthy();
    const pos = norm.getAttribute('position');
    let sum = 0;
    for (let i = 0; i < pos.count; i++) sum += Math.hypot(pos.getX(i), pos.getY(i), pos.getZ(i));
    expect(sum / pos.count).toBeCloseTo(1, 3);

    const prev = new THREE.BoxGeometry(1, 1, 1);
    const spin = new THREE.InstancedBufferAttribute(new Float32Array([0, 1, 0, 1]), 2);
    prev.setAttribute('aSpin', spin);
    const cloned = cloneWithInstancedAttributes(norm, prev);
    expect(cloned.getAttribute('aSpin')).toBe(spin);
    raw.dispose();
    norm.dispose();
    prev.dispose();
    cloned.dispose();
  });

  it('extracts LOD0/LOD1 pools from a GLTF scene and swaps into createBakedAsteroidBelt', async () => {
    const root = new THREE.Group();
    const m0 = new THREE.Mesh(new THREE.IcosahedronGeometry(2, 1));
    m0.name = 'chondrite_monolith_01_LOD0';
    const m1 = new THREE.Mesh(new THREE.IcosahedronGeometry(2, 0));
    m1.name = 'chondrite_monolith_01_LOD1';
    root.add(m0, m1);
    const pack = extractArchetypeGeometries({ scene: root });
    expect(pack.lod0).toHaveLength(1);
    expect(pack.lod1).toHaveLength(1);

    const belt = createBakedAsteroidBelt({
      count: 16,
      seed: 99,
      url: 'test://asteroids',
      loader: { loadAsync: async () => ({ scene: root }) },
    });
    expect(belt.drawCalls).toBe(1);
    await new Promise((r) => setTimeout(r, 20));
    expect(belt.mesh.geometry.attributes.position.count).toBe(pack.lod0[0].attributes.position.count);
    expect(belt.mesh.geometry.attributes.aTumble).toBeTruthy();
    belt.dispose();
  });
});

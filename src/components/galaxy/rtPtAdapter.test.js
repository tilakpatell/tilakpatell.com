import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { SHIP_CYCLES_CALIBRATION as SHARED_SHIP_CALIBRATION, collectSpaceEmitters, normalizeProbeDescriptor } from '../../lib/space/rtPtContract';
import {
  SHIELD_BEAM_COLOR,
  SHIP_CYCLES_CALIBRATION,
  SUPERLASER_COLOR,
  applyGalaxyHeroParity,
  buildGalaxyProbes,
  buildPlanetRingProbeDescriptor,
  createGalaxyRtPtAdapter,
  extractGalaxyEmitters,
  extractPlanetShineEmitters,
} from './rtPtAdapter';

const star = { position: [0, 0, 1e6], color: '#fff2dc', irradiance: 2 };
const naboo = { id: 'naboo', position: [0, 0, 0], radius: 1000, albedo: 0.3, color: '#4f86c6', nightColor: '#0a0c14', atmo: { color: '#9cc4ff', top: 1.03 } };
const ringed = { id: 'geonosis', position: [50000, 0, 0], radius: 800, ringsAt: [1.3, 2.4], rings: { tint: '#b9a27e', opacity: 0.4 } };

describe('a body as an orbital probe', () => {
  it('holds its day and night faces, its air at the limb and its sun', () => {
    const p = buildPlanetRingProbeDescriptor(naboo, star);
    expect(p).toMatchObject({ id: 'planet-naboo', kind: 'orbital', centre: [0, 0, 0], resolution: 256, refreshPolicy: 'onChange', rings: [] });
    expect(p.radius).toBeCloseTo(1030, 9);
    const [self] = p.bodies;
    expect(self).toMatchObject({ id: 'naboo', radius: 1000, albedo: 0.3, sunDir: [0, 0, 1], keyColor: '#fff2dc' });
    expect(self.limb.thickness).toBeCloseTo(30, 9);
    expect(self.dayColor).toEqual([0x4f / 255, 0x86 / 255, 0xc6 / 255]);
    expect(self.nightColor).toHaveLength(3);
  });

  it('holds its rings in metres from radii, from ringsAt, a skin’s ringsAt or rings', () => {
    const p = buildPlanetRingProbeDescriptor(ringed, null);
    expect(p.radius).toBeCloseTo(800 * 2.4, 9);
    expect(p.rings).toEqual([expect.objectContaining({ id: 'geonosis-rings', inner: 1040, outer: 1920, opacity: 0.4 })]);
    expect(p.bodies[0].sunDir).toBeNull();
    expect(buildPlanetRingProbeDescriptor({ ...naboo, skin: { ringsAt: [1.2, 2] } }).rings[0].outer).toBe(2000);
    expect(buildPlanetRingProbeDescriptor({ ...naboo, rings: { inner: 1.5, outer: 1.2 } }).rings).toEqual([]);
    for (const bad of [null, { position: [0, 0, 0] }, { position: [0, NaN, 0], radius: 1 }]) expect(buildPlanetRingProbeDescriptor(bad)).toBeNull();
  });
});

describe('planet-shine on a hull in orbit', () => {
  it('falls with the square of the distance and with the phase, and nothing from the night side', () => {
    const [near] = extractPlanetShineEmitters([naboo], star, [0, 0, 2000]);
    const [far] = extractPlanetShineEmitters([naboo], star, [0, 0, 4000]);
    expect(near).toMatchObject({ kind: 'planetShine', id: 'shine-naboo', normal: [0, 0, 1], position: [0, 0, 1000] });
    expect(near.intensity).toBeCloseTo((2 / 3) * 0.3 * 2 * 0.25, 9);
    expect(far.intensity / near.intensity).toBeCloseTo(0.25, 9);
    expect(extractPlanetShineEmitters([naboo], star, [2000, 0, 0])[0].phase).toBeCloseTo(1 / Math.PI, 9);
    expect(extractPlanetShineEmitters([naboo], star, [0, 0, -2000])).toEqual([]);
    expect(extractPlanetShineEmitters()).toEqual([]);
  });
});

describe('the galaxy’s lights', () => {
  const ships = [
    { id: 'isd', kind: 'destroyer', position: [0, 0, 3000], forward: [1, 0, 0], length: 1600 },
    { id: 'n1a', kind: 'n1', position: [0, 0, 2500], throttle: 0 },
    { id: 'sep', kind: 'lucrehulk', position: [0, 0, 9000], faction: 'separatist' },
  ];

  it('lights the nearest capital hull with planet-shine, glows engines by side, and makes bolts and turbolasers', () => {
    const list = collectSpaceEmitters(extractGalaxyEmitters({
      bodies: [naboo], star, ships,
      bolts: [{ id: 'g', start: [0, 0, 0], end: [0, 0, 3], faction: 'imperial' }, { id: 'tl', start: [0, 0, 0], end: [0, 0, 60], turbolaser: true, faction: 'republic' }],
    }));
    const shine = list.find((e) => e.kind === 'planetShine');
    expect(shine.intensity).toBeCloseTo((2 / 3) * 0.3 * 2 * (1000 / 3000) ** 2, 9);
    expect(list.find((e) => e.id === 'isd-engines')).toMatchObject({ position: [-800, 0, 3000], normal: [-1, -0, -0], radius: 48 });
    const n1 = list.find((e) => e.id === 'n1a-engines');
    expect(n1.color).toEqual([1, 0xd6 / 255, 0x99 / 255]);
    expect(n1.intensity).toBeCloseTo(6 * 0.2, 9);
    expect(list.find((e) => e.id === 'sep-engines').color).toEqual([1, 0x8a / 255, 0x3c / 255]);
    expect(list.find((e) => e.id === 'g').color).toEqual([0x4d / 255, 1, 0x6a / 255]);
    expect(list.find((e) => e.id === 'tl')).toMatchObject({ radius: 0.6, intensity: 30 });
  });

  it('falls back on the reference with no capital in orbit', () => {
    const [shine] = extractGalaxyEmitters({ bodies: [naboo], star, reference: [0, 0, 1500] });
    expect(shine.intensity).toBeCloseTo((2 / 3) * 0.3 * 2 * (1000 / 1500) ** 2, 9);
  });

  it('adds Endor’s shield beam, and the superlaser’s lens charging, then its beam firing first of all', () => {
    const charging = collectSpaceEmitters(extractGalaxyEmitters({ deathStar: { shieldBeam: { start: [0, -5000, 0], end: [0, 0, 0] }, superlaser: { focus: [0, 0, 900] } } }));
    expect(charging.map((e) => e.id).sort()).toEqual(['ds2-shield-beam', 'ds2-superlaser-lens']);
    expect(charging.find((e) => e.id === 'ds2-shield-beam')).toMatchObject({ shape: 'segment', length: 5000 });
    expect(charging.find((e) => e.id === 'ds2-superlaser-lens')).toMatchObject({ shape: 'sphere', intensity: 4 });
    const firing = collectSpaceEmitters(extractGalaxyEmitters({ ships, deathStar: { superlaser: { focus: [0, 0, 900], beamEnd: [0, 0, 90000], firing: true } } }));
    expect(firing.slice(0, 2).map((e) => e.id)).toEqual(['ds2-superlaser-beam', 'ds2-superlaser-lens']);
    expect(firing[0].color).toEqual([0x4a / 255, 1, 0x68 / 255]);
    expect(SUPERLASER_COLOR).toBe('#4aff68');
    expect(SHIELD_BEAM_COLOR).toMatch(/^#[0-9a-f]{6}$/);
    expect(extractGalaxyEmitters({ deathStar: { superlaser: { focus: [0, 0, 1], firing: true } } }).map((e) => e.id)).toEqual(['ds2-superlaser-lens']);
  });
});

describe('the galaxy’s probes', () => {
  it('gives each body a probe in orbit, and the sky to the horizon on a surface', () => {
    expect(buildGalaxyProbes({ bodies: [naboo, ringed, { id: 'x' }], star }).map((p) => p.id)).toEqual(['planet-naboo', 'planet-geonosis']);
    const [sky] = buildGalaxyProbes({ view: 'surface', planetId: 'naboo', surface: { at: [0, 0, 0], planetRadius: 6.371e6, eye: 1.7 } });
    expect(sky).toMatchObject({ id: 'surface-naboo', kind: 'orbital', refreshPolicy: 'onRest' });
    expect(sky.radius).toBeCloseTo(Math.sqrt(2 * 6.371e6 * 1.7 + 1.7 * 1.7), 6);
    expect(sky.radius / 1000).toBeCloseTo(4.65, 2);
    expect(buildGalaxyProbes({ view: 'surface' })).toEqual([]);
    for (const p of buildGalaxyProbes({ bodies: [naboo, ringed], star })) expect(normalizeProbeDescriptor(p)).toEqual(p);
  });
});

describe('hero parity in the galaxy', () => {
  const figure = (names) => {
    const root = new THREE.Group();
    const mats = names.map((name) => new THREE.MeshPhysicalMaterial({ name, map: new THREE.Texture() }));
    for (const m of mats) root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m));
    return { root, mats };
  };

  it('gives Vader gloss-black armour and a wool cape, and Naboo’s hulls their chrome', () => {
    const vader = figure(['helmet', 'cape']);
    expect(applyGalaxyHeroParity(vader.root, { isVader: true })).toMatchObject({ hero: { preset: 'vader', updated: 2 }, smoothed: 2, anisotropic: 2 });
    expect(vader.mats[0]).toMatchObject({ clearcoat: 0.95, clearcoatRoughness: 0.06 });
    expect(vader.mats[1].sheen).toBe(0.45);
    const cruiser = figure(['hull']);
    expect(applyGalaxyHeroParity(cruiser.root, { shipKind: 'naboocruiser' }).hero.preset).toBe('nabooChrome');
    expect(cruiser.mats[0].metalness).toBe(1);
    expect(applyGalaxyHeroParity(figure(['hull']).root, { shipKind: 'destroyer' }).hero).toBeNull();
  });

  it('lends the contract’s gal_108_v3 ship calibration, the same object the universe map lends', () => {
    expect(SHIP_CYCLES_CALIBRATION).toBe(SHARED_SHIP_CALIBRATION);
    expect(SHIP_CYCLES_CALIBRATION.nabooChrome).toMatchObject({ clearcoat: 0, chromeRoughness: [0.032, 0.062] });
    expect(SHIP_CYCLES_CALIBRATION.isdIonEngine.bloom.threshold).toBe(4);
  });
});

describe('the galaxy adapter', () => {
  it('opens a /galaxy session for an orbit or a surface, never throwing without WebGPU', async () => {
    const reflections = { available: true, render: vi.fn(() => true), bake: vi.fn(), setProbes: vi.fn() };
    const orbit = createGalaxyRtPtAdapter({ camera: new THREE.PerspectiveCamera(), planetId: 'endor', deps: { createHybridReflections: () => reflections } });
    expect(await orbit.init()).toMatchObject({ route: '/galaxy/*', allowed: true, tier: 'tier1', reflections: { source: 'deps' } });
    expect(orbit).toMatchObject({ planetId: 'endor', view: 'orbit' });
    expect(orbit.updateSceneState({ bodies: [naboo], star, reference: [0, 0, 2000] })).toMatchObject({ emitterCount: 1, probeCount: 1 });
    expect(reflections.setProbes.mock.lastCall[0][0].id).toBe('planet-naboo');
    expect(orbit.step({ nowMs: 0 }).hybridReflectionsRendered).toBe(true);
    const surface = createGalaxyRtPtAdapter({ view: 'surface', search: '?pt=live', deps: { importer: async () => ({}) } });
    const d = await surface.init();
    expect(d.pathTracer.available).toBe(false);
    expect(surface.updateSceneState({ surface: { at: [0, 0, 0] } }).probes[0].id).toBe('surface-naboo');
    expect(surface.step({ nowMs: 0 })).toMatchObject({ tier: 'tier2', renderedPathTraced: false, yieldedToTier1: true });
  });
});

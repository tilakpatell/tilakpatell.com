import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { SHIP_CYCLES_CALIBRATION as SHARED_SHIP_CALIBRATION, collectSpaceEmitters, normalizeProbeDescriptor } from '../../lib/space/rtPtContract';
import {
  CAPITAL_ENGINE_PALETTES,
  NABOO_CHROME_SHIPS,
  SHIP_CYCLES_CALIBRATION,
  STAR_DESTROYER_RT_PT_HOOK_NOTE,
  STAR_DESTROYER_ZONES,
  STAR_DESTROYER_ZONE_PROBES,
  UNIVERSE_SHIP_CLASSES,
  applyUniverseShipParity,
  buildUniverseProbes,
  createStarDestroyerRtPtBridge,
  createUniverseRtPtAdapter,
  extractUniverseEmitters,
  saberEmitter,
} from './rtPtAdapter';

const star = { position: [100000, 0, 0], color: '#fff4e0', irradiance: 3, radius: 600 };
const naboo = { id: 'naboo', position: [0, 0, 0], radius: 1000, albedo: 0.32, color: '#5f8fc8', rings: { inner: 1.4, outer: 2.2, tint: '#c8b89a' } };
const fleet = [
  { id: 'isd1', kind: 'destroyer', position: [3000, 0, 0], forward: [0, 0, 1], throttle: 0.5 },
  { id: 'mc', kind: 'moncal', position: [3500, 0, 0], faction: 'rebel' },
  { id: 'red5', kind: 'xwing', position: [3100, 0, 50] },
  { id: 'tie1', kind: 'tie', position: [3100, 0, 60], engines: [{ position: [3100, 0, 57] }, { position: [3101, 0, 57] }] },
  { id: 'queen', kind: 'nubian', position: [2900, 0, 0] },
  { id: 'lost', kind: 'n1', position: [NaN, 0, 0] },
];

describe('what lights a hull on the map', () => {
  it('names the Naboo chrome hulls and the fleets’ engine colours', () => {
    expect(NABOO_CHROME_SHIPS).toEqual(['n1', 'nubian', 'naboocruiser']);
    expect(CAPITAL_ENGINE_PALETTES).toEqual({ imperial: '#7cc8ff', rebel: '#ff9b4a', naboo: '#ffd699', republic: '#88c8ff' });
    for (const id of ['n1', 'nubian', 'naboocruiser', 'destroyer', 'executor', 'moncal', 'xwing', 'tie']) expect(UNIVERSE_SHIP_CLASSES[id].length).toBeGreaterThan(0);
  });

  it('glows each placed hull’s engines in its fleet’s colour, brighter at full throttle', () => {
    const raw = extractUniverseEmitters({ ships: fleet });
    const list = collectSpaceEmitters(raw);
    const isd = list.find((e) => e.id === 'isd1-engines');
    expect(isd).toMatchObject({ kind: 'engineBell', shape: 'disc', radius: 52, normal: [-0, -0, -1], position: [3000, 0, -800] });
    expect(isd.intensity).toBeCloseTo(24 * (0.2 + 0.8 * 0.5), 9);
    expect(list.find((e) => e.id === 'mc-engines').color).toEqual([1, 0x9b / 255, 0x4a / 255]);
    expect(list.find((e) => e.id === 'queen-engines').color).toEqual([1, 0xd6 / 255, 0x99 / 255]);
    expect(list.filter((e) => e.id.startsWith('tie1-engine-'))).toHaveLength(2);
    expect(list.some((e) => e.id.startsWith('lost'))).toBe(false);
    expect(extractUniverseEmitters({ ships: [{ id: 'v', kind: 'venator', faction: 'republic', position: [0, 0, 0], capital: true }] })[0].color).toBe('#88c8ff');
  });

  it('makes a bolt a segment in its side’s colour and a lit blade a capsule with a white-hot core', () => {
    const list = collectSpaceEmitters(extractUniverseEmitters({
      bolts: [{ id: 'b1', start: [0, 0, 0], end: [0, 0, 4], faction: 'rebel' }, { id: 'tl', start: [0, 0, 0], end: [0, 0, 40], heavy: true }],
      sabers: [{ id: 'luke', start: [0, 1, 0], direction: [0, 1, 0], length: 0.9, color: 'green' }, { id: 'off', start: [0, 0, 0], end: [0, 1, 0], lit: false }],
    }));
    expect(list.find((e) => e.id === 'b1')).toMatchObject({ shape: 'segment', radius: 0.04, color: [1, 0x3b / 255, 0x2f / 255] });
    expect(list.find((e) => e.id === 'tl')).toMatchObject({ radius: 0.6, intensity: 30 });
    const blade = list.find((e) => e.id === 'luke');
    expect(blade).toMatchObject({ shape: 'capsule', end: [0, 1.9, 0] });
    expect(blade.core).toEqual([0xf2 / 255, 1, 0xf4 / 255]);
    expect(list.some((e) => e.id === 'off')).toBe(false);
    expect(saberEmitter({ start: [0, 0, 0], end: [0, 1, 0], color: 'crimson' }).core).toBe('#fff0ee');
  });

  it('throws a planet’s day-side light on the nearest capital hull within reach, not on a far one', () => {
    const list = extractUniverseEmitters({ ships: fleet, planets: [naboo, { id: 'far', position: [9e7, 0, 0], radius: 10 }], star });
    const shine = list.filter((e) => e.kind === 'planetShine');
    expect(shine.map((e) => e.id)).toEqual(['shine-naboo']);
    expect(shine[0].normal).toEqual([1, 0, 0]);
    expect(shine[0].intensity).toBeCloseTo((2 / 3) * 0.32 * 3 * (1000 / 3000) ** 2, 9);
    expect(extractUniverseEmitters({ ships: [{ id: 'a', kind: 'xwing', position: [2000, 0, 0] }], planets: [naboo], star }).some((e) => e.kind === 'planetShine')).toBe(true);
    expect(extractUniverseEmitters({})).toEqual([]);
  });
});

describe('what a hull reflects', () => {
  it('gives each Naboo chrome hull an orbital probe of the planets, rings and star, and capital ships near the camera one each', () => {
    const probes = buildUniverseProbes({ ships: fleet, planets: [naboo], star, reference: [3000, 0, 0] }).map(normalizeProbeDescriptor);
    expect(probes.map((p) => p.id)).toEqual(['chrome-queen', 'fleet-isd1', 'fleet-mc']);
    const chrome = probes[0];
    expect(chrome).toMatchObject({ kind: 'orbital', centre: [2900, 0, 0], radius: 47 * 0.75, resolution: 256 });
    expect(chrome.bodies.map((b) => b.id)).toEqual(['naboo', 'star']);
    expect(chrome.bodies[1]).toMatchObject({ emissive: true, radius: 600 });
    expect(chrome.rings).toEqual([expect.objectContaining({ id: 'naboo-rings', inner: 1400, outer: 2200 })]);
    expect(probes[1].resolution).toBe(128);
  });

  it('keeps the nearest four of each, and none with no ships', () => {
    const many = Array.from({ length: 7 }, (_, i) => ({ id: `n${i}`, kind: 'n1', position: [i * 100, 0, 0] }));
    expect(buildUniverseProbes({ ships: many, reference: [650, 0, 0] }).map((p) => p.id)).toEqual(['chrome-n6', 'chrome-n5', 'chrome-n4', 'chrome-n3']);
    expect(buildUniverseProbes()).toEqual([]);
  });
});

describe('ship parity', () => {
  const ship = (name) => {
    const tex = new THREE.Texture();
    const root = new THREE.Group();
    const mat = new THREE.MeshPhysicalMaterial({ name, map: tex });
    root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 2), mat));
    return { root, mat, tex };
  };

  it('mirrors Naboo’s chrome and leaves a capital’s paint, smoothing and sharpening both', () => {
    const n1 = ship('hull');
    expect(applyUniverseShipParity(n1.root, 'n1')).toMatchObject({ hero: { preset: 'nabooChrome', updated: 1 }, smoothed: 1, anisotropic: 1 });
    expect(n1.mat).toMatchObject({ metalness: 1, roughness: 0.035 });
    const isd = ship('hull');
    const before = isd.mat.metalness;
    expect(applyUniverseShipParity(isd.root, 'destroyer')).toMatchObject({ hero: null, smoothed: 1, anisotropic: 1 });
    expect(isd.mat.metalness).toBe(before);
    expect(isd.tex.anisotropy).toBe(16);
  });

  it('lends the contract’s gal_108_v3 ship calibration, one object for both maps', () => {
    expect(SHIP_CYCLES_CALIBRATION).toBe(SHARED_SHIP_CALIBRATION);
    expect(SHIP_CYCLES_CALIBRATION.isdHull).toMatchObject({ metalness: 0.04, minRoughness: 0.72 });
  });
});

describe('the Star Destroyer bridge', () => {
  const zones = {
    bridge: { centre: [0, 3, -40], half: [12, 3, 8], holoActive: true, holoAt: [0, 1, -40], strips: [{ id: 'port', start: [-10, 5.9, -46], end: [10, 5.9, -46], width: 0.3 }, { start: [-4, 0.2, -36], end: [4, 0.2, -36] }] },
    hangar: { centre: [0, 15, 200], half: [60, 15, 90], banks: [{ id: 'tie-1', position: [0, 29.5, 180] }] },
    ventralBay: { centre: [0, -20, 0], half: [80, 20, 120], eye: 3, bayLights: [{ id: 'louvre-1', position: [0, -1, 0] }], magField: { position: [0, -40, 0], size: [150, 220] } },
  };

  it('plugs the bridge, the hangar and the ventral bay in, each zone a box-projected probe and its own lights', () => {
    expect(STAR_DESTROYER_RT_PT_HOOK_NOTE).toMatch(/agy\/photoreal-bay-launch.*outside\.js, tour\.js/);
    expect(STAR_DESTROYER_RT_PT_HOOK_NOTE).toMatch(/bridge.*hangar.*ventralBay.*#5ab4ff.*bayLights.*magField.*probes\(\).*extraProbes/s);
    expect(STAR_DESTROYER_ZONES).toEqual(['bridge', 'hangar', 'ventralBay']);
    const sd = createStarDestroyerRtPtBridge(zones);
    expect(sd.zones).toBe(STAR_DESTROYER_ZONES);
    const lights = collectSpaceEmitters(sd.emitters());
    expect(lights.map((e) => e.id).sort()).toEqual(['sd-bay-louvre-1', 'sd-bay-magfield', 'sd-bridge-strip-1', 'sd-bridge-strip-port', 'sd-hangar-tie-1', 'sd-holo']);
    const by = (id) => lights.find((e) => e.id === id);
    expect(by('sd-holo')).toMatchObject({ shape: 'rect', color: [0x5a / 255, 0xb4 / 255, 1], position: [0, 1, -40] });
    expect(by('sd-bridge-strip-port')).toMatchObject({ shape: 'segment', length: 20, radius: 0.15 });
    expect(by('sd-hangar-tie-1')).toMatchObject({ shape: 'rect', size: [3, 18], normal: [0, -1, 0], intensity: 10 });
    expect(by('sd-bay-louvre-1')).toMatchObject({ size: [2, 12], intensity: 8 });
    expect(by('sd-bay-magfield')).toMatchObject({ size: [150, 220], normal: [0, 1, 0], color: [0x62 / 255, 0xd0 / 255, 1] });
    const probes = sd.probes();
    expect(probes.map((p) => [p.id, p.zone])).toEqual([['sd-bridge', 'bridge'], ['sd-hangar', 'hangar'], ['sd-ventralBay', 'ventralBay']]);
    expect(probes[0]).toMatchObject({ kind: 'box', centre: [0, 3, -40], half: [12, 3, 8], eye: [0, 1.7, -40], resolution: 256, refreshPolicy: 'onChange' });
    expect(probes[1].refreshPolicy).toBe(STAR_DESTROYER_ZONE_PROBES.hangar.refreshPolicy);
    expect(probes[2].eye).toEqual([0, -37, 0]);
    for (const p of probes) expect(normalizeProbeDescriptor(p)).toEqual(p);
    const decorated = sd.decorate({ extraEmitters: [{ kind: 'engineBell' }], extraProbes: [{ id: 'x' }] });
    expect([decorated.extraEmitters.length, decorated.extraProbes.length]).toEqual([7, 4]);
    expect(buildUniverseProbes(decorated).map((p) => p.id)).toEqual(['x', 'sd-bridge', 'sd-hangar', 'sd-ventralBay']);
    sd.setZone('ventralBay', { magField: { ...zones.ventralBay.magField, active: false } });
    sd.setZone('hangar', { half: [0, 1, 1] });
    sd.setZone('engine room', { centre: [0, 0, 0], half: [1, 1, 1] });
    expect(sd.emitters().some((e) => e.id === 'sd-bay-magfield')).toBe(false);
    expect(sd.probes().map((p) => p.zone)).toEqual(['bridge', 'ventralBay']);
  });

  it('still takes the bay’s light banks and the hologram as flat options, and touches no Star Destroyer file', () => {
    const bridge = createStarDestroyerRtPtBridge({ bayLights: [{ id: 'row1', position: [0, 40, 0] }, { position: [0, 40, 20], color: '#ffffff', intensity: 12 }], holoActive: true });
    expect(bridge.emitters().map((e) => e.id)).toEqual(['sd-bay-row1', 'sd-bay-1']);
    bridge.setHoloActive(true, [0, 1, 0]);
    expect(collectSpaceEmitters(bridge.emitters()).map((e) => e.id)).toContain('sd-holo');
    bridge.setHoloActive(false);
    bridge.setBayLights([]);
    expect(bridge.emitters()).toEqual([]);
    expect(bridge.decorate({ extraEmitters: [{ kind: 'engineBell' }] })).toMatchObject({ extraEmitters: [{ kind: 'engineBell' }], extraProbes: [] });
    expect(bridge.probes()).toEqual([]);
    expect(bridge.feed({})).toBeNull();
  });
});

describe('the universe adapter', () => {
  it('opens a /universe session that takes the bridge’s lights with the map’s and binds Wave 1 through gfx', async () => {
    const reflections = { available: true, render: vi.fn(() => true), bake: vi.fn(), setProbes: vi.fn() };
    const tracer = { enabled: true, mode: 'live', renderFrame: vi.fn(() => true), setEmitters: vi.fn() };
    const gfx = { attachHybridReflections: vi.fn(() => reflections), attachPathTracer: vi.fn(() => tracer) };
    const camera = new THREE.PerspectiveCamera();
    const adapter = createUniverseRtPtAdapter({ camera, gfx, search: '?pt=live' });
    const d = await adapter.init();
    expect(d).toMatchObject({ route: '/universe', allowed: true, tier: 'tier2', pathTracer: { source: 'gfx' }, reflections: { source: 'gfx' } });
    const bridge = adapter.bridgeStarDestroyer({ bayLights: [{ id: 'a', position: [0, 40, 0] }] });
    expect(bridge.feed({ ships: fleet, planets: [naboo], star, reference: [3000, 0, 0] })).toMatchObject({ probeCount: 3 });
    expect(tracer.setEmitters.mock.lastCall[0].map((e) => e.id)).toContain('sd-bay-a');
    bridge.setZone('bridge', { centre: [0, 3, 0], half: [10, 3, 6] });
    expect(bridge.feed({ ships: fleet, planets: [naboo], star, reference: [3000, 0, 0] })).toMatchObject({ probeCount: 4 });
    expect(reflections.setProbes.mock.lastCall[0].at(-1)).toMatchObject({ id: 'sd-bridge', zone: 'bridge', kind: 'box' });
    expect(adapter.step({ nowMs: 0 })).toMatchObject({ tier: 'tier2', renderedPathTraced: true });
    expect(adapter.applyShipParity(null, 'n1').hero).toBeNull();
    adapter.dispose();
  });
});

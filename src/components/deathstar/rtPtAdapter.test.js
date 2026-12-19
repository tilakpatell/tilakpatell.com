import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { collectSpaceEmitters, wave1Parity } from '../../lib/space/rtPtContract';
import {
  DEATHSTAR_ROOM_PROBES,
  FIGHTER_ENGINES,
  SUPERLASER_COLOR,
  VADER_CYCLES_CALIBRATION,
  VADER_SABER_EMITTER_PRESET,
  applyVaderAndFloorParity,
  buildDeathStarRoomProbe,
  createDeathStarRtPtAdapter,
  extractDeathStarEmitters,
  roomLightStrips,
} from './rtPtAdapter';

const corridor = { id: 'c1', kind: 'corridor', box: { x0: -10, x1: 10, z0: -1.5, z1: 1.5 }, y: 0, h: 3 };
const hangar = { id: 'bay', kind: 'hangar', box: { x0: 0, x1: 40, z0: 0, z1: 80 }, y: -2, h: 18 };

describe('Vader’s blade and the room templates', () => {
  it('holds gal_108_v3’s calibration of Vader’s scene, frozen through', () => {
    expect(VADER_CYCLES_CALIBRATION).toEqual({
      domeEnv: { range: [0.22, 0.26], intensity: 0.24 },
      helmet: { clearcoat: 0.55, roughness: 0.085, specularIntensity: 0.65, envMapIntensity: 0.45 },
      body: { clearcoat: 0.5, roughness: 0.12, specularIntensity: 0.6, envMapIntensity: 0.42 },
      floor: { clearcoat: 0, roughness: 0.44, specularIntensity: 0.32, envMapIntensity: 0.2 },
      plasma: { color: [1, 0.004, 0.002], core: 20, aura: 11.5 },
      saberLights: { color: [1, 0.005, 0.002], power: 20 },
      bloom: { strength: 0.14, radius: 0.2, threshold: 2.2, saturation: 1.35 },
    });
    expect([VADER_CYCLES_CALIBRATION, VADER_CYCLES_CALIBRATION.floor, VADER_CYCLES_CALIBRATION.domeEnv.range, VADER_CYCLES_CALIBRATION.saberLights.color].every(Object.isFrozen)).toBe(true);
  });

  it('makes Vader’s blade a deep-crimson plasma capsule with a white-hot core, ahead of every other light', () => {
    expect(VADER_SABER_EMITTER_PRESET).toMatchObject({ kind: 'lightsaber', color: '#ff1a1a', core: '#fff0ee', linearColor: [1, 0.005, 0.002], length: 1.05, power: 20, intensity: 20 });
    expect(Object.isFrozen(VADER_SABER_EMITTER_PRESET) && Object.isFrozen(VADER_SABER_EMITTER_PRESET.linearColor)).toBe(true);
    const list = collectSpaceEmitters(extractDeathStarEmitters({
      sabers: [{ who: 'vader', start: [0, 1, 0], direction: [1, 0, 0] }, { id: 'luke', start: [2, 1, 0], end: [2, 2, 0], color: 'green' }],
      superlaser: { focus: [0, 0, 0], firing: true }, rooms: [hangar], bolts: [{ start: [0, 0, 0], end: [0, 0, 2] }],
    }));
    expect(list[0]).toMatchObject({ id: 'vader-saber', shape: 'capsule', end: [1.05, 1, 0], priority: 100, color: [1, 0x1a / 255, 0x1a / 255], core: [1, 0xf0 / 255, 0xee / 255] });
    expect(list.find((e) => e.id === 'luke').color).toEqual([0x36 / 255, 1, 0x5a / 255]);
    expect(list.some((e) => e.kind === 'superlaser')).toBe(false);
    expect(list.find((e) => e.kind === 'blasterBolt').color).toEqual([1, 0x2a / 255, 0x1a / 255]);
  });

  it('keeps Vader’s red whatever colour the duel gives, and leaves an unlit blade out', () => {
    const [blade] = extractDeathStarEmitters({ sabers: [{ who: 'vader', color: 'blue', start: [0, 0, 0], end: [0, 1, 0] }] });
    expect(blade.color).toBe('#ff1a1a');
    expect(collectSpaceEmitters(extractDeathStarEmitters({ sabers: [{ vader: true, lit: false, start: [0, 0, 0], end: [0, 1, 0] }] }))).toEqual([]);
  });

  it('has a template for each kind of room', () => {
    expect(Object.keys(DEATHSTAR_ROOM_PROBES)).toEqual(['corridor', 'hangar', 'control', 'detention', 'throne', 'shaft']);
    for (const t of Object.values(DEATHSTAR_ROOM_PROBES)) {
      expect(Math.log2(t.resolution) % 1).toBe(0);
      expect(t.strips.rows).toBeGreaterThan(0);
    }
  });
});

describe('a room’s probe and its light strips', () => {
  it('boxes a room as the deck’s probeBox does, its eye a height up from the floor', () => {
    expect(buildDeathStarRoomProbe(corridor)).toEqual({ id: 'room-c1', kind: 'box', centre: [0, 1.5, 0], half: [10, 1.5, 1.5], eye: [0, 1.5, 0], resolution: 128, refreshPolicy: 'once' });
    expect(buildDeathStarRoomProbe(hangar)).toMatchObject({ centre: [20, 7, 40], half: [20, 9, 40], eye: [20, 1, 40], resolution: 256 });
    expect(buildDeathStarRoomProbe({ id: 'x', kind: 'vault', box: { x0: 0, x1: 2, z0: 0, z1: 2 } })).toMatchObject({ half: [1, 1.25, 1], resolution: 128 });
    for (const bad of [null, { id: 'n' }, { box: { x0: 0, x1: NaN, z0: 0, z1: 1 } }, { box: { x0: 2, x1: 0, z0: 0, z1: 1 } }]) expect(buildDeathStarRoomProbe(bad)).toBeNull();
  });

  it('runs its strips along the long side under the ceiling, spread across the short one', () => {
    const [strip] = roomLightStrips(corridor);
    expect(strip).toMatchObject({ kind: 'corridorLight', id: 'c1-strip-0', start: [-9, 2.98, 0], end: [9, 2.98, 0], radius: 0.15 });
    const bay = collectSpaceEmitters(roomLightStrips(hangar));
    expect(bay).toHaveLength(4);
    expect(bay.every((e) => e.shape === 'segment' && e.start[0] === e.end[0] && e.length === 72)).toBe(true);
    expect(bay.map((e) => e.start[0]).sort((a, b) => a - b)).toEqual([5, 15, 25, 35]);
    expect(roomLightStrips({ box: { x0: 0, x1: 0, z0: 0, z1: 1 } })).toEqual([]);
  });

  it('adds the wall grids', () => {
    const [grid] = collectSpaceEmitters(extractDeathStarEmitters({ wallGrids: [{ id: 'g', position: [0, 1.5, -1.5], normal: [0, 0, 1] }] }));
    expect(grid).toMatchObject({ shape: 'rect', size: [1.2, 0.8], normal: [0, 0, 1] });
  });
});

describe('outside and in the trench', () => {
  it('lights the superlaser’s lens, its beam when it fires, the turbolasers and the fighters’ engines', () => {
    const list = collectSpaceEmitters(extractDeathStarEmitters({
      area: 'trench', superlaser: { focus: [0, 0, 0], beamEnd: [0, 0, 1e5], firing: true }, sabers: [{ who: 'vader', start: [0, 0, 0], end: [0, 1, 0] }],
      bolts: [{ id: 'tl', start: [0, 0, 0], end: [0, 0, 30], turbolaser: true }, { id: 'x', start: [0, 0, 0], end: [0, 0, 3], color: '#ff2020' }],
      ships: [{ id: 'red5', kind: 'xwing', position: [0, 0, 0], engines: [1, 2, 3, 4].map((i) => ({ position: [i, 0, -6] })) }, { id: 'vader', kind: 'tie', position: [0, 0, 20], forward: [0, 0, -1] }, { id: 'y', kind: 'ywing', position: [0, 0, 0] }],
    }));
    expect(list.slice(0, 2).map((e) => e.id)).toEqual(['superlaser-beam', 'superlaser-lens']);
    expect(list[0].color).toEqual([0x4a / 255, 1, 0x68 / 255]);
    expect(SUPERLASER_COLOR).toBe('#4aff68');
    expect(list.find((e) => e.id === 'tl')).toMatchObject({ color: [0x5a / 255, 1, 0x5a / 255], radius: 0.5 });
    expect(list.filter((e) => e.id.startsWith('red5-engine-'))).toHaveLength(4);
    expect(list.find((e) => e.id === 'red5-engine-0')).toMatchObject({ color: [1, 0x5a / 255, 0x36 / 255], radius: FIGHTER_ENGINES.xwing.bell / 2 });
    expect(list.find((e) => e.id === 'vader-engine-0')).toMatchObject({ color: [0x9b / 255, 0xe0 / 255, 1], position: [0, 0, 23.6], normal: [-0, -0, 1] });
    expect(list.some((e) => e.kind === 'lightsaber' || e.id.startsWith('y-'))).toBe(false);
    expect(extractDeathStarEmitters({ area: 'exterior', superlaser: { focus: [0, 0, 0] } })).toEqual([expect.objectContaining({ id: 'superlaser-lens', intensity: 4 })]);
  });
});

describe('Vader’s armour and the polished decks', () => {
  const root = (...names) => {
    const g = new THREE.Group();
    const mats = names.map((name) => new THREE.MeshPhysicalMaterial({ name, roughness: 0.4, clearcoat: 0.8, map: new THREE.Texture() }));
    for (const m of mats) g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m));
    return { g, mats };
  };
  const matte = { clearcoat: 0, roughness: 0.44, specularIntensity: 0.32, envMapIntensity: 0.2 };

  it('gives the armour its clearcoat, the cape its sheen, and the floor and only the corridor’s floor gal_108_v3’s matte deck', () => {
    const vader = root('helmet', 'cape', 'blade');
    const floor = root('panel');
    const corridorKit = root('wall', 'deck');
    const r = applyVaderAndFloorParity({ vaderRoot: vader.g, floorRoot: floor.g, corridorRoot: corridorKit.g });
    expect(vader.mats[0]).toMatchObject({ clearcoat: 0.95, clearcoatRoughness: 0.06 });
    expect(vader.mats[1]).toMatchObject({ sheen: 0.45, roughness: 0.9 });
    expect(vader.mats[2].clearcoat).toBe(0.8);
    expect(r.vader).toMatchObject({ hero: { preset: 'vader', updated: 2 }, smoothed: 3, anisotropic: 3 });
    expect(floor.mats[0]).toMatchObject(matte);
    expect(r).toMatchObject({ floor: { calibrated: 1, polished: 0, smoothed: 1 }, corridor: { calibrated: 1, polished: 0 } });
    expect(corridorKit.mats[0]).toMatchObject({ roughness: 0.4, clearcoat: 0.8 });
    expect(corridorKit.mats[1]).toMatchObject(matte);
    const standard = new THREE.MeshStandardMaterial({ name: 'deck', roughness: 0.1 });
    const plain = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), standard));
    expect(applyVaderAndFloorParity({ floorRoot: plain }).floor.calibrated).toBe(1);
    expect(standard).toMatchObject({ roughness: 0.44, envMapIntensity: 0.2 });
    expect('clearcoat' in standard || 'specularIntensity' in standard).toBe(false);
    expect(applyVaderAndFloorParity()).toMatchObject({ vader: { hero: null }, floor: { polished: 0, calibrated: 0 } });
  });

  it('keeps the older near-mirror polish when not calibrated', () => {
    const floor = root('panel');
    const corridorKit = root('wall', 'deck');
    const r = applyVaderAndFloorParity({ floorRoot: floor.g, corridorRoot: corridorKit.g, calibrated: false });
    expect(floor.mats[0]).toMatchObject({ roughness: 0.12, envMapIntensity: 1.35, clearcoat: 0.8 });
    expect(r.corridor).toMatchObject({ polished: 1, calibrated: 0 });
    expect(corridorKit.mats.map((m) => m.roughness)).toEqual([0.4, 0.12]);
  });
});

describe('the Death Star adapter', () => {
  // Wave 1's createSaberAreaLights(parent, { mid, axis, length, color, power }): four lights, added to parent
  const fakeSaberAreaLights = () => vi.fn((parent) => Array.from({ length: 4 }, () => {
    const light = Object.assign(new THREE.Object3D(), { dispose: vi.fn() });
    parent?.add?.(light);
    return light;
  }));
  const vaderBlade = { who: 'vader', start: [0, 1, 0], end: [0, 2, 0] };

  it('opens /deathstar/inside with a probe a room, Vader’s blade first, and Wave 1’s saber area lights when they exist', async () => {
    const createSaberAreaLights = fakeSaberAreaLights();
    const ensureRectAreaLightLTC = vi.fn(async () => true);
    const tracer = { enabled: true, mode: 'settle', renderFrame: vi.fn(() => true), setEmitters: vi.fn(), dispose: vi.fn() };
    const createLivePathTracer = vi.fn(() => tracer);
    const [camera, scene] = [new THREE.PerspectiveCamera(), new THREE.Scene()];
    const ds = createDeathStarRtPtAdapter({ camera, scene, search: '?pt=settle', deps: { createLivePathTracer, createSaberAreaLights, ensureRectAreaLightLTC, rest: { restDelayMs: 50 } } });
    const d = await ds.init();
    expect(d).toMatchObject({ route: '/deathstar/inside', allowed: true, tier: 'tier3', wave1: { createSaberAreaLights: true, ensureRectAreaLightLTC: true } });
    expect(createLivePathTracer.mock.lastCall[3].bloom).toEqual({ strength: 0.14, radius: 0.2, threshold: 2.2 });
    const state = { sabers: [vaderBlade], rooms: [corridor, hangar] };
    expect(ds.updateSceneState(state)).toMatchObject({ probeCount: 2, emitterCount: 6 });
    expect(tracer.setEmitters.mock.lastCall[0][0]).toMatchObject({ id: 'vader-saber', intensity: 20 });
    const lights = ds.syncSaberAreaLights(state);
    expect(lights).toHaveLength(4);
    expect(scene.children).toEqual(lights);
    expect(createSaberAreaLights).toHaveBeenCalledWith(scene, { mid: [0, 1.5, 0], axis: [0, 1, 0], length: 1, color: [1, 0.005, 0.002], power: 20 });
    expect(ensureRectAreaLightLTC).toHaveBeenCalledTimes(1);
    expect(ensureRectAreaLightLTC).toHaveBeenCalledWith();
    expect(ds.syncSaberAreaLights(state)).toBe(lights);
    expect(createSaberAreaLights).toHaveBeenCalledTimes(1);
    // the blade moves and a green one is lit: the old four go, eight come under the given parent
    const parent = new THREE.Group();
    const moved = ds.syncSaberAreaLights({ parent, sabers: [{ ...vaderBlade, end: [0, 1, 1.05] }, { id: 'luke', start: [1, 1, 0], end: [1, 1, 3], color: 'green', power: 12 }] });
    expect(scene.children).toEqual([]);
    expect(lights.every((l) => l.dispose.mock.calls.length === 1)).toBe(true);
    expect(parent.children).toEqual(moved);
    expect(moved).toHaveLength(8);
    expect(createSaberAreaLights).toHaveBeenNthCalledWith(2, parent, { mid: [0, 1, 0.525], axis: [0, 0, 1], length: 1.05, color: [1, 0.005, 0.002], power: 20 });
    const [, green] = createSaberAreaLights.mock.lastCall;
    expect(green).toMatchObject({ mid: [1, 1, 1.5], axis: [0, 0, 1], length: 3, power: 12 });
    expect(green.color[1]).toBe(1);
    expect(green.color[0]).toBeCloseTo(((0x36 / 255 + 0.055) / 1.055) ** 2.4, 9);
    expect(ensureRectAreaLightLTC).toHaveBeenCalledTimes(1);
    ds.step({ nowMs: 0 });
    expect(ds.step({ nowMs: 100 })).toMatchObject({ renderedPathTraced: true, resting: true });
    ds.dispose();
    expect(parent.children).toEqual([]);
    expect(moved.every((l) => l.dispose.mock.calls.length === 1)).toBe(true);
    expect(tracer.dispose).toHaveBeenCalled();
  });

  it('opens /deathstar outside, and gives no saber lights there, before Wave 1 has them, or when Wave 1 throws', async () => {
    const outside = createDeathStarRtPtAdapter({ area: 'trench', deps: { importer: async () => ({}), createSaberAreaLights: fakeSaberAreaLights() } });
    expect(await outside.init()).toMatchObject({ route: '/deathstar', allowed: true, tier: 'tier1' });
    expect(outside.area).toBe('trench');
    expect(outside.syncSaberAreaLights({ sabers: [vaderBlade] })).toBeNull();
    const wave1Has = typeof wave1Parity('createSaberAreaLights') === 'function';
    expect(createDeathStarRtPtAdapter().syncSaberAreaLights({ sabers: [vaderBlade] })).toEqual(wave1Has ? expect.any(Array) : null);
    const ensureRectAreaLightLTC = vi.fn(async () => { throw new Error('no LTC tables'); });
    const scene = new THREE.Scene();
    const throwing = createDeathStarRtPtAdapter({ scene, deps: { ensureRectAreaLightLTC, createSaberAreaLights: () => { throw new Error('no RectAreaLight'); } } });
    expect(throwing.syncSaberAreaLights({ sabers: [vaderBlade] })).toBeNull();
    expect(ensureRectAreaLightLTC).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    const unlit = createDeathStarRtPtAdapter({ scene, deps: { createSaberAreaLights: fakeSaberAreaLights() } });
    expect(unlit.syncSaberAreaLights({ sabers: [{ ...vaderBlade, lit: false }] })).toEqual([]);
    expect(scene.children).toEqual([]);
  });

  it('is itself the page’s handle (window.__WAVE2_RT_PT__) from init till its own dispose', async () => {
    vi.stubGlobal('window', {});
    try {
      const ds = createDeathStarRtPtAdapter({ area: 'exterior', rtEnabled: false, deps: { importer: async () => ({}) } });
      expect(await ds.init()).toMatchObject({ route: '/deathstar', hybridReflections: false, reflections: { available: false } });
      expect(window.__WAVE2_RT_PT__).toMatchObject({ route: '/deathstar', adapter: ds });
      ds.dispose();
      expect(window.__WAVE2_RT_PT__).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

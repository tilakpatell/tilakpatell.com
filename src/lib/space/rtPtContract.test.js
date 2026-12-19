import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_AGX_LUT_URL } from '../three/webgpuParity';
import {
  FAST_FLIGHT_SPEED,
  PROBE_BAKE_COOLDOWN_MS,
  RT_PT_TIERS,
  SHIP_CYCLES_CALIBRATION,
  TIER_SPECS,
  WAVE2_ROUTES,
  WAVE4_EXCLUDED_ROUTES,
  applySpaceMaterialParity,
  collectSpaceEmitters,
  createCameraRestController,
  createSpaceRtPtSession,
  isWave2Route,
  normalizeEmitterDescriptor,
  normalizeProbeDescriptor,
  planetShineEmitter,
  reflectionsAsked,
  resolveSpaceRtPtTier,
  wave1Parity,
} from './rtPtContract';

describe('the routes', () => {
  it('takes the space and Star Wars routes and never Wave 4', () => {
    expect(WAVE2_ROUTES).toEqual(['/universe', '/galaxy/*', '/deathstar', '/deathstar/inside']);
    expect(Object.isFrozen(WAVE2_ROUTES) && Object.isFrozen(WAVE4_EXCLUDED_ROUTES)).toBe(true);
    for (const r of ['/universe', '/universe/?pt=live', '/galaxy', '/galaxy/naboo/orbit', '/deathstar', '/deathstar/inside/', '/DeathStar#x']) expect(isWave2Route(r)).toBe(true);
    for (const r of [...WAVE4_EXCLUDED_ROUTES, '/hogwarts/great-hall', '/galaxyx', '/deathstar/inside/more', '/', '', null]) expect(isWave2Route(r)).toBe(false);
  });
});

describe('the tier a visit runs at', () => {
  it('reads ?pt= and ?rt= from a query, an address, URLSearchParams or an object', () => {
    expect(resolveSpaceRtPtTier()).toMatchObject({ tier: 'tier1', ptMode: 'off', hybridReflections: true, restirDi: false, fsrTemporal: false, oidnDenoise: false, autoRefineOnRest: false, samples: [0, 0] });
    expect(resolveSpaceRtPtTier({ search: '?pt=live' })).toMatchObject({ tier: 'tier2', ptMode: 'live', restirDi: true, fsrTemporal: true, oidnDenoise: false, samples: [1, 1] });
    for (const pt of ['1', 'on', 'settle']) {
      expect(resolveSpaceRtPtTier({ search: `?pt=${pt}` })).toMatchObject({ tier: 'tier3', ptMode: 'settle', restirDi: true, fsrTemporal: false, oidnDenoise: true, autoRefineOnRest: true, samples: [16, 64] });
    }
    expect(resolveSpaceRtPtTier({ search: '?pt=0' }).tier).toBe('tier1');
    expect(resolveSpaceRtPtTier({ search: 'https://x.test/universe?pt=live&rt=0#top' })).toMatchObject({ tier: 'tier2', hybridReflections: false });
    expect(resolveSpaceRtPtTier({ search: new URLSearchParams('pt=settle') }).tier).toBe('tier3');
    expect(resolveSpaceRtPtTier({ search: { pt: 'live', rt: 'off' } })).toMatchObject({ tier: 'tier2', hybridReflections: false });
    expect(resolveSpaceRtPtTier({ search: '?pt=nonsense' }).tier).toBe('tier1');
  });

  it('lets an explicit mode win over the address, and rtEnabled: false turn reflections off', () => {
    expect(resolveSpaceRtPtTier({ search: '?pt=live', mode: 'tier3' }).tier).toBe('tier3');
    expect(resolveSpaceRtPtTier({ search: '?pt=1', mode: 'off' }).tier).toBe('tier1');
    expect(resolveSpaceRtPtTier({ rtEnabled: false }).hybridReflections).toBe(false);
  });

  it('describes each tier, frozen, with the AgX look and the sample budgets', () => {
    expect(RT_PT_TIERS).toEqual({ TIER1_HYBRID: 'tier1', TIER2_LIVE_PT: 'tier2', TIER3_CONVERGED_PT: 'tier3' });
    expect(Object.isFrozen(TIER_SPECS.tier1.look)).toBe(true);
    expect(TIER_SPECS.tier1).toMatchObject({ fps: [60, 120], look: { lut: DEFAULT_AGX_LUT_URL, size: 33, outputColorTransform: false } });
    expect(TIER_SPECS.tier1.nodes).toEqual(['SSGINode', 'GTAONode', 'TRAANode']);
    expect(TIER_SPECS.tier2.upscaler).toMatch(/@pmndrs\/upscaler@0\.6\.2/);
    expect(TIER_SPECS.tier3).toMatchObject({ samples: [16, 64], denoiser: 'oidn-webgpu@0.7.1' });
  });
});

describe('the lights ReSTIR DI samples', () => {
  it('makes a blade a capsule by its ends or by where it starts, its way and its length', () => {
    const a = normalizeEmitterDescriptor({ kind: 'lightsaber', start: [0, 1, 0], end: [0, 2, 0], color: 'crimson', core: '#fff0ee', intensity: 10 });
    expect(a).toMatchObject({ kind: 'lightsaber', shape: 'capsule', position: [0, 1.5, 0], length: 1, radius: 0.018, intensity: 10 });
    expect(a.color[0]).toBe(1);
    expect(a.core).toHaveLength(3);
    const b = normalizeEmitterDescriptor({ kind: 'lightsaber', start: { x: 0, y: 0, z: 0 }, direction: [0, 0, 2], length: 1.05 });
    expect(b.end).toEqual([0, 0, 1.05]);
    expect(normalizeEmitterDescriptor({ kind: 'lightsaber', start: [0, 0, 0] })).toBeNull();
  });

  it('drops what cannot light anything or is not finite', () => {
    const bad = [
      null, { kind: 'torch', position: [0, 0, 0] }, { kind: 'engineBell', position: [0, NaN, 0] }, { kind: 'engineBell', position: [0, 0, 0], intensity: 0 },
      { kind: 'engineBell', position: [0, 0, 0], radius: -1 }, { kind: 'engineBell', position: [0, 0, 0], color: '#000000' }, { kind: 'engineBell', position: [0, 0, 0], color: 'nope' },
      { kind: 'blasterBolt', start: [0, 0, 0], end: [0, 0, 0] }, { kind: 'engineBell', position: [0, 0, 0], active: false }, { kind: 'engineBell', position: [0, 0, 0], intensity: Infinity },
    ];
    for (const raw of bad) expect(normalizeEmitterDescriptor(raw)).toBeNull();
  });

  it('gives each kind its shape: a beam by its ends is a segment, a light strip a rect with a size', () => {
    expect(normalizeEmitterDescriptor({ kind: 'superlaser', position: [1, 2, 3] }).shape).toBe('sphere');
    expect(normalizeEmitterDescriptor({ kind: 'superlaser', start: [0, 0, 0], end: [0, 0, 100] }).shape).toBe('segment');
    expect(normalizeEmitterDescriptor({ kind: 'corridorLight', position: [0, 3, 0], normal: [0, -2, 0] })).toMatchObject({ shape: 'rect', size: [0.5, 0.5], normal: [0, -1, 0] });
    expect(normalizeEmitterDescriptor({ kind: 'corridorLight', position: [0, 3, 0], size: [0.25, 6] }).size).toEqual([0.25, 6]);
    expect(normalizeEmitterDescriptor({ kind: 'engineBell', position: [0, 0, 0], color: 0x7cc8ff }).color[2]).toBe(1);
  });

  it('sorts by priority then id, keeps the brighter of one id, names the unnamed, and caps', () => {
    const list = collectSpaceEmitters([
      { kind: 'engineBell', id: 'b', position: [0, 0, 0], intensity: 2 },
      { kind: 'engineBell', id: 'a', position: [0, 0, 0], intensity: 2 },
      { kind: 'lightsaber', start: [0, 0, 0], end: [0, 1, 0], intensity: 8 },
      { kind: 'engineBell', id: 'a', position: [0, 0, 0], intensity: 1 },
      { kind: 'corridorLight', id: 'vip', position: [0, 0, 0], priority: 99 },
      { kind: 'torch' },
    ]);
    expect(list.map((e) => e.id)).toEqual(['vip', 'lightsaber-2', 'a', 'b']);
    expect(list.find((e) => e.id === 'a').intensity).toBe(2);
    expect(collectSpaceEmitters(list, { maxEmitters: 2 })).toHaveLength(2);
    expect(collectSpaceEmitters('nope')).toEqual([]);
  });
});

describe('planet-shine', () => {
  const body = { id: 'naboo', position: [0, 0, 0], radius: 10, albedo: 0.3, color: '#ffffff' };
  const star = { position: [1000, 0, 0], irradiance: 2 };

  it('lights a hull on the day side by (2/3)·A·E·(R/d)²·Φ(α)', () => {
    const full = planetShineEmitter(body, star, [40, 0, 0]);
    expect(full.phase).toBeCloseTo(1, 9);
    expect(full.intensity).toBeCloseTo((2 / 3) * 0.3 * 2 * (10 / 40) ** 2, 9);
    expect(full.position).toEqual([10, 0, 0]);
    expect(full.normal).toEqual([1, 0, 0]);
    expect(full.solidAngle).toBeCloseTo(2 * Math.PI * (1 - Math.sqrt(1 - 1 / 16)), 9);
    expect(planetShineEmitter(body, star, [80, 0, 0]).intensity / full.intensity).toBeCloseTo(0.25, 9);
  });

  it('dims with phase, gives nothing from the night side, and nothing inside the planet', () => {
    expect(planetShineEmitter(body, star, [0, 40, 0]).phase).toBeCloseTo(1 / Math.PI, 9);
    expect(planetShineEmitter(body, star, [-40, 0, 0]).intensity).toBeCloseTo(0, 12);
    expect(normalizeEmitterDescriptor(planetShineEmitter(body, star, [-40, 0, 0]))).toBeNull();
    expect(planetShineEmitter(body, star, [5, 0, 0])).toBeNull();
    expect(planetShineEmitter({ position: [0, 0, 0], radius: 0 }, star, [40, 0, 0])).toBeNull();
    const lum = planetShineEmitter(body, { position: [100, 0, 0], luminosity: 10000 }, [40, 0, 0]);
    expect(lum.intensity).toBeCloseTo((2 / 3) * 0.3 * 1 * (10 / 40) ** 2, 9);
  });
});

describe('probes', () => {
  it('makes a box probe with its eye a height up from the floor, kept inside, at a power-of-two size', () => {
    const p = normalizeProbeDescriptor({ id: 'room', kind: 'box', centre: [0, 1.5, 0], half: [4, 1.5, 10], eye: 1.5, resolution: 200 });
    expect(p).toEqual({ id: 'room', kind: 'box', centre: [0, 1.5, 0], half: [4, 1.5, 10], eye: [0, 1.5, 0], resolution: 256, refreshPolicy: 'onChange' });
    expect(normalizeProbeDescriptor({ kind: 'box', centre: [0, 0, 0], half: [1, 1, 1], eye: [9, 0, 0], resolution: 99999 })).toMatchObject({ eye: [1, 0, 0], resolution: 1024 });
    expect(normalizeProbeDescriptor({ kind: 'box', centre: [0, 0, 0], half: [1, 0, 1] })).toBeNull();
    expect(normalizeProbeDescriptor({ id: 'sd-bridge', kind: 'box', zone: 'bridge', centre: [0, 0, 0], half: [1, 1, 1] }).zone).toBe('bridge');
  });

  it('makes an orbital probe of the bodies and rings round it, dropping the invalid', () => {
    const p = normalizeProbeDescriptor({
      id: 'n1', kind: 'orbital', center: [0, 0, 0], radius: 30, refreshPolicy: 'onRest',
      bodies: [{ id: 'naboo', position: [500, 0, 0], radius: 100, dayColor: '#3a6fb0' }, { id: 'bad', position: [0, 0, 0], radius: -1 }],
      rings: [{ inner: 120, outer: 220, tint: '#c8b89a' }, { inner: 3, outer: 2 }],
    });
    expect(p).toMatchObject({ kind: 'orbital', radius: 30, resolution: 256, refreshPolicy: 'onRest' });
    expect(p.bodies.map((b) => b.id)).toEqual(['naboo']);
    expect(p.bodies[0].dayColor).toHaveLength(3);
    expect(p.rings).toHaveLength(1);
    expect(p.rings[0].opacity).toBe(0.6);
    for (const raw of [null, { kind: 'orbital', centre: [0, 0, 0] }, { kind: 'cube', centre: [0, 0, 0] }, { kind: 'box', half: [1, 1, 1] }]) expect(normalizeProbeDescriptor(raw)).toBeNull();
  });
});

describe('the camera at rest', () => {
  it('rests after the delay, and yields the instant the camera moves, turns, zooms or a key is pressed', () => {
    const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    const rest = createCameraRestController({ restDelayMs: 100 });
    expect(rest.sample(cam, 0)).toMatchObject({ moving: true, resting: false, justYielded: false });
    expect(rest.sample(cam, 50)).toMatchObject({ moving: false, resting: false, idleMs: 50 });
    expect(rest.sample(cam, 120)).toMatchObject({ moving: false, resting: true, justYielded: false });
    cam.position.x += 0.01;
    expect(rest.sample(cam, 130)).toMatchObject({ moving: true, resting: false, justYielded: true, interruptedRest: true, idleMs: 0 });
    expect(rest.sample(cam, 240).resting).toBe(true);
    cam.rotateY(0.05);
    expect(rest.sample(cam, 250).justYielded).toBe(true);
    rest.sample(cam, 400);
    cam.fov = 40;
    expect(rest.sample(cam, 410).justYielded).toBe(true);
    rest.sample(cam, 600);
    rest.notifyInput(605);
    expect(rest.sample(cam, 610)).toMatchObject({ moving: true, resting: false, justYielded: true, idleMs: 0 });
    cam.position.x += 1e-6;
    expect(rest.sample(cam, 800).moving).toBe(false);
    rest.reset();
    expect(rest.sample(cam, 900).justYielded).toBe(false);
  });
});

describe('material parity', () => {
  const hull = () => {
    const tex = new THREE.Texture();
    const mat = new THREE.MeshPhysicalMaterial({ name: 'hull', map: tex, roughness: 0.5 });
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat));
    return { root, mat, tex };
  };

  it('applies a hero preset, smooths creases once a geometry and raises anisotropy', () => {
    const { root, mat, tex } = hull();
    const r = applySpaceMaterialParity(root, { heroPreset: 'nabooChrome' });
    expect(r.hero).toMatchObject({ preset: 'nabooChrome', updated: 1 });
    expect(mat.metalness).toBe(1);
    expect(r.smoothed).toBe(1);
    expect(r.anisotropic).toBe(1);
    expect(tex.anisotropy).toBe(16);
    expect(r.polished).toBe(0);
    expect(applySpaceMaterialParity(null)).toEqual({ hero: null, smoothed: 0, anisotropic: 0, polished: 0 });
  });

  it('holds gal_108_v3’s ship calibration, frozen through: Naboo’s chrome bare of clearcoat, the Star Destroyer’s hull matte', () => {
    expect(SHIP_CYCLES_CALIBRATION.nabooChrome).toEqual({ clearcoat: 0, yellowRoughness: 0.34, chromeRoughness: [0.032, 0.062], specularIntensity: 0.55, n1HdrEnv: 1.8 });
    expect(SHIP_CYCLES_CALIBRATION.isdHull).toEqual({ hdrEnv: 0.22, metalness: 0.04, minRoughness: 0.72, specularIntensity: 0.22, envMapIntensity: 0.2 });
    expect(SHIP_CYCLES_CALIBRATION.isdIonEngine).toMatchObject({ coreColor: [0.28, 0.66, 1], coreIntensity: 14, linerIntensity: 6.5, bloom: { strength: 0.05, radius: 0.22, threshold: 4 } });
    expect([SHIP_CYCLES_CALIBRATION, SHIP_CYCLES_CALIBRATION.nabooChrome.chromeRoughness, SHIP_CYCLES_CALIBRATION.isdIonEngine.bloom].every(Object.isFrozen)).toBe(true);
  });

  it('polishes an Imperial floor: rough at most 0.12, its reflection at least 1.35, only what a RegExp names', () => {
    const { root, mat } = hull();
    expect(applySpaceMaterialParity(root, { polishFloor: true, creaseDeg: 0 })).toMatchObject({ smoothed: 0, polished: 1 });
    expect(mat.roughness).toBe(0.12);
    expect(mat.envMapIntensity).toBe(1.35);
    const other = hull();
    expect(applySpaceMaterialParity(other.root, { polishFloor: /floor|deck/i }).polished).toBe(0);
    other.mat.userData.floor = true;
    expect(applySpaceMaterialParity(other.root, { polishFloor: /floor|deck/i }).polished).toBe(1);
  });
});

const tracer = (over = {}) => ({ enabled: true, mode: 'settle', renderFrame: vi.fn(() => true), notifyInput: vi.fn(), updateCamera: vi.fn(), setMode: vi.fn(), setEmitters: vi.fn(), getState: () => ({ samples: 4 }), dispose: vi.fn(), ...over });
const reflections = (over = {}) => ({ available: true, hasRayTracing: true, render: vi.fn(() => true), bake: vi.fn(), setProbes: vi.fn(), dispose: vi.fn(), ...over });
const profile = { emitters: (s) => s.emitters ?? [], probes: (s) => s.probes ?? [] };
const cam = () => new THREE.PerspectiveCamera(50, 1, 0.1, 100);

describe('the session', () => {
  it('stays inert on a route that is not Wave 2', async () => {
    const attach = vi.fn();
    const s = createSpaceRtPtSession({ route: '/hogwarts', gfx: { attachHybridReflections: attach, attachPathTracer: attach }, search: '?pt=live' });
    expect((await s.init()).status).toBe('excluded');
    expect(attach).not.toHaveBeenCalled();
    expect(s.step({ nowMs: 0 })).toMatchObject({ renderedPathTraced: false, hybridReflectionsRendered: false, yieldedToTier1: false });
  });

  it('binds reflections through gfx at tier 1 and attaches no tracer until a tier asks for one', async () => {
    const refl = reflections();
    const live = tracer({ mode: 'live' });
    const gfx = { attachHybridReflections: vi.fn(() => refl), attachPathTracer: vi.fn(() => live) };
    const s = createSpaceRtPtSession({ route: '/universe', camera: cam(), gfx, profile });
    const d = await s.init();
    expect(d).toMatchObject({ status: 'ready', tier: 'tier1', reflections: { available: true, source: 'gfx', hasRayTracing: true } });
    expect(gfx.attachPathTracer).not.toHaveBeenCalled();
    expect(s.step({ nowMs: 0 })).toMatchObject({ tier: 'tier1', hybridReflectionsRendered: true, renderedPathTraced: false, yieldedToTier1: false });
    expect((await s.setMode('live')).tier).toBe('tier2');
    expect(gfx.attachPathTracer).toHaveBeenCalledTimes(1);
    expect(s.step({ nowMs: 16 }).renderedPathTraced).toBe(true);
  });

  it('refines at tier 3 only at rest and yields to tier 1 on motion or input', async () => {
    const pt = tracer();
    const camera = cam();
    const s = createSpaceRtPtSession({ route: '/deathstar/inside', camera, search: '?pt=settle', profile, deps: { createLivePathTracer: () => pt, createHybridReflections: () => reflections(), rest: { restDelayMs: 100 } } });
    expect((await s.init()).pathTracer).toMatchObject({ available: true, source: 'deps', state: { samples: 4 } });
    expect(s.step({ nowMs: 0 })).toMatchObject({ renderedPathTraced: false, yieldedToTier1: true, hybridReflectionsRendered: true });
    expect(s.step({ nowMs: 200 })).toMatchObject({ renderedPathTraced: true, yieldedToTier1: false, resting: true });
    camera.position.z += 1;
    expect(s.step({ nowMs: 210 })).toMatchObject({ renderedPathTraced: false, yieldedToTier1: true });
    expect(pt.notifyInput).toHaveBeenCalled();
    s.step({ nowMs: 400 });
    s.notifyInput(401);
    expect(s.step({ nowMs: 402 }).yieldedToTier1).toBe(true);
  });

  it('falls back through Wave 1’s module and then webgpuParity’s optional tracer', async () => {
    const importer = vi.fn(async (file) => (file.endsWith('hybridReflections.js') ? { createHybridReflections: () => reflections() } : {}));
    const pathTracer = { renderSample: vi.fn(), updateCamera: vi.fn(), reset: vi.fn(), samples: 3 };
    const createOptionalPathTracer = vi.fn(async () => ({ available: true, pathTracer, setScene: vi.fn(), dispose: vi.fn() }));
    const s = createSpaceRtPtSession({ route: '/galaxy/naboo', camera: cam(), search: '?pt=live', deps: { importer, createOptionalPathTracer } });
    const d = await s.init();
    expect(d.reflections.source).toBe('wave1');
    expect(d.pathTracer).toMatchObject({ available: true, source: 'optional', state: { samples: 3 } });
    expect(s.step({ nowMs: 0 }).renderedPathTraced).toBe(true);
    expect(pathTracer.renderSample).toHaveBeenCalledTimes(1);
  });

  it('never throws: nothing to bind, or a tracer that fails, leaves tier 1 and says why', async () => {
    const s = createSpaceRtPtSession({ route: '/universe', search: '?pt=live', deps: { importer: async () => ({}), createOptionalPathTracer: async () => ({ available: false, reason: 'WebGPU backend is not available' }) } });
    const d = await s.init();
    expect(d.pathTracer.available).toBe(false);
    expect(d.pathTracer.reason).toMatch(/gfx: none.*optional: WebGPU backend is not available/);
    expect(s.step({ nowMs: 0 })).toMatchObject({ renderedPathTraced: false, yieldedToTier1: true });
    const broken = createSpaceRtPtSession({ route: '/universe', search: '?pt=live', deps: { createLivePathTracer: () => tracer({ renderFrame: () => { throw new Error('lost device'); } }) } });
    await broken.init();
    expect(broken.step({ nowMs: 0 }).yieldedToTier1).toBe(true);
    expect(broken.getDiagnostics().lastError).toBe('renderFrame: lost device');
    const throwing = createSpaceRtPtSession({ route: '/universe', search: '?pt=1', gfx: { attachPathTracer: () => { throw new Error('boom'); } }, deps: { createOptionalPathTracer: async () => null, importer: async () => { throw new Error('missing'); } } });
    expect((await throwing.init()).pathTracer.reason).toMatch(/gfx: boom; deps: none; wave1: missing; optional: none/);
  });

  it('feeds emitters and probes from the profile, baking a probe again only when it moves a quarter of its size', async () => {
    const refl = reflections();
    const pt = tracer({ mode: 'live' });
    const s = createSpaceRtPtSession({ route: '/universe', search: '?pt=live', profile, deps: { createHybridReflections: () => refl, createLivePathTracer: () => pt } });
    await s.init();
    const probe = (x) => ({ id: 'p', kind: 'box', centre: [x, 0, 0], half: [4, 4, 4] });
    const state = (x) => ({ emitters: [{ kind: 'engineBell', position: [0, 0, 0] }, { kind: 'torch' }], probes: [probe(x), { kind: 'box' }] });
    expect(s.updateSceneState(state(0))).toMatchObject({ emitterCount: 1, probeCount: 1 });
    expect(pt.setEmitters).toHaveBeenLastCalledWith([expect.objectContaining({ kind: 'engineBell' })]);
    expect(s.step({ nowMs: 0, state: state(0.4) })).toMatchObject({ emitterCount: 1, probeCount: 1 });
    expect(refl.bake).toHaveBeenCalledTimes(1);
    s.updateSceneState(state(3));
    expect(refl.bake).toHaveBeenCalledTimes(2);
    expect(refl.setProbes).toHaveBeenLastCalledWith([expect.objectContaining({ id: 'p', centre: [3, 0, 0] })]);
  });

  it('hands Wave 1 its own option keys, the profile’s tracer and reflections over the session’s', async () => {
    const createLivePathTracer = vi.fn(() => tracer({ mode: 'live' }));
    const createHybridReflections = vi.fn(async () => reflections());
    const camera = cam();
    const s = createSpaceRtPtSession({ route: '/deathstar/inside', camera, search: '?pt=live', deps: { createLivePathTracer, createHybridReflections, rest: { restDelayMs: 90 } },
      profile: { ...profile, tracer: { maxBounces: 6, bloom: { strength: 0.14 } }, reflections: { tier: 'high', rayTracing: true } } });
    await s.init();
    const [renderer, , cameraArg, opts] = createLivePathTracer.mock.lastCall;
    expect([renderer, cameraArg]).toEqual([null, camera]);
    expect(opts).toMatchObject({ mode: 'live', maxSamples: 1, restDelayMs: 90, denoise: false, lutUrl: DEFAULT_AGX_LUT_URL, restir: true, maxBounces: 6, bloom: { strength: 0.14 } });
    expect(createHybridReflections.mock.lastCall[3]).toMatchObject({ tier: 'high', rayTracing: true });
    expect(createHybridReflections.mock.lastCall[3]).not.toHaveProperty('probes'); // (Reflections.create's own: true or a ReflectionProbes set)
    expect(createCameraRestController().restDelayMs).toBe(280);
  });

  it('disposes what it bound and goes quiet; reads Wave 1’s parity extras from deps or the module', async () => {
    const pt = tracer();
    const refl = reflections();
    const s = createSpaceRtPtSession({ route: '/deathstar', search: '?pt=1', deps: { createLivePathTracer: () => pt, createHybridReflections: () => refl, createSaberAreaLights: () => [] } });
    expect((await s.init()).wave1.createSaberAreaLights).toBe(true);
    s.dispose();
    expect(pt.dispose).toHaveBeenCalledTimes(1);
    expect(refl.dispose).toHaveBeenCalledTimes(1);
    expect(s.getDiagnostics().status).toBe('disposed');
    expect(s.step({ nowMs: 0 }).renderedPathTraced).toBe(false);
    expect(wave1Parity('applyAnisotropy')).toBeTypeOf('function');
    expect(wave1Parity('noSuchExport')).toBeNull();
    expect(s.applyParity(null).smoothed).toBe(0);
  });

  it('hands a browser the session as window.__WAVE2_RT_PT__ on init, and takes back only its own', async () => {
    vi.stubGlobal('window', {});
    try {
      const a = createSpaceRtPtSession({ route: '/universe', camera: cam(), profile, deps: { createLivePathTracer: () => tracer({ mode: 'live' }), importer: async () => ({}) } });
      await a.init();
      const handle = window.__WAVE2_RT_PT__;
      expect(handle).toMatchObject({ route: '/universe', adapter: a });
      expect(Object.isFrozen(handle)).toBe(true);
      expect(handle.getDiagnostics()).toMatchObject({ route: '/universe', status: 'ready', tier: 'tier1' });
      expect((await handle.setMode('live')).tier).toBe('tier2');
      handle.notifyInput();
      const b = createSpaceRtPtSession({ route: '/deathstar', profile });
      await b.init();
      a.dispose();
      expect(window.__WAVE2_RT_PT__.adapter).toBe(b);
      b.dispose();
      expect(window.__WAVE2_RT_PT__).toBeUndefined();
      await b.init();
      expect(window.__WAVE2_RT_PT__).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('reads the page’s own address when given none; a route takes the reflections only on ?rt=1', () => {
    vi.stubGlobal('location', { search: '?pt=live&rt=1' });
    try {
      expect(createSpaceRtPtSession({ route: '/universe' }).tier).toBe('tier2');
      expect(reflectionsAsked()).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
    expect(createSpaceRtPtSession({ route: '/universe' }).tier).toBe('tier1');
    expect(reflectionsAsked()).toBe(false);
    expect(['?rt=on', '?rt=TRUE', { rt: 1 }].map((s) => reflectionsAsked(s))).toEqual([true, true, true]);
    expect(['?rt=0', '?pt=live', '', null].map((s) => reflectionsAsked(s))).toEqual([false, false, false, false]);
  });
});

// A frame's step, every frame of a flight: no work at all with nothing live bound (WebGL 2, or before either
// comes), no object made, and the probes baked PROBE_BAKE_COOLDOWN_MS apart at the most and none at speed.
// Before 2026-12-19 it gathered the scene's emitters and probes and made its answer every frame regardless,
// and baked a probe on every quarter-size move: at a boost, a bake every few frames.
describe('the session, frame by frame', () => {
  const probe = (x) => ({ id: 'p', kind: 'box', centre: [x, 0, 0], half: [4, 4, 4] });

  it('is active only with a live tracer or live reflections bound', async () => {
    const before = createSpaceRtPtSession({ route: '/universe', profile, deps: { createHybridReflections: () => reflections() } });
    expect(before.isActive()).toBe(false);
    await before.init();
    expect(before.isActive()).toBe(true);
    const excluded = createSpaceRtPtSession({ route: '/hogwarts', profile, deps: { createHybridReflections: () => reflections() } });
    await excluded.init();
    expect(excluded.isActive()).toBe(false);
    const bare = createSpaceRtPtSession({ route: '/universe', search: '?pt=live', profile, deps: { importer: async () => ({}), createOptionalPathTracer: async () => null } });
    await bare.init();
    expect(bare.isActive()).toBe(false);
  });

  it('with nothing bound, does nothing a frame and makes nothing: a tier past the first says it handed back', async () => {
    const seen = { emitters: vi.fn(() => []), probes: vi.fn(() => []) };
    for (const [search, yielded] of [['', false], ['?pt=live', true], ['?pt=settle', true]]) {
      const s = createSpaceRtPtSession({ route: '/universe', search, profile: seen, deps: { importer: async () => ({}), createOptionalPathTracer: async () => null } });
      await s.init();
      const a = s.step({ nowMs: 0, state: { boosting: false, speed: 1 } });
      const c = s.step({ nowMs: 16, state: { boosting: false, speed: 1 } });
      expect(c).toBe(a);
      expect(c).toMatchObject({ renderedPathTraced: false, hybridReflectionsRendered: false, yieldedToTier1: yielded, emitterCount: 0, probeCount: 0 });
      expect(s.getDiagnostics().frames).toBe(0);
    }
    expect(seen.emitters).not.toHaveBeenCalled();
    expect(seen.probes).not.toHaveBeenCalled();
  });

  it('answers each frame in the one object, refilled', async () => {
    const s = createSpaceRtPtSession({ route: '/universe', profile, deps: { createHybridReflections: () => reflections() } });
    await s.init();
    const a = s.step({ nowMs: 0, state: { probes: [probe(0)] } });
    expect(a).toMatchObject({ hybridReflectionsRendered: true, probeCount: 1 });
    expect(s.step({ nowMs: 16, state: { probes: [] } })).toBe(a);
    expect(a.probeCount).toBe(0);
  });

  it('bakes a frame’s probes PROBE_BAKE_COOLDOWN_MS apart at the most, a move left unbaked baked by a later frame', async () => {
    expect(PROBE_BAKE_COOLDOWN_MS).toBeGreaterThanOrEqual(1500);
    const refl = reflections();
    const s = createSpaceRtPtSession({ route: '/universe', profile, deps: { createHybridReflections: () => refl } });
    await s.init();
    s.step({ nowMs: 1000, state: { probes: [probe(0)] } });
    expect(refl.bake).toHaveBeenCalledTimes(1);
    s.step({ nowMs: 1500, state: { probes: [probe(3)] } });
    s.step({ nowMs: 2400, state: { probes: [probe(6)] } });
    expect(refl.bake).toHaveBeenCalledTimes(1);
    s.step({ nowMs: 1000 + PROBE_BAKE_COOLDOWN_MS, state: { probes: [probe(6)] } });
    expect(refl.bake).toHaveBeenCalledTimes(2);
    expect(refl.setProbes).toHaveBeenLastCalledWith([expect.objectContaining({ centre: [6, 0, 0] })]);
    // (the scene's own word that it changed, updateSceneState, bakes at once, as it did)
    s.updateSceneState({ probes: [probe(9)] });
    expect(refl.bake).toHaveBeenCalledTimes(3);
  });

  it('bakes none while the ship boosts or flies fast, and the move once it slows', async () => {
    const refl = reflections();
    const s = createSpaceRtPtSession({ route: '/universe', profile, deps: { createHybridReflections: () => refl } });
    await s.init();
    s.step({ nowMs: 0, state: { probes: [probe(0)], speed: 1 } });
    expect(refl.bake).toHaveBeenCalledTimes(1);
    s.step({ nowMs: 5000, state: { probes: [probe(3)], boosting: true, speed: 1 } });
    s.step({ nowMs: 10000, state: { probes: [probe(6)], speed: FAST_FLIGHT_SPEED + 1 } });
    s.step({ nowMs: 15000, state: { probes: [probe(9)], fastFlight: true } });
    expect(refl.bake).toHaveBeenCalledTimes(1);
    s.step({ nowMs: 20000, state: { probes: [probe(9)], boosting: false, speed: 2 } });
    expect(refl.bake).toHaveBeenCalledTimes(2);
  });
});

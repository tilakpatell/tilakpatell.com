// An owner’s station staged in the dock (./scene.js), held with a stage that
// builds nothing: the level it is built at is the quality level in force
// (Ultra’s row at Ultra, not the renderer tier’s), the floor’s mirror is
// sized to what is drawn and again when that changes, and a build that
// fails is said and cleaned up after, not left half-made in the dark.
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { LEVELS } from '../../../../../lib/three/built/roomRules';
import { createStationScene, groundOf } from './scene';

const module = { default: { id: 'test', hub: 'hangar' } };
const host = (w = 3840, h = 2160) => {
  const size = { w, h };
  return { size, renderer: { getDrawingBufferSize: (v) => v.set(size.w, size.h) }, scene: new THREE.Scene() };
};
const fake = () => {
  const made = [];
  const createStation = vi.fn(async (o) => {
    const s = { o, ctx: { blocks: [], hots: [], noAO: [] }, zones: { hangar: { env: null } }, resize: vi.fn(), frame: vi.fn(), dispose: vi.fn() };
    made.push(s);
    return s;
  });
  return { made, createStation, staging: async () => ({ createStation }) };
};
const sceneOf = (more) => {
  const things = { solids: [], spots: [] };
  const root = new THREE.Group();
  const kept = [];
  const scene = createStationScene({ module: async () => module, stand: { id: 'test', TURN: 0, AT: [0, 0, 0], solidsOf: () => [] }, roomOf: (z) => z, tier: 'high', things, add: (o) => (root.add(o), o), keep: (d) => kept.push(d), ...more });
  return { scene, things, root, kept };
};

afterEach(() => vi.restoreAllMocks());

describe('the level a station is staged at', () => {
  it('is the quality level in force: Ultra’s row at Ultra, where the renderer’s tier says high', async () => {
    const f = fake();
    const { scene } = sceneOf({ stage: host(), staging: f.staging, tier: 'high', detail: 'ultra' });
    await scene.ready;
    expect(f.createStation.mock.calls[0][0].level).toBe(LEVELS.ultra);
  });
  it('is the tier’s row where no level is given', async () => {
    const f = fake();
    const { scene } = sceneOf({ stage: host(), staging: f.staging, tier: 'low' });
    await scene.ready;
    expect(f.createStation.mock.calls[0][0].level).toBe(LEVELS.low);
  });
});

describe('the floor’s mirror in the dock', () => {
  it('is sized to what is drawn before the first frame, and again when the picture is resized', async () => {
    const f = fake();
    const h = host(3840, 2160);
    const { scene } = sceneOf({ stage: h, staging: f.staging });
    await scene.ready;
    const camera = new THREE.PerspectiveCamera();
    scene.update(0.016);
    scene.view(camera);
    const s = f.made[0];
    expect(s.resize).toHaveBeenCalledTimes(1);
    expect(s.resize).toHaveBeenLastCalledWith(3840, 2160);
    expect(s.resize.mock.invocationCallOrder[0]).toBeLessThan(s.frame.mock.invocationCallOrder[0]);
    scene.view(camera);
    expect(s.resize).toHaveBeenCalledTimes(1);
    h.size.w = 480;
    h.size.h = 270;
    scene.view(camera);
    expect(s.resize).toHaveBeenLastCalledWith(480, 270);
  });
});

describe('what a station’s scene keeps moving of its own', () => {
  it('is made once the station is built, from its ctx, and stepped with who walks', async () => {
    const f = fake();
    const steps = [];
    const own = vi.fn(({ ctx }) => ({ update: (dt, me) => steps.push([dt, me, ctx]) }));
    const { scene } = sceneOf({ stage: host(), staging: f.staging, own });
    scene.update(0.016, { x: 1 });
    expect(steps).toEqual([]);
    await scene.ready;
    expect(own).toHaveBeenCalledTimes(1);
    scene.update(0.02, { x: 2 });
    expect(steps).toEqual([[0.02, { x: 2 }, f.made[0].ctx]]);
  });
});

describe('a station that fails to build', () => {
  it('says so, is taken out of the dock, and its scene is still ready', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    const staging = async () => ({
      createStation: async () => {
        throw new Error('no such surface');
      },
    });
    const { scene, root } = sceneOf({ stage: host(), staging });
    await expect(scene.ready).resolves.toBeUndefined();
    expect(said).toHaveBeenCalled();
    expect(String(said.mock.calls[0].join(' '))).toContain('test');
    expect(root.children).toHaveLength(0);
    // (and a frame asked of it draws nothing and does not throw)
    expect(() => scene.view(new THREE.PerspectiveCamera())).not.toThrow();
  });
  it('is told to stop when the dock is left while it builds: nothing is kept', async () => {
    const f = fake();
    const { scene } = sceneOf({ stage: host(), staging: f.staging });
    scene.dispose();
    await scene.ready;
    for (const s of f.made) expect(s.dispose).toHaveBeenCalled();
  });
});

describe('what a station leaves behind', () => {
  it('frees every geometry, material and map under its root when it is disposed of', async () => {
    const f = fake();
    const { scene, root, kept } = sceneOf({ stage: host(), staging: f.staging });
    await scene.ready;
    const map = new THREE.Texture();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ map }));
    root.children[0].add(mesh);
    const freed = { geo: vi.spyOn(mesh.geometry, 'dispose'), mat: vi.spyOn(mesh.material, 'dispose'), map: vi.spyOn(map, 'dispose') };
    for (const k of kept) k.dispose();
    expect(freed.geo).toHaveBeenCalled();
    expect(freed.mat).toHaveBeenCalled();
    expect(freed.map).toHaveBeenCalled();
  });
});

describe('the station’s say on its floor, read from the dock (groundOf)', () => {
  // (a station turned half round and moved, as Home’s plan stands it: a block at its own (2, 0, 5), a well at its own (-4, 3))
  const stand = { TURN: Math.PI, AT: [10, 0, 20] };
  const station = { ctx: { blocks: [[2, 0, 5, 1]] } };
  const module = { walkMask: (x, z) => Math.hypot(x + 4, z - 3) > 1, floorY: (x) => (x > 6 ? 3 : 0) };
  const g = groundOf(station, module, stand);
  it('undoes the plan’s turn and move: the block and the well stop a walker at their dock places', () => {
    expect(g.walkable(8, 15, 0)).toBe(false); // (own 2, 5)
    expect(g.walkable(14, 17, 0)).toBe(false); // (own -4, 3)
    expect(g.walkable(10, 20, 0)).toBe(true);
  });
  it('lets a block stop only a walker on its own floor', () => {
    expect(g.walkable(8, 15, 3)).toBe(true);
  });
  it('reads the module’s floor there, and gives none where the module has no floorY', () => {
    expect(g.floorY(10 - 7, 20, 0)).toBe(3); // (own x 7)
    expect(g.floorY(10, 20, 0)).toBe(0);
    expect(groundOf(station, {}, stand).floorY).toBeUndefined();
  });
});

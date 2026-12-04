import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ROOM_ORIGIN, createRoomHost, solidsOf } from './host';
import { countOf } from './kit';

// a room as a room module builds one: a group, a spawn, walls, a door
const roomOf = (extra = {}) => ({
  build: () => ({
    id: 'test',
    name: 'The test room',
    group: new THREE.Group(),
    spawn: { at: [1, 0, 2], yaw: 0 },
    colliders: [{ kind: 'circle', at: [3, 0], r: 1 }],
    bounds: { x0: -5, x1: 5, z0: -5, z1: 5 },
    floorAt: () => 0,
    doors: [],
    step() {},
    dispose() {},
    ...extra,
  }),
});

function hostWith(mod, outside = []) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x000000, 0.01);
  const camera = new THREE.PerspectiveCamera();
  const told = [];
  const host = createRoomHost({ rt: null, scene, camera, house: null, outside, load: async () => mod, tell: (type, data) => told.push([type, data]) });
  return { host, scene, told };
}

describe('the room host', () => {
  it('stands a room far below the grounds and hides the grounds while you’re in it', async () => {
    const shore = new THREE.Group();
    const { host, scene } = hostWith(roomOf(), [shore]);
    const room = await host.enter('test', { walk: false });
    expect(room.group.position.toArray()).toEqual(ROOM_ORIGIN);
    expect(shore.visible).toBe(false);
    expect(scene.fog).toBeNull();
    host.leave();
    expect(shore.visible).toBe(true);
    expect(scene.fog).not.toBeNull();
  });

  it('lights a room by its own light: outside lights put out, its hemisphere’s sky overhead, the lawn’s bounce off', async () => {
    const group = new THREE.Group();
    const fill = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
    const lamp = new THREE.PointLight(0xffffff, 5);
    group.add(fill, lamp);
    const scene = new THREE.Scene();
    const sun = new THREE.DirectionalLight(0xffffff, 3);
    const boat = new THREE.PointLight(0xffffff, 9);
    const off = new THREE.PointLight(0xffffff, 9);
    off.visible = false;
    scene.add(sun, boat, off);
    const bounce = new THREE.Vector3(1.5, 0.5, 0.6);
    const looks = [];
    const house = { uniforms: { uLookBounce: { value: bounce } }, set: (o) => looks.push(o), light: (o) => looks.push(o) };
    const renderer = { toneMappingExposure: 0.4 };
    const host = createRoomHost({ rt: { gfx: { renderer } }, scene, camera: new THREE.PerspectiveCamera(), house, lights: [sun], load: async () => roomOf({ group, exposure: 1.9 }) });
    await host.enter('test', { walk: false });
    // (not turned down to nothing: a light at no strength is still in every material’s loop)
    expect([sun.visible, boat.visible, off.visible]).toEqual([false, false, false]);
    expect([fill.visible, lamp.visible]).toEqual([true, true]);
    scene.updateMatrixWorld(true);
    const at = fill.getWorldPosition(new THREE.Vector3());
    expect(at.y).toBeGreaterThan(0);
    expect([at.x, at.z]).toEqual([0, 0]);
    expect(bounce.y).toBe(0);
    expect(renderer.toneMappingExposure).toBe(1.9);
    expect(looks.some((o) => o.ambient)).toBe(true);
    host.leave();
    // (what was out before stays out; the bounce is the grounds’ again)
    expect([sun.visible, boat.visible, off.visible]).toEqual([true, true, false]);
    expect(bounce.y).toBe(0.5);
  });

  it('tells the renderer every mesh of a room is gone as it is left', async () => {
    const group = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    const inner = new THREE.Group();
    const cup = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    inner.add(cup);
    group.add(wall, inner);
    const gone = [];
    wall.addEventListener('dispose', () => gone.push('wall'));
    cup.addEventListener('dispose', () => gone.push('cup'));
    const { host } = hostWith(roomOf({ group }));
    await host.enter('test', { walk: false });
    expect(gone).toEqual([]);
    host.leave();
    expect(gone.sort()).toEqual(['cup', 'wall']);
  });

  it('brings a room in a few meshes a frame on the WebGL 2 backend, the largest first, and all at once elsewhere', async () => {
    const make = () => {
      const group = new THREE.Group();
      const small = Array.from({ length: 7 }, () => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)));
      const wall = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1, 8, 8, 8));
      const hidden = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
      hidden.visible = false;
      group.add(...small, wall, hidden);
      return { group, small, wall, hidden };
    };
    const a = make();
    const scene = new THREE.Scene();
    const slow = createRoomHost({ rt: { gfx: { backend: 'nodes-webgl' } }, scene, camera: new THREE.PerspectiveCamera(), house: null, load: async () => roomOf({ group: a.group }) });
    await slow.enter('test', { walk: false });
    expect(a.wall.visible).toBe(true);
    expect(a.small.filter((m) => m.visible).length).toBe(2);
    await new Promise((done) => setTimeout(done, 60));
    expect(a.small.every((m) => m.visible)).toBe(true);
    // (what the room itself had hidden stays hidden)
    expect(a.hidden.visible).toBe(false);
    const b = make();
    const fast = createRoomHost({ rt: { gfx: { backend: 'webgpu' } }, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), house: null, load: async () => roomOf({ group: b.group }) });
    await fast.enter('test', { walk: false });
    expect(b.small.every((m) => m.visible)).toBe(true);
  });

  it('puts the look on what comes into a room after it is built, and stops once the room is left', async () => {
    const group = new THREE.Group();
    const adopted = [];
    const house = { adopt: (root) => adopted.push(root.children.length), set() {}, light() {} };
    const host = createRoomHost({ rt: null, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), house, load: async () => roomOf({ group }) });
    vi.useFakeTimers();
    try {
      await host.enter('test', { walk: false });
      const atBuild = adopted.length;
      group.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)));
      vi.advanceTimersByTime(1000);
      expect(adopted.length).toBe(atBuild + 1);
      expect(adopted.at(-1)).toBe(1);
      host.leave();
      vi.advanceTimersByTime(3000);
      expect(adopted.length).toBe(atBuild + 1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('never takes a room’s own at(…) for where it stands (the staircase has one)', async () => {
    const { host } = hostWith(roomOf({ at: () => {} }));
    const room = await host.enter('test', { walk: false });
    expect(room.group.position.toArray()).toEqual(ROOM_ORIGIN);
  });

  it('stands a room with an origin in the world, keeps the grounds up round it, and reads its frame back', async () => {
    const shore = new THREE.Group();
    const origin = [94, 147, -642];
    const { host, scene } = hostWith(roomOf({ origin }), [shore]);
    const room = await host.enter('test', { walk: false });
    expect(room.group.position.toArray()).toEqual(origin);
    expect(shore.visible).toBe(true);
    expect(scene.fog).not.toBeNull();
    expect(host.frame([95, -640])).toEqual([1, 2]);
    host.leave();
    expect(shore.visible).toBe(true);
  });

  it('lays a box collider as a row of circles down its longer side', () => {
    const c = solidsOf([{ kind: 'box', at: [0, 0], w: 4, d: 1, turn: 0 }]);
    expect(c).toHaveLength(4);
    for (const s of c) expect(s.r).toBe(0.5);
    expect(Math.min(...c.map((s) => s.at[0]))).toBeCloseTo(-1.5, 5);
  });
});

describe('a room’s count', () => {
  it('counts what draws: nothing hidden, nor anything under it', () => {
    const root = new THREE.Group();
    const shown = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    const trees = new THREE.Group();
    trees.visible = false;
    trees.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)));
    root.add(shown, trees);
    expect(countOf(root)).toEqual({ draws: 1, triangles: 12 });
    trees.visible = true;
    expect(countOf(root)).toEqual({ draws: 2, triangles: 24 });
  });

  it('grades a room by its own light, not the grounds’ hour: the night’s moonlit drain off while it is up, back on leaving', async () => {
    // (the grounds’ grade drains colour toward a moonlit blue by the hour; a shop lit by its lamps took it at
    // night and went grey, and by day stood at its own saturated orange: the hour reached the room)
    const graded = [];
    const scene = new THREE.Scene();
    const host = createRoomHost({ rt: null, scene, camera: new THREE.PerspectiveCamera(), house: null, load: async () => roomOf(), grade: (inside) => graded.push(inside) });
    await host.enter('test', { walk: false });
    expect(graded.at(-1)).toBe(true);
    host.leave();
    expect(graded.at(-1)).toBe(false);
  });

  it('leaves a room standing out in the world on the grounds’ grade', async () => {
    const graded = [];
    const host = createRoomHost({ rt: null, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), house: null, load: async () => roomOf({ origin: [0, 0, 0] }), grade: (inside) => graded.push(inside) });
    await host.enter('test', { walk: false });
    expect(graded.includes(true)).toBe(false);
  });
});

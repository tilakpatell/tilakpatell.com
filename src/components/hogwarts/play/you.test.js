import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

// (the cast's figure is a download: a stand-in group here, the calls it takes counted)
const worn = [];
vi.mock('../cast/figures', () => ({
  figure: (name, opts = {}) => {
    worn.push(name);
    const group = new THREE.Group();
    return { group, house: opts.house ?? null, ready: Promise.resolve(true), set: vi.fn(), tick: vi.fn(), dispose: vi.fn() };
  },
  studentFor: (seed) => `student-${'abcdef'[seed % 6]}`,
}));

const { createYou, ownSeed } = await import('./you');
const flat = { floorAt: () => 0 };
const stage = () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100);
  camera.position.set(0, 1.45, 0);
  return { scene, camera, you: createYou({ rt: null, scene, camera }) };
};
const foot = { feet: [0, 0, 0], yaw: 0, vx: 0, vz: -2, world: flat };

describe('you, from behind', () => {
  it('opens behind you: the picture from back and above, the figure at your feet facing the way you look', () => {
    const { camera, you } = stage();
    expect(you.seen).toBe('third');
    const back = you.frame(1 / 60, foot);
    expect(camera.position.z).toBeGreaterThan(2);
    expect(camera.position.y).toBeGreaterThan(1.45);
    expect(you.group.visible).toBe(true);
    expect(you.group.position.toArray()).toEqual([0, 0, 0]);
    expect(you.group.rotation.y).toBeCloseTo(Math.PI);
    // …and the play's camera is at the eye again for the next step
    back();
    expect(camera.position.toArray()).toEqual([0, 1.45, 0]);
    expect(camera.quaternion.toArray()).toEqual([0, 0, 0, 1]);
  });

  it('goes to your own eyes on a turn, where nothing of you is drawn and the camera is left alone', () => {
    const { camera, you } = stage();
    you.frame(1 / 60, foot)();
    expect(you.turn()).toBe('first');
    for (let i = 0; i < 90; i++) you.frame(1 / 60, foot)();
    you.frame(1 / 60, foot);
    expect(you.group.visible).toBe(false);
    expect(camera.position.toArray()).toEqual([0, 1.45, 0]);
    expect(you.turn()).toBe('third');
  });

  it('cuts to the world’s own shot, and glides in when you’re only held', () => {
    const { camera, you } = stage();
    you.frame(1 / 60, foot)();
    you.frame(1 / 60, false);
    expect(you.group.visible).toBe(false);
    expect(camera.position.toArray()).toEqual([0, 1.45, 0]);
    // (back on foot, it eases out behind you again)
    for (let i = 0; i < 90; i++) you.frame(1 / 60, foot)();
    you.frame(1 / 60, null);
    expect(you.group.visible).toBe(false);
    expect(camera.position.z).toBeGreaterThan(0.5);
  });

  it('sits on the broom when you fly, further off', () => {
    const { camera, you } = stage();
    const seat = new THREE.Group();
    seat.position.set(0, 30, 0);
    camera.position.set(0, 30.78, 0);
    you.frame(1 / 60, { seat, world: flat });
    expect(you.group.position.y).toBeLessThan(30);
    expect(camera.position.z).toBeGreaterThan(4);
  });

  it('isn’t drawn with your back to a wall', () => {
    const { you } = stage();
    you.frame(1 / 60, { ...foot, world: { ...flat, bounds: { x0: -3, x1: 3, z0: -3, z1: 0.3 } } });
    expect(you.group.visible).toBe(false);
  });

  it('wears your house, and is dressed again once you are sorted, in the same group the world holds', async () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100);
    let house = null;
    const you = createYou({ rt: null, scene, camera, house: () => house });
    const group = you.group;
    you.frame(1 / 60, foot)();
    expect(group.children[0].parent).toBe(group);
    const first = group.children[0];
    house = 'slytherin';
    you.frame(1 / 60, foot)();
    await Promise.resolve();
    await Promise.resolve();
    expect(you.group).toBe(group);
    expect(group.children).toHaveLength(1);
    expect(group.children[0]).not.toBe(first);
  });

  it('is one of the school’s students, the same one each visit and when dressed again', async () => {
    const store = new Map();
    const local = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    const seed = ownSeed(local);
    expect(ownSeed(local)).toBe(seed);
    expect(ownSeed({ getItem: () => { throw new Error('blocked'); } })).toBe(0);
    expect(ownSeed(null)).toBe(0);
    let house = null;
    worn.length = 0;
    const you = createYou({ rt: null, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), house: () => house, seed: 4 });
    house = 'ravenclaw';
    you.frame(1 / 60, foot)();
    expect(worn).toEqual(['student-e', 'student-e']);
  });
});

describe('you on your broom', async () => {
  const { seatDrop, PELVIS } = await import('./you');
  it('puts the seat under your hips as the sitting clip has them, easing there, and a guess until it can measure', () => {
    expect(seatDrop(null, null, 1 / 60)).toBe(0.5);
    expect(seatDrop(null, 0.3, 1 / 60)).toBeCloseTo(0.3 - PELVIS);
    let d = 0.5;
    for (let i = 0; i < 120; i++) d = seatDrop(d, 0.3, 1 / 60);
    expect(d).toBeCloseTo(0.3 - PELVIS, 3);
    // (a frame's breath moves it a little, never at once)
    expect(seatDrop(0.22, 0.4, 1 / 60)).toBeLessThan(0.26);
  });
});

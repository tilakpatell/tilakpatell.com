import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { expose, filmFace, puffField, readLight } from './film';

const canvas = { width: 8, height: 8 };

const world = () => {
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xffd0a0, 1.4);
  sun.position.set(30, 60, 0);
  sun.target.position.set(0, 0, 0);
  const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x3d4a2c, 0.6);
  scene.add(sun, sun.target, hemi);
  const renderer = { toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.8 };
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
  return { scene, renderer, camera };
};

describe('readLight', () => {
  it('reads the light from the scene’s own lights', () => {
    const { scene, renderer } = world();
    const { sun, ambient, toneMapping, exposure } = readLight({ scene, renderer });
    expect(sun.colour).toBe('#ffd0a0');
    expect(sun.intensity).toBeCloseTo(1.4);
    // (the way it points: from the light toward its target, normalised)
    expect(Math.hypot(...sun.dir)).toBeCloseTo(1, 2);
    expect(sun.dir[1]).toBeCloseTo(60 / Math.hypot(30, 60), 3);
    expect(ambient.colour).toBe('#dfe8ff');
    expect(ambient.intensity).toBeCloseTo(0.6);
    expect(toneMapping).toBe(THREE.ACESFilmicToneMapping);
    expect(exposure).toBeCloseTo(0.8);
  });

  it('finds the brightest sun wherever it hangs, a group’s included', () => {
    const scene = new THREE.Scene();
    const rig = new THREE.Group();
    rig.position.set(0, 10, 0);
    const dim = new THREE.DirectionalLight(0x0000ff, 0.2);
    const bright = new THREE.DirectionalLight(0xff0000, 2);
    bright.position.set(0, 20, 0);
    rig.add(dim, bright, bright.target);
    bright.target.position.set(0, 0, 0);
    scene.add(rig);
    const { sun, ambient } = readLight({ scene, renderer: null });
    expect(sun.colour).toBe('#ff0000');
    expect(sun.dir).toEqual([0, 1, 0]);
    expect(ambient.intensity).toBe(0);
  });
});

describe('filmFace', () => {
  it('holds the camera where it is put, with its lens, by default', () => {
    const { scene, renderer, camera } = world();
    const face = filmFace({ id: 'x', scene, camera, renderer });
    face.view([0, 10, 20], [0, 10, 0], 40);
    expect(camera.position.toArray()).toEqual([0, 10, 20]);
    expect(camera.fov).toBe(40);
    const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    expect(ahead.z).toBeCloseTo(-1);
    // (null gives the camera back: nothing is moved)
    face.view(null);
    expect(camera.position.toArray()).toEqual([0, 10, 20]);
  });

  it('opens on 0 s and steps nothing for a world that gives no open or step', async () => {
    const { scene, camera } = world();
    const face = filmFace({ id: 'x', scene, camera });
    expect(await face.open({ hour: 12 })).toBe(0);
    expect(() => face.step(0.04)).not.toThrow();
    await face.settle();
  });

  it('hands open, step, settle and act to the world’s own', async () => {
    const { scene, camera } = world();
    const seen = [];
    const face = filmFace({
      id: 'x',
      scene,
      camera,
      open: (o) => (seen.push(['open', o.hour]), 7.5),
      step: (dt) => seen.push(['step', dt]),
      settle: async () => seen.push(['settle']),
      act: async (name) => seen.push(['act', name]),
    });
    expect(await face.open({ hour: 19 })).toBe(7.5);
    face.step(0.05);
    await face.settle();
    await face.act('dock');
    expect(seen).toEqual([['open', 19], ['step', 0.05], ['settle'], ['act', 'dock']]);
  });

  it('refuses an act the world doesn’t have', async () => {
    const { scene, camera } = world();
    await expect(filmFace({ id: 'x', scene, camera }).act('dock')).rejects.toThrow(/no acts/);
  });

  it('puts puffs in the scene when asked and takes them away again', () => {
    const { scene, renderer, camera } = world();
    const face = filmFace({ id: 'x', scene, camera, renderer });
    const before = scene.children.length;
    face.puffs(true, { kind: 'cloud', around: [0, 100, 0], to: [0, 0, -300], canvas });
    expect(scene.children.length).toBe(before + 1);
    const cloud = scene.getObjectByName('film:cloud');
    expect(cloud.children.length).toBeGreaterThan(10);
    // (a plain renderer’s are plain sprites)
    expect(cloud.children[0].material.isSpriteMaterial).toBe(true);
    // (drawn after whatever is blended, the group sorted on as well as its sprites)
    expect([cloud.renderOrder, cloud.children[0].renderOrder]).toEqual([5000, 5000]);
    face.puffs(false);
    expect(scene.children.length).toBe(before);
  });

  it('changes only the fade of a set asked for again in the same place', () => {
    const { scene, renderer, camera } = world();
    const face = filmFace({ id: 'x', scene, camera, renderer });
    face.puffs(true, { kind: 'steam', around: [1, 2, 3], canvas });
    const sprite = scene.getObjectByName('film:steam').children[0];
    const full = sprite.material.opacity;
    face.puffs(true, { kind: 'steam', around: [1, 2, 3], level: 0.5, canvas });
    expect(scene.getObjectByName('film:steam').children[0]).toBe(sprite);
    expect(sprite.material.opacity).toBeCloseTo(full * 0.5);
  });

  it('keeps one set a kind: asking again swaps it, and steam leaves the cloud be', () => {
    const { scene, renderer, camera } = world();
    const face = filmFace({ id: 'x', scene, camera, renderer });
    face.puffs(true, { kind: 'cloud', around: [0, 100, 0], to: [0, 0, -300], canvas });
    const cloud = scene.children.length;
    face.puffs(true, { kind: 'steam', around: [5, 5, 5], canvas });
    const both = scene.children.length;
    face.puffs(true, { kind: 'steam', around: [5, 5, 5], level: 0.5, canvas });
    expect(scene.children.length).toBe(both);
    face.puffs(false, { kind: 'steam' });
    expect(scene.children.length).toBe(cloud);
  });

  it('tints a set as asked', () => {
    const { scene, renderer, camera } = world();
    const face = filmFace({ id: 'x', scene, camera, renderer });
    face.puffs(true, { kind: 'cloud', around: [0, 100, 0], to: [0, 0, -300], canvas, tint: 0xd08040 });
    expect(scene.getObjectByName('film:cloud').children[0].material.color.getHex()).toBe(0xd08040);
  });

  it('is window.__FILM__ while exposed, and taken away only if it is still the one', () => {
    globalThis.window = {};
    const { scene, camera } = world();
    const a = filmFace({ id: 'a', scene, camera });
    const b = filmFace({ id: 'b', scene, camera });
    const hideA = expose(a);
    expect(window.__FILM__).toBe(a);
    const hideB = expose(b);
    hideA();
    expect(window.__FILM__).toBe(b);
    hideB();
    expect(window.__FILM__).toBeUndefined();
    delete globalThis.window;
  });
});

describe('puffField', () => {
  it('is the same field each time, so a film is the same each run', () => {
    const a = puffField('cloud', [0, 100, 0], [0, 0, -300]);
    expect(puffField('cloud', [0, 100, 0], [0, 0, -300])).toEqual(a);
  });

  it('thins the cloud along its way: dense at its start, gone before its end', () => {
    const f = puffField('cloud', [0, 100, 0], [0, 0, -300]);
    const near = f.filter((p) => p.s < 0.1);
    const far = f.filter((p) => p.s > 0.65);
    expect(near.length).toBeGreaterThan(5);
    expect(Math.min(...near.map((p) => p.opacity))).toBeGreaterThan(0.7);
    expect(far.every((p) => p.opacity === 0)).toBe(true);
  });

  it('scales the cloud’s width and its puffs together, for a shorter dive', () => {
    const one = puffField('cloud', [0, 100, 0], [0, 0, -300]);
    const half = puffField('cloud', [0, 100, 0], [0, 0, -300], 0.5);
    expect(half[3].size).toBeCloseTo(one[3].size / 2);
    expect(half.map((p) => p.opacity)).toEqual(one.map((p) => p.opacity));
  });

  it('gathers steam in a ball round its point, near enough to fill a frame', () => {
    const f = puffField('steam', [10, 2, -4]);
    expect(f.length).toBeGreaterThan(20);
    for (const p of f) {
      expect(Math.hypot(p.at[0] - 10, p.at[1] - 2, p.at[2] + 4)).toBeLessThan(14);
      expect(p.size).toBeGreaterThan(5);
    }
  });
});

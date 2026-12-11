import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { filmHook, puffField } from './devFilm';

const canvas = { width: 8, height: 8 };

const world = () => {
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xffd0a0, 1.4);
  sun.position.set(30, 60, 0);
  sun.target.position.set(0, 0, 0);
  const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x3d4a2c, 0.6);
  scene.add(sun, sun.target, hemi);
  const renderer = { toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.8 };
  const camera = new THREE.PerspectiveCamera();
  const calls = [];
  const grounds = {
    castle: { ready: Promise.resolve() },
    settle: async (o) => {
      calls.push(o);
    },
  };
  return { scene, renderer, camera, grounds, calls };
};

describe('filmHook', () => {
  it('reads the light from the scene’s own lights', () => {
    const { scene, renderer, camera, grounds } = world();
    const { sun, ambient, toneMapping, exposure } = filmHook({ grounds, scene, renderer, camera }).light();
    expect(sun.colour).toBe('#ffd0a0');
    expect(sun.intensity).toBeCloseTo(1.4);
    // (the way it points: from the light toward its target, normalised)
    const len = Math.hypot(...sun.dir);
    expect(len).toBeCloseTo(1, 2);
    expect(sun.dir[1]).toBeCloseTo(60 / Math.hypot(30, 60), 3);
    expect(ambient.colour).toBe('#dfe8ff');
    expect(ambient.intensity).toBeCloseTo(0.6);
    expect(toneMapping).toBe(THREE.ACESFilmicToneMapping);
    expect(exposure).toBeCloseTo(0.8);
  });

  it('settles by waiting on the grounds, on a yield the paused page clock cannot stop', async () => {
    const { scene, renderer, camera, grounds, calls } = world();
    await filmHook({ grounds, scene, renderer, camera }).settle();
    expect(calls).toHaveLength(1);
    expect(typeof calls[0].frame).toBe('function');
    expect(calls[0].alive()).toBe(true);
  });

  it('puts puffs in the scene when asked and takes them away again', () => {
    const { scene, renderer, camera, grounds } = world();
    const hook = filmHook({ grounds, scene, renderer, camera });
    const before = scene.children.length;
    hook.puffs(true, { kind: 'cloud', around: [0, 100, 0], to: [0, 0, -300], canvas });
    expect(scene.children.length).toBe(before + 1);
    expect(scene.getObjectByName('film:cloud').children.length).toBeGreaterThan(10);
    hook.puffs(false);
    expect(scene.children.length).toBe(before);
  });

  it('puts away the wand when asked to be bare', () => {
    const { scene, renderer, camera, grounds } = world();
    const seen = [];
    filmHook({ grounds, scene, renderer, camera, wand: { visible: (on) => seen.push(on) } }).bare();
    expect(seen).toEqual([false]);
  });

  it('changes only the fade of a set asked for again in the same place', () => {
    const { scene, renderer, camera, grounds } = world();
    const hook = filmHook({ grounds, scene, renderer, camera });
    hook.puffs(true, { kind: 'steam', around: [1, 2, 3], canvas });
    const sprite = scene.getObjectByName('film:steam').children[0];
    const full = sprite.material.opacity;
    hook.puffs(true, { kind: 'steam', around: [1, 2, 3], level: 0.5, canvas });
    expect(scene.getObjectByName('film:steam').children[0]).toBe(sprite);
    expect(sprite.material.opacity).toBeCloseTo(full * 0.5);
  });

  it('keeps one set a kind: asking again swaps it, and steam leaves the cloud be', () => {
    const { scene, renderer, camera, grounds } = world();
    const hook = filmHook({ grounds, scene, renderer, camera });
    hook.puffs(true, { kind: 'cloud', around: [0, 100, 0], to: [0, 0, -300], canvas });
    const cloud = scene.children.length;
    hook.puffs(true, { kind: 'steam', around: [5, 5, 5], canvas });
    const both = scene.children.length;
    hook.puffs(true, { kind: 'steam', around: [5, 5, 5], level: 0.5, canvas });
    expect(scene.children.length).toBe(both);
    hook.puffs(false, { kind: 'steam' });
    expect(scene.children.length).toBe(cloud);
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

  it('gathers steam in a ball round its point, near enough to fill a frame', () => {
    const f = puffField('steam', [10, 2, -4]);
    expect(f.length).toBeGreaterThan(20);
    for (const p of f) {
      expect(Math.hypot(p.at[0] - 10, p.at[1] - 2, p.at[2] + 4)).toBeLessThan(14);
      expect(p.size).toBeGreaterThan(5);
    }
  });
});

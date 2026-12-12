import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { filmOf, hookOf } from './devFilm';

const world = () => {
  const scene = new THREE.Scene();
  const renderer = { toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.8 };
  const camera = new THREE.PerspectiveCamera(52);
  const calls = [];
  const grounds = {
    clock: { t: 20.4, rate: 2 },
    castle: { ready: Promise.resolve() },
    settle: async (o) => calls.push(['settle', o]),
    setHour: (h) => calls.push(['hour', h]),
    setRate: (r) => calls.push(['rate', r]),
    step: (dt, o) => calls.push(['step', dt, o]),
  };
  return { scene, renderer, camera, grounds, calls };
};

describe('filmOf', () => {
  it('opens on the grounds’ hour held and still, the wand put away, and counts the steps taken', async () => {
    const { scene, renderer, camera, grounds, calls } = world();
    const shown = [];
    const face = filmOf({ grounds, scene, renderer, camera, wand: { visible: (on) => shown.push(on) } });
    // (the hour went from 19.9 to 20.4 at 2 × 1/60 an hour a second: 15 s of steps)
    expect(await face.open({ hour: 19.9 })).toBeCloseTo(15);
    expect(calls).toEqual([
      ['hour', 19.9],
      ['rate', 0],
    ]);
    expect(shown).toEqual([false]);
  });

  it('steps the grounds with nobody in them', () => {
    const { scene, renderer, camera, grounds, calls } = world();
    filmOf({ grounds, scene, renderer, camera }).step(0.05);
    expect(calls).toEqual([['step', 0.05, { at: null, act: false, awake: false }]]);
  });

  it('holds the camera through the world’s fixed view and sets its lens', () => {
    const { scene, renderer, camera, grounds } = world();
    const held = [];
    const face = filmOf({ grounds, scene, renderer, camera, view: (at, look) => held.push([at, look]) });
    face.view([1, 2, 3], [4, 5, 6], 36);
    expect(held).toEqual([[[1, 2, 3], [4, 5, 6]]]);
    expect(camera.fov).toBe(36);
  });

  it('settles by waiting on the grounds, on a yield the paused page clock cannot stop', async () => {
    const { scene, renderer, camera, grounds, calls } = world();
    await filmOf({ grounds, scene, renderer, camera }).settle();
    expect(calls).toHaveLength(1);
    expect(typeof calls[0][1].frame).toBe('function');
    expect(calls[0][1].alive()).toBe(true);
  });

  it('begins the arrival at the station and puts its black away', async () => {
    const { scene, renderer, camera, grounds } = world();
    const veil = new THREE.Mesh();
    veil.renderOrder = 10000;
    scene.add(veil);
    const begun = [];
    const w = { arrival: { start: (at) => begun.push(at), opening: Promise.resolve() } };
    const face = filmOf({ world: w, grounds, scene, renderer, camera });
    await face.act('station');
    expect(begun).toEqual(['station']);
    veil.visible = true;
    expect(veil.visible).toBe(false);
    await face.act('opening');
    await expect(face.act('lawn')).rejects.toThrow(/no act/);
  });
});

describe('hookOf', () => {
  it('gives __HOGWARTS__ the face’s own settle, light and puffs, and puts the wand away when bare', () => {
    const { scene, renderer, camera, grounds } = world();
    const face = filmOf({ grounds, scene, renderer, camera });
    const seen = [];
    const hook = hookOf(face, { visible: (on) => seen.push(on) });
    expect(hook.settle).toBe(face.settle);
    expect(hook.light).toBe(face.light);
    expect(hook.puffs).toBe(face.puffs);
    hook.bare();
    expect(seen).toEqual([false]);
  });
});

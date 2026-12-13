import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

// (a stand-in for the party itself: what the stage asks of it, and whether it's let go)
const made = [];
vi.mock('./heroset', () => ({
  buildVenue: async () => {
    const v = { scene: new THREE.Scene(), spots: {}, setPower: () => {}, setCalm: vi.fn(), dispose: vi.fn() };
    // (sixteen things and a light, one of them hidden till it's wanted, and a group with a lamp in it)
    const box = new THREE.BoxGeometry();
    for (let i = 0; i < 16; i++) v.scene.add(new THREE.Mesh(box, new THREE.MeshBasicMaterial()));
    v.scene.children[3].visible = false;
    v.scene.add(new THREE.PointLight());
    const lamp = new THREE.Group();
    lamp.add(new THREE.PointLight());
    v.scene.add(lamp);
    made.push(v);
    return v;
  },
}));

const { AWAY, WARM_PARTS, createHeroStage } = await import('./herostage');

const stageAt = (detail) => createHeroStage({ renderer: {}, camera: new THREE.PerspectiveCamera(), env: null, detail });
// (the venue is built after a painted frame, so the loading overlay says so first, and is the
// party's once its shaders are compiled: a few frames' time, gpuWork's FRAME_WAIT each at most)
const settle = () => vi.advanceTimersByTimeAsync(500);

describe('the party, kept or let go', () => {
  beforeEach(() => {
    made.length = 0;
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('lets the party go a while after you leave it, on low detail', async () => {
    const stage = stageAt('low');
    stage.start({ skip: true });
    await settle();
    expect(made).toHaveLength(1);
    stage.stop();
    await vi.advanceTimersByTimeAsync(AWAY - 1000);
    expect(made[0].dispose).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2000);
    expect(made[0].dispose).toHaveBeenCalledTimes(1);
    // (and makes it afresh for the next visit)
    stage.start({ skip: true });
    await settle();
    expect(made).toHaveLength(2);
    stage.dispose();
  });

  it('keeps it for a visit back in time, and on any other detail', async () => {
    const low = stageAt('low');
    low.start({ skip: true });
    await settle();
    low.stop();
    await vi.advanceTimersByTimeAsync(AWAY / 2);
    low.start({ skip: true });
    await vi.advanceTimersByTimeAsync(AWAY * 2);
    expect(made).toHaveLength(1);
    expect(made[0].dispose).not.toHaveBeenCalled();
    low.dispose();

    const high = stageAt('high');
    high.start({ skip: true });
    await settle();
    high.stop();
    await vi.advanceTimersByTimeAsync(AWAY * 2);
    expect(made[1].dispose).not.toHaveBeenCalled();
    high.dispose();
  });
});

describe('no flashing', () => {
  beforeEach(() => {
    made.length = 0;
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('tells the party when the switch is turned, and a party made later as it’s made', async () => {
    const stage = stageAt('high');
    stage.calm(true);
    stage.start({ skip: true });
    await settle();
    expect(made[0].setCalm).toHaveBeenLastCalledWith(true);
    stage.calm(false);
    expect(made[0].setCalm).toHaveBeenLastCalledWith(false);
    stage.dispose();
  });

  it('never flashes under reduced motion, whatever the switch says', async () => {
    const stage = createHeroStage({ renderer: {}, camera: new THREE.PerspectiveCamera(), env: null, detail: 'high', reduced: true });
    stage.start({ skip: true });
    await settle();
    stage.calm(false);
    expect(made[0].setCalm).toHaveBeenLastCalledWith(true);
    stage.dispose();
  });
});

describe('the party drawn once before the boom', () => {
  beforeEach(() => {
    made.length = 0;
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('draws it a part at a time out of sight, a light never hidden, and leaves it as it was', async () => {
    const seen = [];
    const warm = (scene) => {
      const things = scene.children.filter((o) => o.isMesh);
      let lights = 0;
      scene.traverseVisible((o) => o.isLight && (lights += 1));
      seen.push({ shown: things.filter((o) => o.visible).length, light: lights === 2 });
    };
    const stage = createHeroStage({ renderer: {}, camera: new THREE.PerspectiveCamera(), env: null, detail: 'high', warm });
    stage.start({ skip: true });
    await vi.advanceTimersByTimeAsync(5000);
    expect(seen.length).toBe(WARM_PARTS);
    // (each part its own two things, the hidden one shown in its part, both lights on throughout)
    expect(seen.every((d) => d.shown === 16 / WARM_PARTS && d.light)).toBe(true);
    const scene = made[0].scene;
    expect(scene.children.filter((o) => o.isMesh && o.visible).length).toBe(15);
    expect(scene.children[3].visible).toBe(false);
    stage.dispose();
  });
});

describe('the entry held for the clip first', () => {
  beforeEach(() => {
    made.length = 0;
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('waits at its very start while held, and counts down once let go', async () => {
    const told = [];
    const stage = createHeroStage({ renderer: {}, camera: new THREE.PerspectiveCamera(), env: null, detail: 'high', tell: (e) => e.type === 'cue' && told.push(e.n) });
    stage.start({ skip: false });
    stage.hold(true);
    for (let i = 0; i < 40; i++) stage.frame(0.05, 0.05);
    expect(new Set(told)).toEqual(new Set([5]));
    stage.hold(false);
    for (let i = 0; i < 40; i++) stage.frame(0.05, 0.05);
    expect(told).toContain(4);
    // (a new entry starts unheld)
    stage.hold(true);
    stage.start({ skip: false });
    told.length = 0;
    for (let i = 0; i < 30; i++) stage.frame(0.05, 0.05);
    expect(told).toContain(4);
    stage.dispose();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

// (a stand-in for the party itself: what the stage asks of it, and whether it's let go)
const made = [];
vi.mock('./heroset', () => ({
  buildVenue: async () => {
    const v = { scene: new THREE.Scene(), spots: {}, setPower: () => {}, setCalm: vi.fn(), dispose: vi.fn() };
    made.push(v);
    return v;
  },
}));

const { AWAY, createHeroStage } = await import('./herostage');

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

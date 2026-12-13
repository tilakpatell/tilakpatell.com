import { beforeEach, describe, expect, it, vi } from 'vitest';
import incursion, { forgetArrival } from './module';
import { WORLD_MB } from '../../worlds/worlds';
import { APPROACH, FROM, SHOW_LENGTH, gapOf } from './rules';

// the drawing, stood in for (its API as scene.js's createIncursion returns it)
const api = { ready: Promise.resolve(true), render: vi.fn(), resize: vi.fn(), dispose: vi.fn() };
vi.mock('./scene', () => ({ createIncursion: vi.fn(() => api) }));

const fakeRt = () => {
  const emitted = [];
  return { emitted, events: { emit: (type, data) => emitted.push({ type, ...data }) }, gfx: { renderer: {}, post: vi.fn() }, invalidate: vi.fn() };
};
const last = () => api.render.mock.calls.at(-1)[0];
const run = (world, seconds, dt = 0.05) => {
  for (let t = 0; t < seconds; t += dt) world.step(dt);
  world.draw({ dt });
};

describe('the incursion module', () => {
  beforeEach(() => {
    api.render.mockClear();
    api.dispose.mockClear();
    forgetArrival();
  });

  it('is a nodes module that weighs what the page’s budget says, and makes a whole world', async () => {
    expect(incursion).toMatchObject({ id: 'incursion', shading: 'nodes', mb: WORLD_MB['/avengers'] });
    const world = await incursion.create(fakeRt(), { sep: 0.5 });
    await world.ready;
    world.resize(1440, 900);
    expect(api.resize).toHaveBeenCalledWith(1440, 900);
    world.dispose();
    expect(api.dispose).toHaveBeenCalled();
  });

  it('comes together from far apart on arrival, once a visit, and lands on the reading', async () => {
    const world = await incursion.create(fakeRt(), { sep: 0.5 });
    world.draw({ dt: 0 });
    expect(last().gap).toBeCloseTo(FROM);
    run(world, APPROACH + 0.5);
    expect(last().gap).toBeCloseTo(gapOf(0.5));
    world.dispose();
    const again = await incursion.create(fakeRt(), { sep: 0.5 });
    again.draw({ dt: 0 });
    expect(last().gap).toBeCloseTo(gapOf(0.5));
    again.dispose();
  });

  it('stands still at the reading with less motion: no approach, no drift, a frame only when asked', async () => {
    const world = await incursion.create(fakeRt(), { sep: 1, reduced: true });
    world.draw({ dt: 0 });
    expect(last().gap).toBeCloseTo(gapOf(1));
    run(world, 3);
    expect(last()).toMatchObject({ t: 0, drift: 0 });
    expect(world.wants()).toBe(false);
    world.update({ sep: 0, reduced: true });
    expect(world.wants()).toBe(true);
    world.draw({ dt: 0 });
    expect(last().gap).toBeCloseTo(gapOf(0));
    // (and the showing is the page's still, never played here)
    world.update({ sep: 0, reduced: true, midnight: 1 });
    expect(world.showing).toBe(null);
    world.dispose();
  });

  it('plays midnight to the white and back to the reading, telling the page, and moves no clock', async () => {
    const rt = fakeRt();
    const world = await incursion.create(rt, { sep: 1 });
    run(world, APPROACH + 1);
    const flash = { current: { style: { opacity: '', background: '' }, dataset: {} } };
    const inked = [];
    world.update({ sep: 1, midnight: 1, flash });
    expect(world.showing).toBe('in');
    let whitest = 0;
    let blackest = 0;
    let deepest = Infinity;
    for (let t = 0; t < SHOW_LENGTH + 2; t += 0.05) {
      world.step(0.05);
      world.draw({ dt: 0.05 });
      whitest = Math.max(whitest, last().veil);
      if (flash.current.dataset.veil === 'white') inked.push(last().veil);
      blackest = Math.max(blackest, last().black);
      deepest = Math.min(deepest, last().gap);
    }
    expect(whitest).toBe(1);
    expect(blackest).toBe(1);
    expect(deepest).toBeLessThan(-0.9);
    expect(last().gap).toBeCloseTo(gapOf(1));
    expect(world.showing).toBe(null);
    expect(flash.current.style.opacity).toBe('');
    expect(flash.current.style.background).toBe('');
    expect(inked.length).toBeGreaterThan(0);
    expect(Math.min(...inked)).toBeGreaterThan(0.45);
    expect(flash.current.dataset.veil).toBeUndefined();
    const phases = rt.emitted.filter((e) => e.type === 'showing').map((e) => e.phase);
    expect(phases).toEqual(['in', 'grind', 'burst', 'white', 'hold', 'dark', 'back', 'done']);
    world.dispose();
  });

  it('eases to a front won while the page is open, not jumping', async () => {
    const world = await incursion.create(fakeRt(), { sep: 0, reduced: false });
    run(world, APPROACH + 1);
    world.update({ sep: 1 });
    run(world, 0.1);
    const g = last().gap;
    expect(g).toBeGreaterThan(gapOf(0));
    expect(g).toBeLessThan(gapOf(1));
    world.dispose();
  });

  it('draws what it is told to hold, for the stills, and lets go', async () => {
    const world = await incursion.create(fakeRt(), { sep: 0 });
    world.hold({ gap: -0.5, burst: 0.4 });
    run(world, 1);
    expect(last()).toMatchObject({ gap: -0.5, burst: 0.4, veil: 0 });
    world.hold(null);
    world.draw({ dt: 0 });
    expect(last().gap).not.toBe(-0.5);
    world.dispose();
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { validateModule } from '../../runtime/module';
import { WORLD_MB } from '../worlds/worlds';
import deathStar, { askAgain, makeWorld, refuse, reset, whenUp } from './module';

// a stand-in for runtime/views.js: what the world asks of it, recorded
const fakeViews = () => {
  const calls = [];
  return {
    calls,
    frame: () => calls.push('frame'),
    flush: () => calls.push('flush'),
    enter: (el) => calls.push(['enter', el]),
    resize: () => calls.push('resize'),
    dispose: vi.fn(),
  };
};
const fakeRt = (gfx = { renderer: {}, lost: false }) => ({ gfx, invalidate: vi.fn() });
const make = (rt = fakeRt()) => {
  const views = fakeViews();
  const world = makeWorld(rt, { createViews: () => views, doc: null });
  return { world, views, rt };
};

afterEach(reset);

describe('the Death Star module', () => {
  it('is a nodes module the runtime takes, its size from the worlds’ table', () => {
    const mod = validateModule(deathStar);
    expect(mod).toMatchObject({ id: 'deathstar', shading: 'nodes', mb: WORLD_MB['/deathstar'], sharpness: 'own', calibrate: false, ratio: 1.75 });
  });

  it('makes a world with what the runtime draws with', () => {
    const { world, rt } = make();
    for (const k of ['resize', 'step', 'draw', 'dispose', 'wants', 'lowerQuality']) expect(typeof world[k], k).toBe('function');
    expect(world.renderer).toBe(rt.gfx.renderer);
  });

  it('runs each started picture a frame, in its own view, with its ms (16 first, at most 50)', () => {
    const { world, views } = make();
    const hero = [];
    const el = {};
    const t = world.tick((ms) => hero.push(ms), { el });
    world.step(0.016, {}, 1000);
    expect(hero).toEqual([]);
    expect(world.wants()).toBe(false);
    t.start();
    expect(world.wants()).toBe(true);
    world.step(0.016, {}, 1016);
    world.step(0.016, {}, 1033);
    world.step(0.05, {}, 1300);
    expect(hero).toEqual([16, 17, 50]);
    expect(views.calls).toContainEqual(['enter', el]);
    world.draw();
    expect(views.calls.at(-1)).toBe('flush');
  });

  it('stops a picture whose frame says false or throws, and the other draws on', () => {
    const { world } = make();
    const seen = [];
    const a = world.tick(() => {
      throw new Error('no');
    });
    const b = world.tick((ms) => seen.push(ms) && false);
    const c = world.tick((ms) => seen.push(`c${ms}`));
    a.start();
    b.start();
    c.start();
    world.step(0.016, {}, 1000);
    world.step(0.016, {}, 1016);
    expect(a.on).toBe(false);
    expect(b.on).toBe(false);
    expect(seen).toEqual([16, 'c16', 'c16']);
  });

  it('steps each picture’s quality with the governor’s level, and a new one starts at it', () => {
    const { world } = make();
    const levels = [];
    world.stage({ setLevel: (l) => levels.push(['a', l]) });
    world.lowerQuality(2);
    world.stage({ setLevel: (l) => levels.push(['b', l]) });
    expect(levels).toEqual([['a', 0], ['a', 2], ['b', 2]]);
  });

  it('steps down itself where every frame is too slow for the governor to judge, as the old watchdog did', () => {
    const { world } = make();
    const levels = [];
    world.stage({ setLevel: (l) => levels.push(l) });
    world.tick(() => true).start();
    // (400 ms frames: the governor takes each for a pause; four of them over three seconds is a step)
    let now = 1000;
    const frames = (n, every) => {
      for (let i = 0; i < n; i++) world.step(0.016, {}, (now += every));
    };
    frames(9, 400);
    expect(levels).toEqual([0, 1]);
    // (a gap over a second starts the count again)
    frames(1, 2000);
    frames(7, 400);
    expect(levels).toEqual([0, 1]);
    frames(2, 400);
    expect(levels).toEqual([0, 1, 2]);
    frames(20, 400);
    expect(world.level).toBe(2);
    // (the governor can't climb back past it; smooth frames never step)
    world.lowerQuality(0);
    expect(world.level).toBe(2);
    const calm = make();
    calm.world.tick(() => true).start();
    for (let t = 1000; t < 9000; t += 16) calm.world.step(0.016, {}, t);
    expect(calm.world.level).toBe(0);
  });

  it('tells a picture its context went when the world goes with the canvas lost', () => {
    const { world, views } = make(fakeRt({ renderer: {}, lost: true }));
    const s = { lose: vi.fn(), dispose: vi.fn() };
    world.stage(s);
    world.dispose();
    expect(s.lose).toHaveBeenCalled();
    expect(s.dispose).toHaveBeenCalled();
    expect(views.dispose).toHaveBeenCalled();
  });

  it('hands the world to the pictures waiting for it, and at once to one that asks after', async () => {
    const views = fakeViews();
    const early = whenUp();
    vi.doMock('../../runtime/views', () => ({ createViews: () => views }));
    const world = await deathStar.create(fakeRt());
    expect(await early).toBe(world);
    expect(await whenUp()).toBe(world);
    world.dispose();
    vi.doUnmock('../../runtime/views');
  });

  it('refuses the pictures waiting when the page says the world won’t come, until it may again', async () => {
    const early = whenUp();
    refuse('no 3D');
    await expect(early).rejects.toThrow('no 3D');
    await expect(whenUp()).rejects.toThrow('no 3D');
    askAgain();
    const later = whenUp();
    vi.doMock('../../runtime/views', () => ({ createViews: () => fakeViews() }));
    const world = await deathStar.create(fakeRt());
    expect(await later).toBe(world);
    world.dispose();
    vi.doUnmock('../../runtime/views');
  });
});

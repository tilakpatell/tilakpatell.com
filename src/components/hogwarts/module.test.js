import { describe, expect, it, vi } from 'vitest';

// (the grounds are baked and drawn in the browser; here a stand-in with the
// same face answers for them: a flat lawn, the castle’s one wall, one door)
const DOOR_AT = [10, 0];
let doorAct = null;
let doorTo = null; // (the room the stand-in's door goes into)
let gates = []; // (the shut gates' boxes)
let reflected = 0;
vi.mock('./world/grounds', () => ({
  createGrounds: async (rt, { scene, after }) => {
    globalThis.__groundsAfter = after;
    const { Group } = await import('three');
    const lawn = new Group();
    scene.add(lawn);
    let hour = 19.9;
    let week = 1;
    return {
      passes: [],
      castle: { colliders: [{ id: 'wall', kind: 'box', at: [0, -20], w: 40, d: 2, turn: 0 }] },
      doors: { colliders: () => gates },
      get hour() {
        return hour;
      },
      get clock() {
        return { t: hour, rate: 1 };
      },
      groundAt: () => 2,
      setHour: (h) => (hour = h),
      pass: () => {},
      setCold: () => {},
      setWeek: (w) => (week = w),
      beforeDraw: () => (reflected += 1),
      step(dt, { at, act }) {
        const by = at && Math.hypot(at[0] - DOOR_AT[0], at[2] - DOOR_AT[1]) < 3;
        if (by && act) doorAct?.();
        return { prompt: by ? { key: 'E', verb: 'Go in', name: 'The Great Hall' } : null, to: by ? doorTo : null, enter: null, toast: by && act ? 'Locked. Not today.' : null };
      },
      stats: () => ({ week }),
      dispose: vi.fn(),
    };
  },
}));
import { validateModule } from '../../runtime/module';
import { WORLD_MB } from '../worlds/worlds';
import hogwarts, { KEYS, SPAWN, solidsOf, startOf } from './module';
import { registerRoom, ROOMS } from './rooms/index';
import { placeById } from './rules/places';

// (`saved`: what tp-hogwarts holds; a visitor who has seen the arrival starts on the grounds)
const ARRIVED = { v: 1, data: { house: 'gryffindor', arrived: 1 } };
const fakeRt = (saved = ARRIVED) => {
  const emitted = [];
  const store = new Map(saved ? [['tp-hogwarts', saved.data]] : []);
  return {
    emitted,
    store,
    saves: { register: vi.fn(), get: (k, fallback = null) => (store.has(k) ? store.get(k) : fallback), set: (k, v) => store.set(k, v) },
    events: { emit: (type, data) => emitted.push({ type, ...data }) },
    input: { bind: vi.fn(), unbind: vi.fn() },
    quality: { tier: 'high' },
    gfx: { renderer: { render: vi.fn(), toneMappingExposure: 1, info: { render: {} } }, compile: () => Promise.resolve() },
  };
};
// an input snapshot holding `held` (action names) and pressing `pressed` (codes) this frame
const snap = (held = [], pressed = []) => ({ pressed: new Set(pressed), keys: new Set(), action: (n) => held.includes(n), pointer: { drag: null }, stick: { x: 0, y: 0 } });

describe('Hogwarts, the world module', () => {
  it('keeps the module contract, on the node renderer, its download what WORLD_MB says', () => {
    expect(() => validateModule(hogwarts)).not.toThrow();
    expect(hogwarts).toMatchObject({ id: 'hogwarts', shading: 'nodes' });
    expect(hogwarts.mb).toBe(WORLD_MB['/hogwarts']);
    expect(hogwarts.label).toMatch(/Hogwarts/);
  });

  it('makes a world with everything the runtime asks of one, and binds the walk’s keys', async () => {
    const rt = fakeRt();
    const world = await hogwarts.create(rt, {});
    for (const k of ['draw', 'resize', 'dispose', 'step', 'anchor', 'go', 'stick', 'enter', 'leave']) expect(typeof world[k]).toBe('function');
    expect(rt.input.bind.mock.calls[0][0]).toMatchObject({ forward: KEYS.forward, act: KEYS.act });
    world.resize(800, 600);
    world.step(1 / 60, snap());
    const before = reflected;
    world.draw({ renderer: rt.gfx.renderer });
    expect(rt.gfx.renderer.render).toHaveBeenCalled();
    expect(reflected).toBe(before + 1);
    expect(world.anchor()).toHaveLength(3);
    world.dispose();
    expect(rt.input.unbind).toHaveBeenCalled();
    expect(world.grounds.dispose).toHaveBeenCalled();
  });

  it('starts you on the lawn, or where the address says, at the hour it says', () => {
    expect(startOf(null)).toMatchObject({ at: SPAWN.at, yaw: SPAWN.yaw });
    expect(startOf('noon').hour).toBe(12.5);
    expect(startOf('owlery').at).toEqual(placeById('owlery').at);
    expect(startOf('nowhere-at-all').at).toEqual(SPAWN.at);
  });

  it('stands you on the grounds’ floor and stops you at the castle’s wall', async () => {
    const rt = fakeRt();
    const world = await hogwarts.create(rt, {});
    world.walker.place([0, -16], 0);
    // (walking north, into the wall at z = −20, two metres thick)
    for (let i = 0; i < 240; i++) world.step(1 / 60, snap(['forward']));
    expect(world.walker.state.z).toBeGreaterThan(-19.2);
    expect(world.anchor()[1]).toBeCloseTo(2 + 1.45, 1);
    world.dispose();
  });

  it('tracks the broom’s position and heading on the map, then follows the walker again', async () => {
    const world = await hogwarts.create(fakeRt(), {});
    world.walker.place([30, 60], 0);
    world.broom.mount([90, -50], -Math.PI / 2);
    expect(world.map().me).toMatchObject({ x: 90, z: -50, dx: 1, moving: false });
    world.broom.rider = { ...world.broom.rider, p: [96, 12, -50], spd: 8 };
    expect(world.map().me).toMatchObject({ x: 96, z: -50, moving: true });
    const match = world.quidditch.start({ at: [120, 5, -40], yaw: Math.PI / 2 });
    world.quidditch.match = { ...match, you: { ...match.you, p: [3, 10, 8], yaw: 0, spd: 4 } };
    const marker = world.map().me;
    expect(marker.x).toBeCloseTo(128);
    expect(marker.z).toBeCloseTo(-43);
    expect(marker.dx).toBeCloseTo(1);
    world.quidditch.stop();
    world.broom.off();
    expect(world.map().me).toMatchObject({ x: 30, z: 60, dz: -1 });
    world.dispose();
  });

  it('offers a door’s prompt in reach, takes it on E, and passes on what the door says', async () => {
    const rt = fakeRt();
    const world = await hogwarts.create(rt, {});
    world.attached();
    world.walker.place(DOOR_AT, 0);
    world.step(1 / 60, snap());
    expect(rt.emitted.filter((e) => e.type === 'near').at(-1)).toMatchObject({ door: { label: 'The Great Hall', verb: 'Go in', key: 'E' } });
    world.step(1 / 60, snap([], ['KeyE']));
    expect(rt.emitted.at(-1)).toMatchObject({ type: 'toast', text: 'Locked. Not today.' });
    // (the prompt’s own button does what E does)
    let taken = 0;
    doorAct = () => (taken += 1);
    world.go();
    world.step(1 / 60, snap());
    expect(taken).toBe(1);
    doorAct = null;
    world.walker.place([60, 60], 0);
    world.step(1 / 60, snap());
    expect(rt.emitted.filter((e) => e.type === 'near').at(-1)).toMatchObject({ door: null });
    world.dispose();
  });

  it('fetches a room’s code as its door’s prompt shows, once, ahead of the key', async () => {
    const rt = fakeRt();
    const world = await hogwarts.create(rt, {});
    world.attached();
    const load = vi.fn(async () => ({ default: { build: () => null } }));
    registerRoom('test-ahead', { name: 'A room fetched ahead', load });
    doorTo = 'test-ahead';
    world.walker.place([60, 60], 0);
    world.step(1 / 60, snap());
    expect(load).not.toHaveBeenCalled();
    // (into reach: the prompt shows, and the loader is asked in that frame, no key pressed)
    world.walker.place(DOOR_AT, 0);
    world.step(1 / 60, snap());
    expect(rt.emitted.filter((e) => e.type === 'near').at(-1)).toMatchObject({ door: { label: 'The Great Hall' } });
    expect(load).toHaveBeenCalledTimes(1);
    // (stood there, gone and come back: not asked again)
    for (let i = 0; i < 5; i++) world.step(1 / 60, snap());
    world.walker.place([60, 60], 0);
    world.step(1 / 60, snap());
    world.walker.place(DOOR_AT, 0);
    world.step(1 / 60, snap());
    expect(load).toHaveBeenCalledTimes(1);
    // (a door with no room, and a loader that fails: quiet)
    doorTo = null;
    world.walker.place([60, 60], 0);
    world.step(1 / 60, snap());
    registerRoom('test-gone', { name: 'A room that is not there', load: () => Promise.reject(new Error('gone')) });
    doorTo = 'test-gone';
    world.walker.place(DOOR_AT, 0);
    expect(() => world.step(1 / 60, snap())).not.toThrow();
    doorTo = null;
    delete ROOMS['test-ahead'];
    delete ROOMS['test-gone'];
    world.dispose();
  });

  it('walks into a shut gate, and through it the frame it opens, the walls near it kept between', async () => {
    const rt = fakeRt();
    const world = await hogwarts.create(rt, {});
    world.attached();
    // (a gate across the way north of you, well clear of the castle's wall)
    gates = [{ id: 'test-gate', kind: 'box', at: [100, 96], w: 8, d: 0.6, turn: 0 }];
    world.walker.place([100, 100], 0);
    for (let i = 0; i < 240; i++) world.step(1 / 60, snap(['forward']));
    expect(world.walker.state.z).toBeGreaterThan(96);
    // (opened: the same frames carry you through, with no step in between to look again but the gate's own)
    gates = [];
    for (let i = 0; i < 240; i++) world.step(1 / 60, snap(['forward']));
    expect(world.walker.state.z).toBeLessThan(94);
    gates = [];
    world.dispose();
  });

  it('holds still under the page’s menu: no frame asked for, the ride’s boats waiting too, and frames again once let go', async () => {
    const rt = fakeRt();
    const world = await hogwarts.create(rt, {});
    world.attached();
    world.step(1 / 60, snap());
    expect(world.wants()).toBe(true);
    world.still(true);
    expect(world.wants()).toBe(false);
    // (a frame the runtime draws all the same, a resize's: the world is as it was after it, still held)
    world.step(1 / 60, snap());
    world.draw({ renderer: rt.gfx.renderer });
    expect(world.wants()).toBe(false);
    world.still(false);
    expect(world.wants()).toBe(true);
    // (the ride waits under it too, and goes on from where it stood: the time under the menu is not made up)
    world.arrive('station');
    world.step(0.1, snap(), 1000);
    const t = world.arrival.info().t;
    world.still(true);
    expect(world.wants()).toBe(false);
    world.still(false);
    world.step(1 / 60, snap(), 61000);
    expect(world.arrival.info().t - t).toBeCloseTo(1 / 60, 3);
    world.dispose();
  });

  it.each(['Escape', 'KeyE'])('leaves a room on %s and returns control to the grounds', async (key) => {
    const rt = fakeRt();
    const world = await hogwarts.create(rt, {});
    world.attached();
    const { Group } = await import('three');
    const disposed = vi.fn();
    registerRoom('test-hall', { name: 'A hall for the test', load: async () => ({ default: { build: () => ({ name: 'A hall for the test', group: new Group(), spawn: { at: [0, 0, 5], yaw: 0 }, floorAt: () => 0, colliders: [], floors: [], doors: [{ id: 'exit', at: [0, 5], to: 'out', verb: 'Leave' }], dispose: disposed }) } }) });
    world.walker.place([30, 30], 1);
    // (what was showing outside: the wand's and the broom's own hidden things stay hidden)
    const showing = world.scene.children.filter((o) => o.visible);
    expect(await world.enter('test-hall', 'great-doors')).toBe(true);
    expect(world.room).toBe('test-hall');
    expect(rt.emitted.filter((e) => e.type === 'room').at(-1)).toMatchObject({ id: 'test-hall', name: 'A hall for the test' });
    // (the grounds and the things on the lawn gone; what you carry, the lights and the room left)
    const inside = world.scene.children.filter((o) => o.visible && !o.isLight);
    expect(inside.some((o) => o.name.startsWith('hogwarts-'))).toBe(false);
    expect(showing.filter((o) => inside.includes(o)).length).toBeLessThan(showing.length / 2);
    expect(inside.some((o) => o.position.y < -1000)).toBe(true);
    expect(world.rooms.walker.state.z).toBe(5);
    world.step(1 / 60, snap([], [key]));
    expect(rt.emitted.filter((e) => e.type === 'menu')).toHaveLength(0);
    expect(world.room).toBeNull();
    expect(disposed).toHaveBeenCalled();
    expect(world.walker.state.x).toBe(30);
    expect(showing.every((o) => o.visible)).toBe(true);
    expect(world.scene.children.filter((o) => o.visible)).toHaveLength(showing.length);
    const returnZ = world.walker.state.z;
    world.step(1 / 60, snap(['forward']));
    expect(world.walker.state.z).not.toBe(returnZ);
    expect(await world.enter('no-such-room')).toBe(false);
    expect(rt.emitted.at(-1)).toMatchObject({ type: 'toast' });
    delete ROOMS['test-hall'];
    world.dispose();
  });

  it('says where you are to the page’s room of the other students: the grounds, then the room you’re in, where they’re still drawn', async () => {
    const world = await hogwarts.create(fakeRt(), {});
    world.attached();
    const said = [];
    world.online(() => ({ pose: (h, flags) => said.push([h, flags]), list: () => [] }));
    world.walker.place([30, 30], 0);
    world.step(1 / 60, snap([]));
    expect(said.at(-1)).toEqual([expect.objectContaining({ x: 30, z: 30, y: 0 }), { area: 'grounds', hero: 'gryffindor' }]); // (your house with it: the others see your trim)
    const { Group } = await import('three');
    registerRoom('test-den', { name: 'A den for the test', load: async () => ({ default: { build: () => ({ name: 'A den for the test', group: new Group(), spawn: { at: [0, 0, 5], yaw: 0 }, floorAt: () => 3, colliders: [], doors: [], bounds: { x0: -20, x1: 20, z0: -20, z1: 20 }, step() {}, dispose() {} }) } }) });
    expect(await world.enter('test-den', 'great-doors')).toBe(true);
    world.step(1 / 60, snap([]));
    // (in the room's own frame, on its floor; and the others' group left up in there, stood where the room is)
    expect(said.at(-1)).toEqual([expect.objectContaining({ x: 0, z: 5, y: 3 }), { area: 'test-den', hero: 'gryffindor' }]);
    const group = world.scene.getObjectByName('travellers');
    expect(group.visible).toBe(true);
    expect(group.position.y).toBeLessThan(-1000);
    world.leave();
    world.step(1 / 60, snap([]));
    expect(said.at(-1)[1]).toEqual({ area: 'grounds', hero: 'gryffindor' });
    expect(group.position.y).toBe(0);
    delete ROOMS['test-den'];
    world.dispose();
  });

  it('plays the arrival on a first visit, from the station, and opens at its beat for ?at=', async () => {
    const rt = fakeRt(null);
    const world = await hogwarts.create(rt, {});
    world.attached();
    expect(rt.emitted.find((e) => e.type === 'arrival')).toMatchObject({ on: true, part: 'station' });
    world.dispose();
    const back = fakeRt();
    const hall = await hogwarts.create(back, { at: 'hall' });
    hall.attached();
    hall.step(1 / 60, snap());
    expect(back.emitted.find((e) => e.type === 'arrival')).toMatchObject({ on: true, beat: 'hall' });
    hall.dispose();
  });

  it('plays the arrival the first time only: begun and left before its end, the next visit opens on the grounds', async () => {
    const rt = fakeRt(null);
    const first = await hogwarts.create(rt, {});
    first.attached();
    expect(first.arrival.active).toBe(true);
    // (left on the station's platform: nothing sorted, the ride never ended)
    first.step(1 / 60, snap());
    first.dispose();
    expect(rt.store.get('tp-hogwarts')).toMatchObject({ arrived: 0, house: null });
    const from = rt.emitted.length;
    const again = await hogwarts.create(rt, {});
    again.attached();
    again.step(1 / 60, snap());
    expect(again.arrival.active).toBe(false);
    expect(rt.emitted.slice(from).filter((e) => e.type === 'arrival' && e.on)).toHaveLength(0);
    // (and the Menu's “The arrival” plays it again)
    again.arrive();
    expect(again.arrival.active).toBe(true);
    again.dispose();
  });

  it('says it has been heard once what it held is out, so the page shows one HUD, not one and then the other', async () => {
    const rt = fakeRt(null);
    const world = await hogwarts.create(rt, {});
    expect(rt.emitted.some((e) => e.type === 'heard')).toBe(false);
    world.attached();
    const types = rt.emitted.map((e) => e.type);
    expect(types.indexOf('heard')).toBeGreaterThan(types.indexOf('arrival'));
    world.dispose();
  });

  it('runs the ride on the wall’s time: ten frames a second is not half speed', async () => {
    const rt = fakeRt(null);
    const world = await hogwarts.create(rt, {});
    world.attached();
    const t0 = world.arrival.info().t;
    // (the runtime's capped 0.05 s a frame, the wall's 0.1 s)
    for (let i = 0; i <= 20; i++) world.step(0.05, snap(), 1000 + i * 100);
    // (the first frame the runtime's own 0.05 s, then twenty of the wall's 0.1 s)
    expect(world.arrival.info().t - t0).toBeCloseTo(2.05, 3);
    world.dispose();
  });

  it('holds the grounds back only on a visit that opens on the arrival, the save read as the store keeps it', async () => {
    // (the store as the runtime's is: the save in its envelope until its version is registered)
    const enveloped = (saved) => {
      const rt = fakeRt(null);
      const known = new Set();
      rt.saves.register = ({ key }) => known.add(key);
      rt.saves.get = (k, fallback = null) => (k === 'tp-hogwarts' && saved ? (known.has(k) ? saved.data : saved) : fallback);
      return rt;
    };
    const back = await hogwarts.create(enveloped({ v: 1, data: { house: 'gryffindor', arrived: 1, landed: 5 } }), {});
    expect(globalThis.__groundsAfter).toBe(null);
    back.dispose();
    const first = await hogwarts.create(enveloped(null), {});
    expect(globalThis.__groundsAfter).toBeInstanceOf(Promise);
    first.dispose();
    // (an `at` that is a pose on the grounds, not an arrival's beat, lands eager; one that is a beat holds)
    const posed = await hogwarts.create(enveloped({ v: 1, data: { house: 'gryffindor', arrived: 1, landed: 5 } }), { at: 'lawn' });
    expect(globalThis.__groundsAfter).toBe(null);
    posed.dispose();
    const beat = await hogwarts.create(enveloped({ v: 1, data: { house: 'gryffindor', arrived: 1, landed: 5 } }), { at: 'hall' });
    expect(globalThis.__groundsAfter).toBeInstanceOf(Promise);
    beat.dispose();
  });

  it('asks the Hat again from the stool: no train, no boats, and the arrival still counted as seen', async () => {
    const rt = fakeRt({ v: 1, data: { house: 'gryffindor', arrived: 1, landed: 5 } });
    const world = await hogwarts.create(rt, {});
    world.attached();
    expect(world.arrival.active).toBe(false);
    world.arrive('stool');
    world.step(1 / 60, snap(), 1000);
    expect(world.arrival.info().beat).toBe('stool');
    expect(rt.emitted.filter((e) => e.type === 'arrival' && e.on).map((e) => e.part)).not.toContain('station');
    expect(rt.store.get('tp-hogwarts')).toMatchObject({ arrived: 1, landed: 5, house: 'gryffindor' });
    world.dispose();
  });

  it('walks round a wall as a row of stones', () => {
    const stones = solidsOf([{ kind: 'box', at: [0, 0], w: 10, d: 2, turn: 0 }, { kind: 'circle', at: [5, 5], r: 3 }]);
    expect(stones.at(-1)).toEqual({ at: [5, 5], r: 3 });
    expect(stones.length).toBeGreaterThan(30);
    expect(stones.every((s) => s.r <= 3)).toBe(true);
  });

  it('holds what it says till the page listens', async () => {
    const rt = fakeRt();
    const world = await hogwarts.create(rt, {});
    world.step(1 / 60, snap([], ['Escape']));
    expect(rt.emitted.filter((e) => e.type === 'menu')).toHaveLength(0);
    world.attached();
    expect(rt.emitted.map((e) => e.type)).toContain('menu');
    world.dispose();
  });
});

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { SECTOR, sectorKey } from '../../../lib/space/address.js';
import { RIM } from '../../universe/layout';
import { createFarStars } from '../../universe/farStars';
import { THING_BASE, THING_KINDS } from '../gen/things';
import { createExpanse } from './expanse';
import { createNear } from './near';
import { createNearThings } from './nearThings';

// (the near systems as they are, their calls read: what createExpanse hands them)
vi.mock('./near', async (own) => {
  const near = await own();
  return { ...near, createNear: vi.fn(near.createNear) };
});
// (and the near things, so what they're handed can be read)
vi.mock('./nearThings', async (own) => {
  const things = await own();
  return { ...things, createNearThings: vi.fn(things.createNearThings) };
});

// (universe/budget.js's high row, as the scene hands it in)
const HIGH = { systemsBuilt: 2, discs: 2500, slotSize: 400, nearSlots: 64, beyondRings: 2, thingsNear: 64, thingKinds: {}, workers: 3, expanseMs: 2, traffic: 6, events: 3, nebula: { res: 0.5, steps: 48 }, gargantuan: 'high', planetMap: [512, 256] };
const universeBudget = () => HIGH;
const STARS = [{ id: 'sun', at: [0, 0, 0], r: 320, colour: '#ffd27a', strength: 1, reach: 30000 }];

// a pool that answers with a small made-up sector, when let go (all at once, or one key);
// `things(id)` gives a sector's lattice things (none, unless it gives some)
const fakePool = ({ things: lattice = () => null } = {}) => {
  const waiting = new Map(); // name:key → { msg, resolve }
  const asked = [];
  const cancelled = [];
  const sectorOf = ({ sx, sy, sz }) => {
    const origin = [sx * SECTOR, sy * SECTOR, sz * SECTOR];
    const id = sectorKey(sx, sy, sz);
    const at = [origin[0] + 1000, origin[1], origin[2] + 2000];
    const things = lattice(id) ?? { count: 0, slot: new Uint16Array(0), kind: new Uint8Array(0), at: new Float32Array(0), size: new Float32Array(0) };
    return { id, sx, sy, sz, origin, seed: 4242, systems: [{ id: `${id}:0`, at, reach: 600, star: { class: 'G', color: '#ffeedd', size: 150 }, planets: [] }], wonders: [], things, extras: {}, beacons: {} };
  };
  const stars = (count, centre, list) => ({ at: Float32Array.from(list.flatMap((p) => [p[0] - centre[0], p[1] - centre[1], p[2] - centre[2]])), color: new Uint8Array(count * 3).fill(200), r: new Float32Array(count).fill(150), count });
  const answer = (msg) => {
    if (msg.type === 'beyond') {
      const c = msg.centre.map((v) => v * SECTOR);
      return { key: msg.key, centre: msg.centre, stars: stars(1, c, [[c[0] + 3 * SECTOR, c[1], c[2]]]) };
    }
    const sector = sectorOf(msg);
    return { key: msg.key, sector, stars: stars(1, sector.origin, [sector.systems[0].at]) };
  };
  return {
    asked,
    cancelled,
    request(name, msg) {
      asked.push(`${name}:${msg.key}`);
      return new Promise((resolve) => waiting.set(`${name}:${msg.key}`, { msg, resolve }));
    },
    cancel(name, key) {
      cancelled.push(`${name}:${key}`);
      const w = waiting.get(`${name}:${key}`);
      if (w) {
        waiting.delete(`${name}:${key}`);
        w.resolve(null);
      }
    },
    // let go every job waiting (or only those whose key passes `only`)
    async flush(only = () => true) {
      for (const [id, w] of [...waiting]) {
        if (!only(id)) continue;
        waiting.delete(id);
        w.resolve(answer(w.msg));
      }
      await new Promise((r) => setTimeout(r, 0));
    },
    waiting: () => [...waiting.keys()],
  };
};

const setup = (budget = { ...universeBudget({ detail: 'high' }), expanseMs: 1e9 }, made = {}, disturb = null) => {
  const map = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 45000);
  const far = createFarStars(map, { places: [], skyFar: 24000, slots: 64, slotSize: 400, discs: 500 });
  const pool = fakePool(made);
  const ex = createExpanse(map, { workers: pool, far, budget, drawNebula: null, stars: STARS, disturb });
  const frame = (x, y = 0, z = 0) => {
    camera.position.set(x, y, z);
    camera.updateMatrixWorld();
    far.update(camera, 1 / 60);
    ex.update({ camera, now: 0 });
  };
  // fly to a place and let everything in
  const settle = async (x, y = 0, z = 0) => {
    for (let i = 0; i < 40; i++) {
      frame(x, y, z);
      if (!pool.waiting().length) break;
      await pool.flush();
    }
    frame(x, y, z); // (the far layer eases its slots on its own next update)
  };
  const shown = () => {
    const out = [];
    for (let i = 0; i < 64; i++) if (far.slotShown(i) > 0) out.push(i);
    return out;
  };
  return { map, camera, far, pool, ex, frame, settle, shown };
};

describe('the endless space round the camera', () => {
  it('loads home’s sector and its 26 neighbours, above and below too, a few at a time', async () => {
    const { pool, ex, frame, settle, budget = universeBudget({ detail: 'high' }) } = setup();
    frame(0, 0, 0);
    const first = pool.asked.filter((k) => k.startsWith('expanse:'));
    expect(first.length).toBeLessThanOrEqual(budget.workers);
    expect(first[0]).toBe('expanse:0,0,0');
    await settle(0, 0, 0);
    const ids = ex.loaded();
    expect(ids).toHaveLength(27);
    expect(ids).toContain('E:0,0');
    expect(ids).toContain('E:0,0,1');
    expect(ids).toContain('E:0,0,-1');
    expect(ex.root.position.toArray()).toEqual([0, 0, 0]);
  });

  it('has no rim: across the old one nothing is dropped or asked', async () => {
    const { pool, ex, settle, frame } = setup();
    await settle(RIM.inner - 1000, 0, 0);
    const asked = pool.asked.length;
    const had = ex.loaded().slice().sort();
    for (let x = RIM.inner - 1000; x <= RIM.outer + 1000; x += 500) frame(x, 0, 0);
    expect(pool.asked.length).toBe(asked);
    expect(ex.loaded().slice().sort()).toEqual(had);
    expect(ex.root.position.toArray()).toEqual([0, 0, 0]);
  });

  it('draws the new centre’s sectors in the one frame the last of them lands, never both or neither', async () => {
    const { pool, far, ex, settle, frame, shown } = setup();
    await settle(50000, 0, 0);
    const before = shown();
    expect(before.length).toBe(27 + 5);
    const slotsOf = () => new Set(shown());
    // across the face at 60,000: the new face's sectors asked
    frame(61000, 0, 0);
    let was = slotsOf();
    for (let i = 0; i < 40 && pool.waiting().length; i++) {
      await pool.flush((id) => id === pool.waiting()[0]); // (one at a time)
      frame(61000, 0, 0);
      const now = slotsOf();
      const changed = [...now].some((s) => !was.has(s)) || [...was].some((s) => !now.has(s));
      if (changed) {
        // (one frame: the whole new set in, the old out)
        expect(pool.waiting()).toEqual([]);
      }
      expect(now.size).toBeGreaterThan(0);
      was = now;
    }
    expect(shown().length).toBe(27 + 5);
    expect(ex.sector()).toBe('E:1,0');
    far.dispose();
  });

  it('refuses what comes late for where it was, after a jump, and fades the new place in', async () => {
    const { pool, ex, settle, frame, shown, far } = setup();
    frame(0, 0, 0);
    const old = pool.waiting();
    expect(old.length).toBeGreaterThan(0);
    frame(1.2e8, 0, 0);
    await pool.flush((id) => old.includes(id)); // (the old answers, late)
    frame(1.2e8, 0, 0);
    expect(ex.loaded().every((id) => id.startsWith('E:1000,'))).toBe(true);
    await settle(1.2e8, 0, 0);
    expect(ex.loaded()).toHaveLength(27);
    expect(ex.loaded().every((id) => /^E:(999|1000|1001),/.test(id))).toBe(true);
    // (faded in: not yet whole the frame it's shown)
    const s = shown();
    expect(s.length).toBeGreaterThan(0);
    expect(s.every((i) => far.slotShown(i) < 1)).toBe(true);
    for (let i = 0; i < 40; i++) frame(1.2e8, 0, 0);
    expect(shown().every((i) => far.slotShown(i) === 1)).toBe(true);
  });

  it('times its whole update on its budget’s own clock, taking sectors in and the rest (the endless check’s workMs)', async () => {
    // (the near systems, after the taking, cost 5 ms of the stubbed clock each frame)
    let clock = 0;
    const real = createNear.getMockImplementation();
    createNear.mockImplementationOnce((...args) => {
      const near = real(...args);
      const update = near.update;
      near.update = (...a) => {
        clock += 5;
        return update(...a);
      };
      return near;
    });
    const { pool, ex, frame } = setup({ ...universeBudget({ detail: 'high' }), expanseMs: 2.5 });
    frame(0, 0, 0);
    await pool.flush(); // (three come back at once)
    clock = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => clock++); // (a millisecond a look)
    try {
      frame(0, 0, 0);
      expect(ex.loaded()).toHaveLength(2); // (two taken in, and the budget spent)
      const taking = ex.workMs();
      expect(taking).toBeGreaterThan(2.5); // (the budget's time, and the rest of the update after it)
      frame(0, 0, 0); // (the third)
      frame(0, 0, 0); // (and nothing left to take)
      expect(ex.workMs()).toBeGreaterThanOrEqual(5); // (the near systems' 5 ms, after the taking, timed too)
      expect(ex.workMs()).toBeLessThan(taking);
      expect(ex.takeMs).toBeUndefined(); // (its time taking sectors in alone is no figure of its: 0 on every row the check read)
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('sitting on a face asks for each sector once', async () => {
    const { pool, settle, frame } = setup();
    await settle(59999.5, 0, 0);
    await settle(60000.5, 0, 0);
    const n = pool.asked.filter((k) => k.startsWith('expanse:')).length;
    for (let i = 0; i < 300; i++) {
      frame(i % 2 ? 59999.5 : 60000.5, 0, 0);
      await pool.flush();
    }
    const asked = pool.asked.filter((k) => k.startsWith('expanse:'));
    expect(asked.length).toBe(n);
    expect(new Set(asked).size).toBe(asked.length);
  });

  it('puts out the far speck of a star gone (blown, or torn up by the Maw), and lights it again when it is back', async () => {
    const gone = new Set();
    const disturb = { place: () => 0, star: (s) => (gone.has(s.id) ? { heat: 0, gone: true } : null) };
    const { far, ex, frame, settle } = setup(undefined, {}, disturb);
    await settle(0, 0, 0);
    const spy = vi.spyOn(far, 'setSpeck');
    for (let i = 0; i < 40; i++) frame(0, 0, 0);
    expect(spy).not.toHaveBeenCalled(); // (none gone: every speck stays as its slot set it)
    const sector = [...ex.sectors().values()].find((x) => x.systems.length > 0);
    const j = 0;
    gone.add(sector.systems[j].id);
    for (let i = 0; i < 40; i++) frame(0, 0, 0);
    expect(spy).toHaveBeenCalledTimes(1);
    const [slot, at, on] = spy.mock.calls[0];
    expect([at, on]).toEqual([j, false]);
    gone.clear();
    for (let i = 0; i < 40; i++) frame(0, 0, 0);
    expect(spy).toHaveBeenLastCalledWith(slot, j, true);
    expect(spy).toHaveBeenCalledTimes(2);
    ex.dispose();
  });

  it('lets go of everything on dispose', async () => {
    const { map, pool, ex, settle, frame, shown, far, camera } = setup();
    await settle(0, 0, 0);
    frame(130000, 0, 0); // (some asked, in flight)
    const flying = pool.waiting().filter((k) => k.startsWith('expanse:'));
    ex.dispose();
    for (const k of flying) expect(pool.cancelled).toContain(k);
    far.update(camera, 1 / 60);
    expect(shown()).toEqual([]);
    expect(ex.root.children).toHaveLength(0);
    expect(map.children.includes(ex.root)).toBe(false);
  });

  it('hands dress to the near systems', () => {
    const dress = vi.fn();
    const prepare = vi.fn();
    createNear.mockClear();
    const ex = createExpanse(new THREE.Group(), { budget: HIGH, tier: 'high', prepare, dress });
    expect(createNear).toHaveBeenCalledTimes(1);
    expect(createNear.mock.calls[0][1]).toEqual({ budget: HIGH, tier: 'high', prepare, dress, disturb: null });
    ex.dispose();
    // (and none unless one is given)
    createExpanse(new THREE.Group(), { budget: HIGH }).dispose();
    expect(createNear.mock.calls[1][1].dress).toBe(null);
    // (where a disturbed world is: the physics' place, handed on as given)
    const disturb = { place: () => 0 };
    createExpanse(new THREE.Group(), { budget: HIGH, disturb }).dispose();
    expect(createNear.mock.calls[2][1].disturb).toBe(disturb);
  });

  it('hands the near systems the frame’s step, the orbit clock beside it', () => {
    createNear.mockClear();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 45000);
    const ex = createExpanse(new THREE.Group(), { budget: HIGH, workers: fakePool() }); // (a pool that makes nothing: no sector is generated here)
    const near = createNear.mock.results[0].value;
    const update = vi.spyOn(near, 'update');
    ex.update({ camera, t: 12, now: 1_800_000_000_000, dt: 0.04 });
    expect(update).toHaveBeenCalledTimes(1);
    expect(update.mock.calls[0].slice(2)).toEqual([1_800_000_000, camera, 0.04, 12]);
    ex.update({ camera, t: 12, now: 0, dt: 0.04 }); // a held pose
    expect(update.mock.calls[1].slice(2)).toEqual([0, camera, 0.04, 0]);
    ex.dispose();
  });

  it('lights with the hand-made stars before its first update, and its built stars after', async () => {
    const { ex } = setup();
    expect(ex.stars()).not.toBe(STARS); // (its own list, the hand-made ones copied in)
    expect(ex.stars().length).toBe(STARS.length);
    expect(ex.stars()).toEqual(STARS);
  });

  it('hides all of it when asked (on foot, in the pocket), and brings it back', async () => {
    const { ex, settle, shown, camera, far, frame } = setup();
    await settle(0, 0, 0);
    for (let i = 0; i < 40; i++) frame(0, 0, 0);
    const n = shown().length;
    expect(n).toBe(27 + 5);
    ex.update({ camera, now: 0, hidden: true });
    far.update(camera, 1 / 60);
    expect(shown()).toEqual([]);
    expect(ex.root.visible).toBe(false);
    ex.update({ camera, now: 0, hidden: false });
    far.update(camera, 1 / 60);
    expect(shown()).toHaveLength(n);
  });
});

// one rogue world in home's sector, 200 across, 2,830 from its middle: in the lattice's cell
// (9, 10, 9), which holds (-6,000 to 0) on x and z and (0 to 6,000) on y
const ROGUE_SLOT = 9 + 20 * (10 + 20 * 9);
const oneRogue = (id) => (id === 'E:0,0' ? { count: 1, slot: Uint16Array.of(ROGUE_SLOT), kind: Uint8Array.of(THING_KINDS.findIndex((k) => k.kind === 'rogue')), at: Float32Array.of(-2000, 0, -2000), size: Float32Array.of(200) } : null);

describe('the near things, lent', () => {
  it('lends the near things it drew', async () => {
    createNearThings.mockClear();
    const { ex, settle, camera } = setup(undefined, { things: oneRogue });
    expect(ex.things()).toEqual([]);
    const update = vi.spyOn(createNearThings.mock.results[0].value, 'update');
    await settle(0, 0, 0);
    const near = ex.things();
    expect(near).toBe(update.mock.calls.at(-1)[0]);
    const rogue = near.find((r) => r.kind === 'rogue');
    expect(rogue).toMatchObject({ id: `E:0,0:w${THING_BASE + ROGUE_SLOT}`, kind: 'rogue', at: [-2000, 0, -2000], size: 200 });
    expect(rogue.row).toMatchObject({ id: rogue.id, kind: 'rogue', at: [-2000, 0, -2000], size: 200 });
    // (hidden: none drawn, none lent; shown again, lent again)
    ex.update({ camera, now: 0, hidden: true });
    expect(ex.things()).toEqual([]);
    expect(ex.things()).toBe(update.mock.calls.at(-1)[0]);
    ex.update({ camera, now: 0 });
    expect(ex.things().map((r) => r.id)).toEqual([rogue.id]);
    ex.dispose();
    expect(ex.things()).toEqual([]);
  });

  it('lends and draws none something has eaten, and the same again once it is back', async () => {
    // (universe/mawEats.js's eaten: whether a thing at a point is torn up now)
    let eaten = false;
    const disturb = { place: () => 0, star: () => null, eaten: vi.fn((at) => eaten && at[0] === -2000 && at[2] === -2000) };
    createNearThings.mockClear();
    const { ex, settle, camera } = setup(undefined, { things: oneRogue }, disturb);
    const update = vi.spyOn(createNearThings.mock.results[0].value, 'update');
    await settle(0, 0, 0);
    expect(ex.things().some((r) => r.kind === 'rogue')).toBe(true);
    eaten = true;
    ex.update({ camera, now: 0 });
    expect(ex.things().some((r) => r.kind === 'rogue')).toBe(false);
    expect(update.mock.calls.at(-1)[0].some((r) => r.kind === 'rogue')).toBe(false);
    eaten = false;
    ex.update({ camera, now: 0 });
    expect(ex.things().some((r) => r.kind === 'rogue')).toBe(true);
    ex.dispose();
  });
});

describe('a nebula of a sector, drawn and given back', () => {
  it('asks for each nebula when its sector takes a slot, and disposes it when the slot goes', async () => {
    const map = new THREE.Group();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 45000);
    const far = createFarStars(map, { places: [], skyFar: 24000, slots: 64, slotSize: 400, discs: 50 });
    const made = [];
    const drawNebula = (w) => {
      const n = { w, object: new THREE.Group(), dispose: () => (n.gone = true), gone: false };
      made.push(n);
      return n;
    };
    // a pool whose every sector has one nebula
    const pool = {
      request(name, msg) {
        if (msg.type === 'beyond') return Promise.resolve({ key: msg.key, centre: msg.centre, stars: { at: new Float32Array(0), color: new Uint8Array(0), r: new Float32Array(0), count: 0 } });
        const origin = [msg.sx * SECTOR, msg.sy * SECTOR, msg.sz * SECTOR];
        const things = { count: 0, slot: new Uint16Array(0), kind: new Uint8Array(0), at: new Float32Array(0), size: new Float32Array(0) };
        const sector = { id: sectorKey(msg.sx, msg.sy, msg.sz), origin, systems: [], wonders: [{ id: `${msg.key}:w0`, kind: 'nebula', at: [origin[0] + 10, origin[1], origin[2]], size: 400 }], things, extras: {}, beacons: {} };
        return Promise.resolve({ key: msg.key, sector, stars: { at: new Float32Array(0), color: new Uint8Array(0), r: new Float32Array(0), count: 0 } });
      },
      cancel() {},
    };
    const ex = createExpanse(map, { workers: pool, far, budget: { ...universeBudget({ detail: 'high' }), expanseMs: 1e9 }, drawNebula });
    const frame = async (x) => {
      camera.position.set(x, 0, 0);
      camera.updateMatrixWorld();
      far.update(camera, 1 / 60);
      ex.update({ camera, now: 0 });
      await new Promise((r) => setTimeout(r, 0));
    };
    for (let i = 0; i < 30; i++) await frame(0);
    expect(made.length).toBe(27);
    expect(made.every((n) => n.object.parent === ex.root && !n.gone)).toBe(true);
    expect(made[0].object.position.toArray()).toEqual(made[0].w.at);
    for (let i = 0; i < 30; i++) await frame(1.2e8); // (a jump: everything behind given back)
    expect(made.filter((n) => n.w.id.startsWith('0,') && n.gone).length).toBeGreaterThan(0);
    expect(made.filter((n) => n.gone).every((n) => n.object.parent === null)).toBe(true);
  });
});

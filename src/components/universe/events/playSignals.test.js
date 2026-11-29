import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SIDES } from '../sides';
import { EVENT } from '../words';
import { createSignalsPlay } from './playSignals';
import { SIGNAL, STRANDED, TREASURE, signalSpot } from './signals';

// The signals played, with fakes for the scene's hunters and traffic: a
// distress beacon answered and defended, a treasure signal followed to its
// cache, and what's left at rest.

// (a canvas to paint the beacon's glow on, in node: the test only needs it to take the calls)
beforeAll(() => {
  const g = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => g }) });
});
afterAll(() => vi.unstubAllGlobals());

const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const seeded = (seed = 7) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const shown = (group) => {
  const out = [];
  group.traverse((o) => {
    if (o !== group && o.visible && (o.isMesh || o.isSprite)) out.push(o);
  });
  return out;
};

function rig({ rand = seeded(), solids = [] } = {}) {
  const r = { t: 0, st: { clock: 0 } };
  r.group = new THREE.Group();
  // the stranded ship: one of traffic's, in the map, where its path starts
  r.prey = new THREE.Object3D();
  r.run = { ship: r.prey, arrived: false, kill: vi.fn(() => (r.prey.removeFromParent(), r.prey.position.clone())) };
  r.traffic = {
    escort: vi.fn((path, speed) => {
      r.group.add(r.prey);
      r.prey.position.set(...path[0]);
      r.speed = speed;
      return r.run;
    }),
  };
  r.near = 0; // (how many of the pirates are on the stranded ship)
  r.hunters = {
    count: 0,
    pack: vi.fn(() => {
      r.hunters.count += STRANDED.pack;
      return [];
    }),
    wire: vi.fn(() => Array.from({ length: r.near }, (_, k) => [k, 'skiff', r.prey.position.x + 5, r.prey.position.y, r.prey.position.z])),
  };
  r.deps = { group: r.group, hunters: r.hunters, traffic: r.traffic, burn: vi.fn(), reduced: false, side: () => SIDES.starwars, emit: vi.fn(), deed: vi.fn(), pay: vi.fn(), note: vi.fn(), prepare: vi.fn(), solids: () => solids };
  r.p = createSignalsPlay(r.deps);
  r.ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, speed: 0 };
  r.ctx = (o = {}) => ({ side: SIDES.starwars, here: { system: null, holder: null, core: false }, zones: [], life: null, solids, force: false, rand, budget: { events: 3 }, at: null, ...o });
  r.to = (p) => Object.assign(r.ship, { x: p[0], y: p[1], z: p[2] });
  r.frame = (dt = 0.5) => {
    r.t += dt;
    r.st.clock = r.t;
    return r.p.update(dt, r.t, r.ship, r.ctx());
  };
  r.fly = (seconds, dt = 0.5) => {
    for (let k = 0; k < Math.round(seconds / dt); k++) r.frame(dt);
  };
  return r;
}

describe('the signals, at rest', () => {
  it('plays a distress call and a treasure signal, and shows nothing before one starts', () => {
    const r = rig();
    expect(r.p.kinds).toEqual(['stranded', 'treasure']);
    expect(shown(r.group)).toEqual([]);
    expect(r.p.running()).toEqual([]);
    expect(r.p.count).toBe(0);
    expect(r.p.busy).toBe(false);
    expect(r.frame()).toBe(false);
  });
});

describe('a distress call', () => {
  it('registers a big one where its beacon is, ahead of you, and says so', () => {
    const r = rig();
    expect(r.p.start('stranded', r.ship, r.ctx())).toBe(true);
    const [run] = r.p.running();
    expect(run).toMatchObject({ id: 'stranded:1', kind: 'stranded', name: EVENT.name.stranded, big: true, from: [0, 0, 0] });
    const d = len(run.at, [0, 0, 0]);
    expect(d).toBeGreaterThanOrEqual(SIGNAL.near[0] - 1e-6);
    expect(d).toBeLessThanOrEqual(SIGNAL.near[1] + 1e-6);
    expect(run.at[2]).toBeLessThan(0); // (ahead: a level ship heading 0 looks down −z)
    expect(r.p.busy).toBe(true);
    expect(r.deps.note).toHaveBeenCalledWith(EVENT.stranded);
    expect(r.deps.emit).toHaveBeenCalledWith({ type: 'event', id: 'stranded' });
    // its beacon: shown, where the call is, made ready once, and the frames kept coming while it blinks
    const [beacon] = shown(r.group);
    expect(beacon.isSprite).toBe(true);
    expect(beacon.position.toArray()).toEqual(run.at);
    expect(r.deps.prepare).toHaveBeenCalledWith(beacon);
    expect(r.frame()).toBe(true);
    expect(r.p.start('stranded', r.ship, r.ctx())).toBe(false); // (one call at a time)
  });

  it('puts the ship there when you reach it, packs the pirates after it, and is saved once both waves are down', () => {
    const r = rig();
    r.p.start('stranded', r.ship, r.ctx());
    const at = r.p.running()[0].at;
    r.to(at.map((v, k) => v + (k === 0 ? 30 : 0)));
    r.frame();
    expect(r.traffic.escort).toHaveBeenCalledTimes(1);
    expect(len(r.traffic.escort.mock.calls[0][0][0], at)).toBeLessThan(1);
    expect(r.speed).toBeLessThan(0.05); // (it's going nowhere)
    expect(r.hunters.pack).toHaveBeenCalledTimes(1);
    expect(r.hunters.pack).toHaveBeenCalledWith('weequay', r.ship, { prey: r.prey, size: STRANDED.pack, ace: false });
    r.fly(5); // (the first wave on it)
    expect(r.hunters.pack).toHaveBeenCalledTimes(1);
    r.hunters.count = 0; // (shot down)
    r.fly(STRANDED.gap + 1);
    expect(r.hunters.pack).toHaveBeenCalledTimes(2);
    r.hunters.count = 0;
    r.fly(1);
    expect(r.deps.deed).toHaveBeenCalledTimes(1);
    expect(r.deps.deed).toHaveBeenCalledWith('rescued');
    expect(r.deps.note).toHaveBeenLastCalledWith(EVENT.saved);
    expect(r.deps.emit).toHaveBeenLastCalledWith({ type: 'event', id: 'saved' });
    expect(r.p.running()).toEqual([]);
    expect(shown(r.group).filter((o) => o.isSprite)).toEqual([]);
    r.fly(30);
    expect(r.deps.deed).toHaveBeenCalledTimes(1);
  });

  it('goes up in a burst when the pirates on it wear it down', () => {
    const r = rig();
    r.p.start('stranded', r.ship, r.ctx());
    r.to(r.p.running()[0].at);
    r.frame();
    r.near = 3;
    r.fly(1 / (3 * STRANDED.bite) + 1, 0.1);
    expect(r.run.kill).toHaveBeenCalledTimes(1);
    expect(r.deps.burn).toHaveBeenCalledTimes(1);
    expect(r.deps.deed).not.toHaveBeenCalled();
    expect(r.p.running()).toEqual([]);
  });

  it('goes quiet if nobody comes', () => {
    const r = rig();
    r.p.start('stranded', r.ship, r.ctx());
    r.fly(SIGNAL.life + 1, 1);
    expect(r.traffic.escort).not.toHaveBeenCalled();
    expect(r.p.running()).toEqual([]);
    expect(shown(r.group)).toEqual([]);
    expect(r.frame()).toBe(false);
  });

  it('puts the beacon where it’s told (a beacon followed), and forced with no room ahead, 600 straight ahead or nowhere', () => {
    const a = rig();
    expect(a.p.start('stranded', a.ship, a.ctx({ at: [10, 20, 30], force: true }))).toBe(true);
    expect(a.p.running()[0].at).toEqual([10, 20, 30]);
    // (a rand that always gives the same spot, and a rock on it: no room ahead in eight tries)
    const same = () => 0.5;
    const rock = [{ id: 'rock', at: signalSpot(a.ship, same), r: 50 }];
    expect(signalSpot(a.ship, same, rock)).toBeNull();
    const b = rig({ rand: same, solids: rock });
    expect(b.p.start('stranded', b.ship, b.ctx())).toBe(false);
    expect(b.p.start('stranded', b.ship, b.ctx({ force: true }))).toBe(true);
    expect(len(b.p.running()[0].at, [0, 0, -SIGNAL.near[0]])).toBeLessThan(1e-9);
    const c = rig({ rand: same, solids: [...rock, { id: 'buoy', at: [0, 0, -600], r: 10 }] });
    expect(c.p.start('stranded', c.ship, c.ctx({ force: true }))).toBe(false);
    expect(c.p.running()).toEqual([]);
    expect(shown(c.group)).toEqual([]);
  });

  it('plays nothing with no hunters or no traffic (reduced motion)', () => {
    const r = rig();
    const p = createSignalsPlay({ ...r.deps, hunters: null, traffic: null });
    expect(p.start('stranded', r.ship, r.ctx({ force: true }))).toBe(false);
    expect(p.running()).toEqual([]);
  });
});

describe('a treasure signal', () => {
  it('shows its cache when you reach it and pays once when you open it', () => {
    const r = rig({ rand: () => 0.9 });
    expect(r.p.start('treasure', r.ship, r.ctx())).toBe(true);
    const [run] = r.p.running();
    expect(run).toMatchObject({ kind: 'treasure', name: EVENT.name.treasure, big: false });
    expect(r.p.busy).toBe(false); // (it doesn't hold the director)
    expect(r.deps.note).toHaveBeenCalledWith(EVENT.treasure);
    expect(shown(r.group).map((o) => o.isSprite)).toEqual([true]);
    r.to(run.at.map((v, k) => v + (k === 1 ? 35 : 0)));
    r.frame();
    const cache = shown(r.group).find((o) => o.isMesh);
    expect(cache.position.toArray()).toEqual(run.at);
    expect(r.deps.prepare).toHaveBeenCalledWith(cache);
    expect(cache.material.color.getHexString()).toBe(new THREE.Color('#5b5550').getHexString());
    expect(r.deps.pay).not.toHaveBeenCalled();
    r.to(run.at);
    r.fly(3);
    expect(r.deps.pay).toHaveBeenCalledTimes(1);
    expect(r.deps.pay).toHaveBeenCalledWith('found', TREASURE.pay);
    expect(r.deps.note).toHaveBeenLastCalledWith(EVENT.cache);
    expect(r.hunters.pack).not.toHaveBeenCalled();
    expect(r.p.running()).toEqual([]);
    expect(shown(r.group)).toEqual([]);
  });

  it('brings its guards with a guarded one, and puts the cache where it’s told', () => {
    const r = rig({ rand: () => 0.1 });
    r.p.start('treasure', r.ship, r.ctx({ at: [0, 0, -100], force: true }));
    expect(shown(r.group).map((o) => (o.isMesh ? 'cache' : 'beacon'))).toEqual(['cache']); // (the beacon's the one you followed)
    r.to([0, 0, -100]);
    r.frame();
    expect(r.hunters.pack).toHaveBeenCalledWith('weequay', r.ship, { size: 2, ace: false });
    expect(r.deps.pay).toHaveBeenCalledWith('found', TREASURE.pay);
  });
});

describe('letting the signals go', () => {
  it('hides the beacon and the cache and empties what’s running on a clear, and drops one by its id', () => {
    const r = rig({ rand: () => 0.9 });
    r.p.start('stranded', r.ship, r.ctx());
    r.p.start('treasure', r.ship, r.ctx({ at: [0, 0, -100] }));
    expect(r.p.count).toBe(2);
    expect(shown(r.group).length).toBe(2);
    r.p.drop('treasure:2');
    expect(r.p.running().map((x) => x.kind)).toEqual(['stranded']);
    expect(shown(r.group).length).toBe(1);
    r.p.clear();
    expect(r.p.running()).toEqual([]);
    expect(r.p.count).toBe(0);
    expect(r.p.busy).toBe(false);
    expect(shown(r.group)).toEqual([]);
    expect(r.frame()).toBe(false);
    expect(() => r.p.dispose()).not.toThrow();
  });
});

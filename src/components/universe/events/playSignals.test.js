import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { UNIVERSE, wormholeExit } from '../../expanse/shared/gen';
import { EVENTS } from '../director';
import { NPC } from '../npcs/brains/common';
import { NPCS } from '../npcs/index';
import { SIDES } from '../sides';
import { EVENT } from '../words';
import { createSignalsPlay } from './playSignals';
import { SIGNAL, STRANDED, TREASURE, WORMHOLE, signalSpot, wormholeFrom } from './signals';
import { HullMaterial } from '../../../lib/three/hull/materials';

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
    // (a thing shown is a sprite, a mesh of its own, or the cache: a group of the kit's part meshes, one thing)
    if (o !== group && o.visible && (o.isSprite || o.name === 'cache' || (o.isMesh && o.parent?.name !== 'cache'))) out.push(o);
  });
  return out;
};

function rig({ rand = seeded(), solids = [] } = {}) {
  const r = { t: 0, st: { clock: 0 } };
  r.group = new THREE.Group();
  // the stranded ship: one of traffic's, in the map, where its path starts
  r.prey = new THREE.Object3D();
  r.run = { id: 81, get present() { return Boolean(r.prey.parent); }, depart: vi.fn(), ship: r.prey, arrived: false, kill: vi.fn(() => (r.prey.removeFromParent(), r.prey.position.clone())) };
  r.traffic = {
    end: vi.fn(() => r.prey.removeFromParent()),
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
    expect(r.p.kinds).toEqual(['stranded', 'treasure', 'wormhole', 'trader']);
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
    expect(beacon.material.opacity).toBe(0);
    expect(r.frame()).toBe(true);
    expect(beacon.material.opacity).toBeGreaterThan(0);
    expect(beacon.material.opacity).toBeLessThan(1);
    expect(r.p.start('stranded', r.ship, r.ctx())).toBe(false); // (one call at a time)
  });

  it('finds a ship waiting at the beacon, with pirates coming only when you answer and a departure when safe', () => {
    const r = rig();
    r.p.start('stranded', r.ship, r.ctx());
    const at = r.p.running()[0].at;
    expect(r.prey.position.toArray()).toEqual(at);
    expect(r.run.present).toBe(true);
    expect(r.hunters.pack).not.toHaveBeenCalled();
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
    expect(r.run.depart).toHaveBeenCalledOnce();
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
    expect(r.run.depart).toHaveBeenCalledOnce();
    expect(r.hunters.pack).not.toHaveBeenCalled();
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
  it('shows the same cache from the first signal through the approach, and pays once on collection', () => {
    const r = rig({ rand: () => 0.9 });
    expect(r.p.start('treasure', r.ship, r.ctx())).toBe(true);
    const [run] = r.p.running();
    expect(run).toMatchObject({ kind: 'treasure', name: EVENT.name.treasure, big: false });
    expect(r.p.busy).toBe(false); // (it doesn't hold the director)
    expect(r.deps.note).toHaveBeenCalledWith(EVENT.treasure);
    const beacon = shown(r.group).find((o) => o.isSprite);
    const waiting = shown(r.group).find((o) => o.name === 'cache');
    expect(waiting.position.toArray()).toEqual(run.at);
    r.fly(3);
    expect(beacon.material.opacity).toBe(1);
    r.to(run.at.map((v, k) => v + (k === 1 ? 60 : 0)));
    r.frame();
    expect(beacon.material.opacity).toBeCloseTo(0.5);
    r.to(run.at.map((v, k) => v + (k === 1 ? 35 : 0)));
    r.frame();
    const cache = shown(r.group).find((o) => o.name === 'cache');
    expect(cache).toBe(waiting);
    expect(cache.position.toArray()).toEqual(run.at);
    expect(r.deps.prepare).toHaveBeenCalledWith(cache);
    // (the one container on every level, built from the hull's kit: its parts the kit's own weathered materials)
    const parts = cache.children.filter((o) => o.isMesh);
    expect(parts.filter((part) => part.material instanceof HullMaterial).length).toBeGreaterThan(1);
    // (and nothing on it glows but its beacon lamp)
    for (const part of parts) expect(part.material instanceof HullMaterial || /glow|blink/.test(part.name)).toBe(true);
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

  it('puts the cache’s goods in the hold as it opens, said with the cache', () => {
    const r = rig({ rand: () => 0.9 });
    r.deps = { ...r.deps, stowCache: vi.fn(() => 'Into the hold: 2 components.') };
    r.p = createSignalsPlay(r.deps);
    r.p.start('treasure', r.ship, r.ctx());
    const [run] = r.p.running();
    r.to(run.at);
    r.fly(3);
    expect(r.deps.stowCache).toHaveBeenCalledTimes(1);
    expect(r.deps.stowCache.mock.calls[0][0]).toEqual(run.at);
    expect(r.deps.note).toHaveBeenLastCalledWith(`${EVENT.cache}. Into the hold: 2 components.`);
  });

  it('brings its guards with a guarded one, and puts the cache where it’s told', () => {
    const r = rig({ rand: () => 0.1 });
    r.p.start('treasure', r.ship, r.ctx({ at: [0, 0, -100], force: true }));
    expect(shown(r.group).map((o) => (o.name === 'cache' ? 'cache' : 'beacon'))).toEqual(['cache']); // (the beacon's the one you followed)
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
    expect(r.traffic.end).toHaveBeenCalledWith(r.run.id);
    expect(r.p.running()).toEqual([]);
    expect(r.p.count).toBe(0);
    expect(r.p.busy).toBe(false);
    expect(shown(r.group)).toEqual([]);
    expect(r.frame()).toBe(false);
    expect(() => r.p.dispose()).not.toThrow();
  });
});

// the set pieces' one rift, as a fake: open where it's told (or 150 ahead), one at a time
function riftFake() {
  const f = { open: null, age: 0 };
  f.rift = vi.fn((ship, o = {}) => {
    if (f.open) return false;
    f.open = new THREE.Vector3(...(o.at ?? [ship.x, ship.y, ship.z - 150]));
    f.age = 0;
    return true;
  });
  Object.defineProperty(f, 'riftAt', { get: () => f.open });
  f.closeRift = vi.fn(() => (f.open = null));
  return f;
}
// a ship out in E:1,0, and the signals' player with what a wormhole and a trader need
function hails(o = {}) {
  const r = rig(o);
  r.pieces = riftFake();
  r.npcs = { live: [], add: vi.fn((npc, at) => (r.npcs.live.push({ n: 7, npc, pos: { ...at } }), 7)), remove: vi.fn() };
  r.deps = { ...r.deps, pieces: r.pieces, universe: UNIVERSE, npcs: r.npcs, pick: vi.fn(() => true), setCameFrom: vi.fn() };
  r.p = createSignalsPlay(r.deps);
  Object.assign(r.ship, { x: 130000, y: 2000, z: -9000, heading: 0.3 });
  return r;
}
const station = { id: 'E:1,0:3:s', what: 'station', src: 'station', name: 'Ostrava Station', at: [130000, 2000, -12000], reach: 90, gap: 2900, system: 'E:1,0:3' };

describe('a wormhole', () => {
  it('opens the rift’s own mesh, larger and for a minute, out ahead, and says so', () => {
    const r = hails();
    expect(r.p.start('wormhole', r.ship, r.ctx())).toBe(true);
    expect(r.pieces.rift).toHaveBeenCalledTimes(1);
    const [ship, o] = r.pieces.rift.mock.calls[0];
    expect(ship).toBe(r.ship);
    expect(o).toMatchObject({ life: WORMHOLE.life, r: WORMHOLE.r });
    expect(o.at).toEqual(r.pieces.riftAt.toArray());
    const [run] = r.p.running();
    expect(run).toMatchObject({ id: 'wormhole:1', kind: 'wormhole', name: EVENT.name.wormhole, big: false, from: [130000, 2000, -9000] });
    expect(run.at).toEqual(o.at);
    expect(r.p.busy).toBe(false);
    expect(r.deps.note).toHaveBeenCalledWith(EVENT.wormhole);
    expect(r.deps.emit).toHaveBeenCalledWith({ type: 'event', id: 'wormhole' });
    expect(r.p.start('wormhole', r.ship, r.ctx())).toBe(false); // (one at a time)
  });

  it('throws you by lane 4a’s rule when you fly in, marks where you came in, and says how far', () => {
    const r = hails();
    r.p.start('wormhole', r.ship, r.ctx());
    const at = r.p.running()[0].at;
    expect(r.p.ownsRift).toBe(true);
    const exit = wormholeExit(wormholeFrom(UNIVERSE, r.ship, 1), UNIVERSE);
    r.to(at);
    const out = r.p.riftExit(r.ship, r.ctx());
    expect(out).toEqual({ park: { x: exit.at[0], y: exit.at[1], z: exit.at[2], heading: exit.heading }, exit: null });
    expect(r.deps.setCameFrom).toHaveBeenCalledTimes(1);
    expect(r.deps.setCameFrom).toHaveBeenCalledWith({ id: 'wormhole:1', name: EVENT.name.wormhole, at, sector: [1, 0, 0] });
    const said = r.deps.note.mock.calls.at(-1)[0];
    const n = Number(said.match(/\d+/)[0]);
    expect(said).toBe(EVENT.thrown(n));
    expect(n).toBeGreaterThanOrEqual(30);
    expect(n).toBeLessThanOrEqual(80);
    expect(said).not.toMatch(/E:/);
    expect(r.deps.emit).toHaveBeenLastCalledWith({ type: 'event', id: 'thrown' });
    expect(r.p.running()).toEqual([]);
    expect(r.p.riftExit(r.ship, r.ctx())).toBeNull(); // (thrown once)
  });

  it('answers nothing for a rift that isn’t its own, and lets go when it closes unflown', () => {
    const r = hails();
    expect(r.p.riftExit(r.ship, r.ctx())).toBeNull();
    r.pieces.rift(r.ship); // (an ordinary rift, open)
    expect(r.p.ownsRift).toBe(false);
    expect(r.p.riftExit(r.ship, r.ctx())).toBeNull();
    expect(r.p.start('wormhole', r.ship, r.ctx())).toBe(false); // (the one mesh is the rift’s now)
    expect(r.p.running()).toEqual([]);
    r.pieces.open = null;
    r.p.start('wormhole', r.ship, r.ctx());
    r.pieces.open = null; // (its minute up)
    r.frame();
    expect(r.p.running()).toEqual([]);
    expect(r.p.ownsRift).toBe(false);
  });

  it('closes its rift when it’s let go, and opens nowhere with no room ahead', () => {
    const r = hails();
    r.p.start('wormhole', r.ship, r.ctx());
    r.p.clear();
    expect(r.pieces.closeRift).toHaveBeenCalledTimes(1);
    expect(r.p.running()).toEqual([]);
    const wall = [{ id: 'wall', at: [r.ship.x, r.ship.y, r.ship.z], r: 5000 }];
    const b = hails({ solids: wall });
    Object.assign(b.ship, { x: 130000, y: 2000, z: -9000 });
    expect(b.p.start('wormhole', b.ship, b.ctx({ force: true }))).toBe(false);
    expect(b.pieces.rift).not.toHaveBeenCalled();
    expect(b.p.running()).toEqual([]);
  });
});

describe('a trader', () => {
  it('hails from the deal’s station and reveals the merchant at its berth when approached', () => {
    const r = hails();
    expect(r.p.start('trader', r.ship, r.ctx({ zones: [station] }))).toBe(true);
    expect(r.npcs.add).not.toHaveBeenCalled();
    r.fly(3);
    expect(r.npcs.add).not.toHaveBeenCalled();
    r.to(station.at.map((v, k) => v + (k === 1 ? station.reach + 50 : 0)));
    r.frame();
    expect(r.npcs.add).toHaveBeenCalledTimes(1);
    const [npc, at, options] = r.npcs.add.mock.calls[0];
    expect(options).toEqual({ established: true });
    expect(npc).toBe(NPCS.lando);
    expect(Math.hypot(at.x - station.at[0], at.y - station.at[1], at.z - station.at[2])).toBeCloseTo(station.reach + NPC.park, 6);
    expect(r.deps.pick).toHaveBeenCalledWith(station.id);
    expect(r.deps.note).toHaveBeenCalledWith(EVENT.trader(NPCS.lando.name, station.name));
    expect(r.deps.emit).toHaveBeenCalledWith({ type: 'event', id: 'trader' });
    const [run] = r.p.running();
    expect(run).toMatchObject({ kind: 'trader', name: EVENT.name.trader, big: false, at: station.at });
    expect(r.p.busy).toBe(false);
    expect(r.p.start('trader', r.ship, r.ctx({ zones: [station] }))).toBe(false); // (one at a time)
  });

  it('finds the merchant after jumping to the selected station without issuing a second deal', () => {
    const r = hails();
    r.p.start('trader', r.ship, r.ctx({ zones: [station] }));
    const jump = { id: station.id };
    const park = { x: station.at[0], y: station.at[1] + station.reach + 10, z: station.at[2] };
    r.p.outOfJump(jump, park);
    r.p.clear();
    r.p.afterJump(jump, park);
    expect(r.npcs.add).toHaveBeenCalledOnce();
    expect(r.deps.pick).toHaveBeenCalledOnce();
    expect(r.deps.note).toHaveBeenCalledOnce();
    expect(r.p.running()[0].kind).toBe('trader');
  });

  it('makes the deal real: the station it picks pays well for a good, said with the hail', () => {
    const r = hails();
    r.deps = { ...r.deps, deal: vi.fn(() => 'They’re paying well for spice there, for 10 minutes') };
    r.p = createSignalsPlay(r.deps);
    expect(r.p.start('trader', r.ship, r.ctx({ zones: [station] }))).toBe(true);
    expect(r.deps.deal).toHaveBeenCalledWith({ id: station.id, name: station.name, at: station.at });
    expect(r.deps.note).toHaveBeenCalledWith(`${EVENT.trader(NPCS.lando.name, station.name)}. They’re paying well for spice there, for 10 minutes`);
  });

  it('is over once the merchant’s gone, or after the most it lasts', () => {
    const r = hails();
    r.p.start('trader', r.ship, r.ctx({ zones: [station] }));
    r.to(station.at);
    r.fly(5);
    expect(r.p.count).toBe(1);
    r.npcs.live.length = 0; // (it's left: you flew off to the station)
    r.frame();
    expect(r.p.running()).toEqual([]);
    const b = hails();
    b.p.start('trader', b.ship, b.ctx({ zones: [station] }));
    b.fly(EVENTS.trader.lasts[1] + 1, 1);
    expect(b.p.running()).toEqual([]);
  });

  it('forced with no station near, or for a side with no merchant, says so and leaves nothing', () => {
    const r = hails();
    expect(r.p.start('trader', r.ship, r.ctx({ zones: [], force: true }))).toBe(false);
    expect(r.deps.note).toHaveBeenLastCalledWith(EVENT.noTrader);
    expect(r.p.start('trader', r.ship, r.ctx({ zones: [station], side: SIDES.rickmorty, force: true }))).toBe(false);
    expect(r.npcs.add).not.toHaveBeenCalled();
    expect(r.deps.pick).not.toHaveBeenCalled();
    expect(r.p.running()).toEqual([]);
    const still = createSignalsPlay({ ...r.deps, npcs: null }); // (reduced motion: no characters)
    expect(still.start('trader', r.ship, r.ctx({ zones: [station], force: true }))).toBe(false);
  });

  it('doesn’t come when the station can’t be picked (a trip on, or a place of your own picked), nor twice with its merchant about', () => {
    const r = hails();
    r.deps.pick.mockReturnValue(false);
    expect(r.p.start('trader', r.ship, r.ctx({ zones: [station] }))).toBe(false);
    expect(r.npcs.add).not.toHaveBeenCalled();
    expect(r.p.running()).toEqual([]);
    r.deps.pick.mockReturnValue(true);
    r.npcs.live.push({ n: 3, npc: NPCS.lando, pos: { x: 0, y: 0, z: 0 } }); // (Lando's already come by)
    expect(r.p.start('trader', r.ship, r.ctx({ zones: [station] }))).toBe(false);
    expect(r.deps.pick).toHaveBeenCalledTimes(1);
  });
});

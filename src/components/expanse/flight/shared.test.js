import { describe, expect, it } from 'vitest';
import { SHARED_KEYS, createSharedWorld, groundIdsOf } from './shared';
import { TERRAIN_VERSION, planetSpecOf } from '../../../lib/land/flight/planetSpec';
import { planetField } from '../../../lib/land/flight/field';
import { flightRoute } from './planets';
import { BOLT, TURRET } from './turretRules';

const flush = () => new Promise((r) => setTimeout(r, 0));
const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';

// the loader as lib/durable's createEntityLoader answers, its events by hand
function fakeLoader() {
  const l = { listeners: new Set(), held: new Map(), placed: [], removed: [], damaged: [], refetched: [], updates: 0 };
  Object.assign(l, {
    on: (fn) => (l.listeners.add(fn), () => l.listeners.delete(fn)),
    emit: (e) => {
      if (e.type === 'remove') l.held.delete(e.id);
      else if (e.entity) l.held.set(e.entity.id, e.entity);
      l.listeners.forEach((fn) => fn(e));
    },
    update: () => l.updates++,
    all: () => [...l.held.values()],
    get: (id) => l.held.get(id) ?? null,
    refetch: (key) => l.refetched.push(key),
    async place(e) {
      l.placed.push(e);
      const entity = { id: ID, owner: 'me', ...e };
      l.emit({ type: 'add', entity });
      return entity;
    },
    async remove(id) {
      l.removed.push(id);
      l.emit({ type: 'remove', id });
      return true;
    },
    async damage(id, amount) {
      l.damaged.push([id, amount]);
      return 92;
    },
    dispose: () => {},
  });
  return l;
}
function fakeOnline() {
  const o = { sent: [], listeners: new Set(), list: [] };
  Object.assign(o, {
    status: 'online',
    update: () => {},
    peers: () => o.list,
    shot: (p, v) => o.sent.push(['shot', p, v]),
    built: (id, cell) => o.sent.push(['built', id, cell]),
    gone: (id) => o.sent.push(['gone', id]),
    cell: () => 'hoth/0,0',
    selfId: () => 'n-me',
    on: (fn) => (o.listeners.add(fn), () => o.listeners.delete(fn)),
    hear: (e) => o.listeners.forEach((fn) => fn(e)),
    stats: () => ({}),
    leave: () => (o.left = true),
  });
  return o;
}
function fakeDraw() {
  const d = { structures: new Map(), aims: new Map(), peers: [], bolts: [] };
  return Object.assign(d, {
    makeStructures: () => ({ set: (e) => d.structures.set(e.id, e), remove: (id) => d.structures.delete(id), has: (id) => d.structures.has(id), aim: (id, y, p) => d.aims.set(id, [y, p]), draw: () => {}, count: () => d.structures.size, dispose: () => {} }),
    makePeers: () => ({ draw: (list, at, ally = () => false, quip = () => null) => ((d.peers = list), (d.allies = list.filter((p) => ally(p.id)).map((p) => p.id)), (d.quips = list.map((p) => quip(p.id)))), count: () => d.peers.length, dispose: () => {} }),
    makeBolts: () => ({ draw: (list) => (d.bolts = list), dispose: () => {} }),
  });
}

const hoth = { id: 'hoth', pois: [{ id: 'echo-base', name: 'Echo Base', at: [1200, -800], r: 220, edge: 160, h: 12 }] };
const low = (extra = {}) => ({ x: 0, y: 20, z: 0, pitch: 0, yaw: 0, roll: 0, speed: 60, ...extra });
const snap = (pressed = [], held = []) => ({ pressed: new Set(pressed), action: (name) => held.includes(name) });

function world({ durable = true, loader = fakeLoader(), online = fakeOnline(), groundAt = () => 0, spec = hoth, signIn = async () => 'me', net } = {}) {
  const draw = fakeDraw();
  const told = [];
  let respawned = 0;
  const shared = createSharedWorld({
    parent: null,
    spec,
    palette: [],
    groundAt,
    tell: (type, data) => told.push([type, data]),
    respawn: () => respawned++,
    durable: durable ? {} : null,
    makeLoader: () => loader,
    makeOnline: () => online,
    signIn,
    ...(net ? { net } : {}),
    ...draw,
  });
  shared.join('Alpha');
  const toasts = () => told.filter(([t]) => t === 'toast').map(([, d]) => d.text);
  return { shared, loader, online, draw, told, toasts, respawns: () => respawned };
}

describe('the shared world’s keys', () => {
  it('are B to build, X to take down and Space to fire', () => {
    expect(SHARED_KEYS).toEqual({ build: ['KeyB'], unbuild: ['KeyX'], fire: ['Space'] });
  });

  it('fires with the controller shoulder', () => {
    const w = world();
    w.shared.step(0.016, low(), { pad: { rb: true } });
    expect(w.online.sent.some(([type]) => type === 'shot')).toBe(true);
  });
});

describe('building', () => {
  it('places a turret on the ground under the ship, on this ground’s version, then hints its cell', async () => {
    const w = world();
    await flush();
    w.shared.step(0.016, low(), snap(['KeyB']));
    await flush();
    expect(w.loader.placed).toHaveLength(1);
    expect(w.loader.placed[0]).toMatchObject({ type: 'turret', x: 0, y: 0, z: 0, hp: 100, terrainVersion: TERRAIN_VERSION, metadata: { pilot: 'Alpha', by: 'n-me' } });
    expect(w.online.sent).toContainEqual(['built', ID, 'hoth/0,0']);
    expect(w.toasts()).toEqual(['Turret built.']);
    expect(w.draw.structures.has(ID)).toBe(true);
  });

  it('says why not, and places nothing, too high', async () => {
    const w = world();
    await flush();
    w.shared.step(0.016, low({ y: 400 }), snap(['KeyB']));
    await flush();
    expect(w.loader.placed).toHaveLength(0);
    expect(w.toasts()[0]).toMatch(/under 60 m/);
  });

  it('reads what was built under a seeded id that wrapped onto this ground, beside its own', async () => {
    // (Astra's e:1,0:0 holds four planets where the old generator made seven: e:1,0:0:5 opens e:1,0:0:1's world)
    const spec = planetSpecOf('e:1,0:0:1');
    expect(groundIdsOf(spec)).toEqual(['e:1,0:0:1', 'e:1,0:0:5']);
    expect(groundIdsOf(planetSpecOf('e:1,0:0:5'))).toEqual(['e:1,0:0:1', 'e:1,0:0:5']);
    expect(groundIdsOf(planetSpecOf('e:1,0:1:1'))).toEqual(['e:1,0:1:1']);
    expect(groundIdsOf({ id: 'hoth' })).toEqual(['hoth']);
    const loaders = {};
    const draw = fakeDraw();
    const shared = createSharedWorld({
      parent: null, spec, palette: [], groundAt: () => 0, tell: () => {}, durable: {}, signIn: async () => 'me',
      makeLoader: ({ planetId }) => (loaders[planetId] = fakeLoader()), makeOnline: () => fakeOnline(), ...draw,
    });
    shared.join('Alpha');
    await flush();
    expect(Object.keys(loaders)).toEqual(['e:1,0:0:1', 'e:1,0:0:5']);
    const turret = (id) => ({ id, type: 'turret', owner: 'me', x: 0, y: 0, z: 0, rot: [0, 0, 0], hp: 100, terrainVersion: TERRAIN_VERSION });
    loaders['e:1,0:0:5'].emit({ type: 'add', entity: turret('old') });
    expect(draw.structures.has('old')).toBe(true);
    // (taken down where it is kept; a new one is placed under the ground's own id)
    shared.step(0.016, low(), snap(['KeyX']));
    await flush();
    expect(loaders['e:1,0:0:5'].removed).toEqual(['old']);
    shared.step(0.016, low(), snap(['KeyB']));
    await flush();
    expect(loaders['e:1,0:0:1'].placed).toHaveLength(1);
    expect(loaders['e:1,0:0:5'].placed).toHaveLength(0);
  });

  it('builds nothing on a cloud deck, whose ground is fog', async () => {
    const w = world({ spec: { id: 'bespin', pois: [], soft: true } });
    await flush();
    w.shared.step(0.016, low(), snap(['KeyB']));
    await flush();
    expect(w.loader.placed).toHaveLength(0);
    expect(w.toasts()).toEqual(['Nothing stands on a cloud deck.']);
  });

  it('keeps what was built before a world became a giant, unshown, and says so once', async () => {
    // (e:1,0:0:0, e:1,0:0:4 and e:1,0:2:0 were rock under the old generator and are giants under Astra's)
    const spec = planetSpecOf('e:1,0:0:4');
    expect(spec).toMatchObject({ soft: true, buildable: true });
    const w = world({ spec });
    await flush();
    const turret = (id) => ({ id, type: 'turret', owner: 'me', x: 5, y: 2, z: 5, rot: [0, 0, 0], hp: 100, terrainVersion: 7 });
    w.loader.emit({ type: 'add', entity: turret('a') });
    w.loader.emit({ type: 'add', entity: turret('b') });
    expect(w.draw.structures.size).toBe(0);
    expect(w.shared.adrift().map((e) => e.id)).toEqual(['a', 'b']);
    expect(w.toasts()).toEqual(['The ground built on here is gone: what was built is kept, not shown.']);
    // (none of it fires, and none of it is taken down from a cloud deck)
    expect(w.shared.prompt(low({ x: 5, z: 5 }))).toMatchObject({ build: false, unbuild: false });
    w.shared.step(0.016, low({ x: 5, z: 5 }), snap(['KeyX']));
    await flush();
    expect(w.loader.removed).toEqual([]);
  });

  it('with no durable layer, says so once and builds a turret of this visit’s own', async () => {
    const w = world({ durable: false });
    await flush();
    w.shared.step(0.016, low(), snap(['KeyB']));
    w.shared.step(0.016, low({ x: 100 }), snap(['KeyB']));
    await flush();
    expect(w.toasts()).toEqual(['Nothing is kept on this build.', 'Turret built.']);
    expect(w.draw.structures.size).toBe(2);
    // and X takes your own down
    w.shared.step(0.016, low({ x: 100 }), snap(['KeyX']));
    await flush();
    expect(w.draw.structures.size).toBe(1);
  });

  it('takes your own nearest down with X, and hints it gone', async () => {
    const w = world();
    await flush();
    w.shared.step(0.016, low(), snap(['KeyB']));
    await flush();
    w.shared.step(0.016, low({ x: 10 }), snap(['KeyX']));
    await flush();
    expect(w.loader.removed).toEqual([ID]);
    expect(w.online.sent).toContainEqual(['gone', ID]);
    expect(w.draw.structures.has(ID)).toBe(false);
  });
});

describe('what others build', () => {
  it('a built hint asks the loader for that cell again (the loader ignores a cell it doesn’t hold)', async () => {
    const w = world();
    await flush();
    w.online.hear({ type: 'built', id: ID, cell: 'hoth/4,4', key: '4,4' });
    expect(w.loader.refetched).toEqual(['4,4']);
  });

  it('a turret worn to nothing by someone else leaves, its slot let go of', async () => {
    const w = world();
    await flush();
    w.loader.emit({ type: 'add', entity: { id: 't1', type: 'turret', owner: 'you', x: 0, y: 0, z: -300, rot: [0, 0, 0], hp: 100, terrainVersion: TERRAIN_VERSION } });
    expect(w.draw.structures.has('t1')).toBe(true);
    w.loader.emit({ type: 'remove', id: 't1' });
    expect(w.draw.structures.has('t1')).toBe(false);
  });

  it('a thing built on an older ground is drawn on the ground there is now', async () => {
    const w = world({ groundAt: () => 40 });
    await flush();
    w.loader.emit({ type: 'add', entity: { id: 'old', type: 'beacon', owner: 'you', x: 5, y: 2, z: 5, rot: [0, 0, 0], terrainVersion: TERRAIN_VERSION - 1 } });
    w.loader.emit({ type: 'add', entity: { id: 'new', type: 'beacon', owner: 'you', x: 5, y: 2, z: 5, rot: [0, 0, 0], terrainVersion: TERRAIN_VERSION } });
    expect(w.draw.structures.get('old').y).toBe(40);
    expect(w.draw.structures.get('new').y).toBe(2);
  });

  it('fits a pre-Astra build to the current generated ground without rewriting its owner’s row', async () => {
    const row = { id: 'e:7,3:1:2', seed: '1311768467463790320', name: 'Ridge', radius: 47, type: 'forest', system: {} };
    const spec = planetSpecOf(row.id, { expanse: [row] });
    const { heightAt } = planetField(spec);
    const w = world({ spec, groundAt: heightAt });
    await flush();
    const saved = Object.freeze({ id: 'prior', type: 'wreck', owner: 'you', x: 2635, z: -442, y: -800, rot: [0, 1, 0], terrainVersion: 4 });
    w.loader.emit({ type: 'add', entity: saved });
    const placed = w.draw.structures.get(saved.id);
    expect(placed).toEqual({ ...saved, terrainVersion: TERRAIN_VERSION, y: heightAt(saved.x, saved.z) - 1 });
    expect(w.loader.get(saved.id)).toBe(saved);
    expect(w.loader.placed).toHaveLength(0);
    const now = { ...saved, terrainVersion: TERRAIN_VERSION, y: 147 };
    w.loader.emit({ type: 'change', entity: now });
    expect(w.draw.structures.get(saved.id)).toEqual(now);
    w.shared.dispose();
  });

  it('re-seats a saved roster turret at the same height from every new approach', () => {
    const id = 'e:1,0:0:1';
    const saved = Object.freeze({ id: 'old', type: 'turret', owner: 'you', x: 1048, z: -2601, y: -800, terrainVersion: 6 });
    const base = flightRoute(id).spec;
    expect(base.buildable).toBe(true);
    const y = planetField(base).heightAt(saved.x, saved.z);
    for (const search of ['?at=12,-40,90', '?at=-12,140,0']) {
      const { spec, landing } = flightRoute(id, { search });
      expect(landing.chart).toBeNull();
      const w = world({ spec, groundAt: planetField(spec).heightAt });
      w.loader.emit({ type: 'add', entity: saved });
      expect(w.draw.structures.get(saved.id)).toEqual({ ...saved, terrainVersion: TERRAIN_VERSION, y });
      expect(w.loader.get(saved.id)).toBe(saved);
      expect(w.loader.placed).toHaveLength(0);
      w.shared.dispose();
    }
  });
});

describe('turrets', () => {
  const theirs = { id: 't1', type: 'turret', owner: 'you', x: 0, y: 0, z: -200, rot: [0, Math.PI, 0], hp: 100, metadata: { by: 'n-you' }, terrainVersion: TERRAIN_VERSION };

  it('fire at your ship, and their bolts wear your shield down till you’re put back up', async () => {
    const w = world();
    await flush();
    w.loader.emit({ type: 'add', entity: theirs });
    // the ship hangs at the barrel’s height, straight down its line
    const ship = low({ y: TURRET.height, speed: 40 });
    for (let i = 0; i < 60 * 60 && !w.respawns(); i++) w.shared.step(1 / 60, ship, snap());
    expect(w.respawns()).toBe(1);
    expect(w.toasts().at(-1)).toMatch(/^Shot down/);
  });

  it('never fire at their owner', async () => {
    const w = world();
    await flush();
    w.loader.emit({ type: 'add', entity: { ...theirs, owner: 'me' } });
    for (let i = 0; i < 600; i++) w.shared.step(1 / 60, low({ y: TURRET.height }), snap());
    expect(w.shared.stats().bolts).toBe(0);
    expect(w.respawns()).toBe(0);
  });

  it('take your bolts’ damage through the database', async () => {
    const w = world();
    await flush();
    w.loader.emit({ type: 'add', entity: { ...theirs, z: -100 } });
    // nose at it (yaw 0 is −z), Space held a while
    for (let i = 0; i < 30; i++) w.shared.step(1 / 60, low({ y: TURRET.height, speed: 40 }), snap([], ['fire']));
    await flush();
    expect(w.loader.damaged.length).toBeGreaterThan(0);
    expect(w.loader.damaged[0]).toEqual(['t1', TURRET.damage]);
    expect(w.online.sent.some(([t]) => t === 'shot')).toBe(true);
    expect(BOLT.speed).toBeGreaterThan(0);
  });
});

describe('the other pilots', () => {
  it('are drawn from the room’s peers each frame', async () => {
    const w = world();
    await flush();
    w.online.list = [{ id: 'b', name: 'Bravo', pose: { x: 1, y: 2, z: 3, pitch: 0, yaw: 0, roll: 0, speed: 100 } }];
    w.shared.step(0.016, low(), snap());
    w.shared.draw([0, 0, 0]);
    expect(w.draw.peers.map((p) => p.id)).toEqual(['b']);
  });

  it('give the map the pilots near you and what’s built round you', async () => {
    const w = world();
    await flush();
    w.online.list = [{ id: 'b', name: 'Bravo', pose: { x: 1, y: 2, z: 3, pitch: 0, yaw: 0, roll: 0, speed: 100 } }];
    w.loader.emit({ type: 'add', entity: { id: 't1', type: 'turret', owner: 'you', x: 5, y: 0, z: 6, rot: [0, 0, 0], hp: 100, terrainVersion: TERRAIN_VERSION } });
    expect(w.shared.pilots().map((p) => [p.id, p.name, p.pose.x])).toEqual([['b', 'Bravo', 1]]);
    expect(w.shared.built().map((e) => [e.id, e.type, e.x, e.z])).toEqual([['t1', 'turret', 5, 6]]);
    w.shared.join(null);
    expect(w.shared.pilots()).toEqual([]);
  });

  it('count your allies among them on the prompt, as the roster has them now', async () => {
    const w = world();
    const allies = new Set(['b']);
    w.shared.join(null);
    w.shared.join('Alpha', () => false, (id) => allies.has(id));
    await flush();
    w.online.list = [
      { id: 'b', name: 'Bravo', pose: { x: 1, y: 2, z: 3, pitch: 0, yaw: 0, roll: 0, speed: 100 } },
      { id: 'c', name: 'Charlie', pose: { x: 9, y: 2, z: 3, pitch: 0, yaw: 0, roll: 0, speed: 100 } },
    ];
    expect(w.shared.prompt(low())).toMatchObject({ others: 2, allies: 1 });
    // (an alliance made while you're both here counts at once)
    allies.add('c');
    expect(w.shared.prompt(low()).allies).toBe(2);
  });

  it('hand the drawing who of them is an ally, so their wedges wear the ally green', async () => {
    const w = world();
    w.shared.join(null);
    w.shared.join('Alpha', () => false, (id) => id === 'b');
    await flush();
    w.online.list = [
      { id: 'b', name: 'Bravo', pose: { x: 1, y: 2, z: 3, pitch: 0, yaw: 0, roll: 0, speed: 100 } },
      { id: 'c', name: 'Charlie', pose: { x: 9, y: 2, z: 3, pitch: 0, yaw: 0, roll: 0, speed: 100 } },
    ];
    w.shared.draw([0, 0, 0]);
    expect(w.draw.allies).toEqual(['b']);
  });

  it('hand the drawing what each of them has just said, as it hands who’s an ally', async () => {
    const w = world();
    const said = new Map([['c', 'Watch out']]);
    w.shared.join(null);
    w.shared.join(
      'Alpha',
      () => false,
      () => false,
      (id) => said.get(id) ?? null,
    );
    await flush();
    w.online.list = [
      { id: 'b', name: 'Bravo', pose: { x: 1, y: 2, z: 3, pitch: 0, yaw: 0, roll: 0, speed: 100 } },
      { id: 'c', name: 'Charlie', pose: { x: 9, y: 2, z: 3, pitch: 0, yaw: 0, roll: 0, speed: 100 } },
    ];
    w.shared.draw([0, 0, 0]);
    expect(w.draw.quips).toEqual([null, 'Watch out']);
    // (asked each frame: a line said in flight shows at once)
    said.set('b', 'Hello');
    w.shared.draw([0, 0, 0]);
    expect(w.draw.quips).toEqual(['Hello', 'Watch out']);
  });

  it('have no allies with no one to ask (joined as the older pages join)', async () => {
    const w = world();
    await flush();
    w.online.list = [{ id: 'b', name: 'Bravo', pose: { x: 1, y: 2, z: 3, pitch: 0, yaw: 0, roll: 0, speed: 100 } }];
    expect(w.shared.prompt(low())).toMatchObject({ others: 1, allies: 0 });
    // (nor anything said)
    w.shared.draw([0, 0, 0]);
    expect(w.draw.quips).toEqual([null]);
  });

  it('go when you leave the room', async () => {
    const w = world();
    await flush();
    w.shared.join(null);
    expect(w.online.left).toBe(true);
  });
});

describe('a world nothing may be built on', () => {
  const generated = { id: 'e:3,-2:0:1', pois: [], buildable: false };

  it('says so, and places nothing, kept or not', async () => {
    const w = world({ spec: generated });
    await flush();
    w.shared.step(0.016, low(), snap(['KeyB']));
    await flush();
    expect(w.loader.placed).toHaveLength(0);
    expect(w.toasts()).toEqual(['Nothing can be built on this world.']);
    expect(w.draw.structures.size).toBe(0);
  });

  it('writes nothing to the durable world: no sign-in, nothing to take down, nothing held of its own', async () => {
    let asked = 0;
    const w = world({ spec: generated, signIn: async () => (asked++, 'me') });
    await flush();
    w.shared.step(0.016, low(), snap(['KeyX']));
    await flush();
    expect(asked).toBe(0);
    expect(w.loader.placed).toHaveLength(0);
    expect(w.loader.removed).toHaveLength(0);
    expect(w.shared.prompt(low())).toMatchObject({ build: false, unbuild: false, kept: false });
    expect(w.shared.built()).toEqual([]);
  });

  // (the owner's rule: nothing a visitor did is lost; a turret stored on such a world before it
  // became read-only is still drawn there, and still stands)
  it('still shows what was built there before, and a hit on it writes nothing', async () => {
    const w = world({ spec: generated });
    await flush();
    w.loader.emit({ type: 'add', entity: { id: ID, type: 'turret', owner: 'someone', x: 0, y: 0, z: 0, hp: 100, metadata: {} } });
    expect(w.draw.structures.has(ID)).toBe(true);
    w.shared.step(0.016, low(), snap());
    expect(w.loader.updates).toBeGreaterThan(0);
    expect(w.loader.damaged).toEqual([]);
  });

  it('keeps the room: shots still go out', async () => {
    const w = world({ spec: generated });
    await flush();
    w.shared.step(0.016, low(), snap([], ['fire']));
    expect(w.online.sent.some(([t]) => t === 'shot')).toBe(true);
  });
});

describe('the room it joins', () => {
  // what the world asked of its makers
  function asked(opts) {
    const got = { online: null, loader: null };
    const shared = createSharedWorld({
      parent: null,
      palette: [],
      groundAt: () => 0,
      durable: {},
      signIn: async () => 'me',
      makeLoader: (o) => ((got.loader = o), fakeLoader()),
      makeOnline: (o) => ((got.online = o), fakeOnline()),
      ...fakeDraw(),
      ...opts,
    });
    shared.join('Alpha');
    shared.dispose();
    return got;
  }

  it('joins the room of its chart, and keeps what is built under the planet', () => {
    const spec = { id: 'e:1,0:3:2', pois: [], buildable: false };
    const got = asked({ spec, net: 'e_1c0_3_2_k4c7' });
    expect(got.online.planetId).toBe('e_1c0_3_2_k4c7');
    expect(got.loader.planetId).toBe('e:1,0:3:2');
    // (with no chart named, the planet's own room: Hoth's is Hoth's)
    expect(asked({ spec: hoth }).online.planetId).toBe('hoth');
    expect(asked({ spec }).online.planetId).toBe('e_1c0_3_2');
  });

  // (online.js hears a hint only in its own room's tags: one in the planet's would be dropped)
  it('names the cell of a built hint in the room’s own tags', async () => {
    const w = world({ net: 'hoth_k1c2' });
    await flush();
    w.shared.step(0.016, low(), snap(['KeyB']));
    await flush();
    expect(w.online.sent).toContainEqual(['built', ID, 'hoth_k1c2/0,0']);
    expect(w.loader.placed).toHaveLength(1);
  });
});

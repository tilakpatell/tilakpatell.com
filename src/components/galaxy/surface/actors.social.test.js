import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createDispositionStore } from '../../../lib/ai/dispositionStore';
import { reserve, taken } from '../../../lib/ai/needs';
import { createActors } from './actors';
import { createSolids } from './walker';

const DT = 1 / 30;
const YOU = { x: 0, y: 0, z: 0, yaw: 0, speed: 0 };
const flat = { heightAt: () => 0, solids: null, normalAt: () => [0, 1, 0], reach: 600 };
const worker = { id: 'worker', kind: 'villager', at: [0, 2], face: Math.PI, speed: 1, says: ['The authored line.'] };
async function create(life = [worker], opts = {}) {
  const system = createActors({ parent: new THREE.Group(), world: flat, life, place: 'social-test',
    memory: createDispositionStore({ storage: null }),
    figure: () => {
      const calls = [];
      return Promise.resolve({ model: new THREE.Group(), tall: 1.8, calls, update() {}, dispose() {},
        react: (event, ctx) => (calls.push(['react', event, ctx]), true),
        play: (event, ctx) => calls.push(['play', event, ctx]), stop() {}, base() {}, look() {} });
    }, ...opts });
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
  system.update(DT, YOU);
  return system;
}
const step = (system, seconds, you = YOU) => {
  for (let t = 0; t < seconds; t += DT) system.update(DT, you, YOU);
};

describe('ordinary life and deliberate attention', () => {
  it('keeps walking past a nearby player without losing its destination', async () => {
    const system = await create();
    const a = system.actors[0];
    Object.assign(a.b, { to: [10, 2], wait: 0 });
    step(system, 1);
    expect(a.b.x).toBeGreaterThan(0.4);
    expect(a.b.to).toEqual([10, 2]);
    expect(a.near).toBe(false);
  });

  it('holds deliberate attention for a finite period, retaining destination and dwell despite repeated presses', async () => {
    const system = await create();
    const a = system.actors[0];
    Object.assign(a.b, { to: [10, 2], wait: 0.8 });
    expect(system.engage(a, { you: YOU })).toBe(true);
    const until = a.attention.until;
    for (let i = 0; i < 90; i++) {
      system.update(DT, YOU);
      system.engage(a, { you: YOU });
    }
    expect(a.b.to).toEqual([10, 2]);
    expect(a.b.wait).toBe(0.8);
    expect(a.attention.until).toBe(until);
    step(system, 3);
    expect(a.b.x).toBeGreaterThan(0.4);
    expect(a.near).toBe(false);
  });

  it('lets occupied work continue with its reservation and a talking gesture', async () => {
    const system = await create([worker], { wants: [{ id: 'bench', kind: 'work', at: [0, 2], slots: 1, clip: 'interact', pause: 20 }] });
    const a = system.actors[0];
    const q = system.places[0];
    reserve(q, a.b);
    Object.assign(a.b, { to: null, wait: 10, use: { want: q, face: 0 } });
    expect(system.social(a, 'work', { you: YOU }).text).toMatch(/working/);
    step(system, 1);
    expect(a.b.use.want).toBe(q);
    expect(a.b.wait).toBeLessThan(9.1);
    expect(taken(q)).toBe(1);
    expect(a.fig.calls.some((c) => c[0] === 'react' && c[1] === 'say')).toBe(true);
  });

  it.each(['distance', 'zone', 'wall', 'danger'])('ends attention immediately on %s', async (reason) => {
    const solids = createSolids();
    const system = await create([worker], { world: { ...flat, solids } });
    const a = system.actors[0];
    Object.assign(a.b, { to: [10, 2], wait: 0 });
    system.engage(a, { you: YOU });
    if (reason === 'wall') solids.box(0, 1, 2, 0.05);
    if (reason === 'zone') system.setZone(true, 'inside');
    if (reason === 'danger') system.hear({ at: { x: 0, y: 1.6, z: 0 }, by: 'player' });
    system.update(DT, reason === 'distance' ? { ...YOU, x: 20 } : YOU);
    expect(a.near).toBe(false);
    expect(a.attention.until).toBeLessThanOrEqual(0);
  });
});

describe('conversation targets', () => {
  it('prefers the person in front using surface yaw, with nearest fallback', async () => {
    const system = await create([{ ...worker, at: [1, 0], still: true }, { ...worker, id: 'front', at: [0, 2], still: true }]);
    expect(system.talker(0, 0, 3, 0, { yaw: 0 }).spec.id).toBe('front');
    expect(system.talker(0, 0, 3, 0).spec.id).toBe('worker');
  });

  it('executes a conversation throughout the scene’s authored interaction reach', async () => {
    const system = await create([{ ...worker, at: [0, 3.1], still: true }]);
    const a = system.talker(0, 0, 3.2, 0);
    expect(a).toBe(system.actors[0]);
    expect(system.socialOptions(a, { you: YOU }).length).toBeGreaterThan(0);
    expect(system.say(a, { you: YOU }).text).toBe('The authored line.');
  });

  it('uses exact eye rays through nearby thin walls, low barriers and overhead slabs', async () => {
    for (const [bounds, visible] of [[{}, false], [{ top: 0.5 }, true], [{ base: 3, top: 4 }, true]]) {
      const solids = createSolids();
      solids.box(0, 0.4, 2, 0.05, 0, bounds);
      const system = await create([{ ...worker, at: [0, 0.8], still: true }], { world: { ...flat, solids } });
      expect(Boolean(system.talker(0, 0, 3, 0))).toBe(visible);
      expect(Boolean(system.social(system.actors[0], 'work', { you: YOU }))).toBe(visible);
    }
  });

  it('revalidates stale targets before any text, memory, gesture or attention mutation', async () => {
    for (const reason of ['hidden', 'culled', 'unloaded', 'floor', 'zone', 'distance', 'foreign', 'danger']) {
      const system = await create([{ ...worker, still: true }]);
      let a = system.actors[0];
      if (reason === 'hidden') system.hide('worker');
      if (reason === 'culled') a.culled = true;
      if (reason === 'unloaded') a.fig = null;
      if (reason === 'floor') a.holder.position.y = 4;
      if (reason === 'zone') system.setZone(true, 'inside');
      if (reason === 'distance') a.b.z = 20;
      if (reason === 'foreign') a = { ...a };
      if (reason === 'danger') system.hear({ at: { x: 0, y: 1.6, z: 0 }, by: 'player' });
      const before = a.disposition.save();
      expect(system.socialOptions(a, { you: YOU }), reason).toEqual([]);
      expect(system.social(a, 'work', { you: YOU }), reason).toBeNull();
      expect(system.say(a, { you: YOU }), reason).toBeNull();
      expect(system.engage(a, { you: YOU }), reason).toBe(false);
      expect(a.disposition.save(), reason).toEqual(before);
      expect(a.said, reason).toBe(0);
    }
  });

  it('can speak to a person inside their own zone, and preserves a large actor reach', async () => {
    const system = await create([{ ...worker, at: [0, 5], still: true, zone: 'inside', reach: 6 }]);
    system.setZone(true, 'inside');
    expect(system.talker(0, 0, 3, 0, { zone: 'inside' })).toBe(system.actors[0]);
    expect(system.say(system.actors[0], { you: YOU, zone: 'inside' }).text).toBe('The authored line.');
  });
});

describe('context, authored dialogue and actual help', () => {
  it('keeps optional social responses separate from authored dialogue and quest state', async () => {
    const system = await create([{ ...worker, still: true, quest: 'errand' }]);
    const a = system.actors[0];
    expect(system.greet(a, { you: YOU }).text).toBe('Hello there.');
    expect(a.said).toBe(0);
    expect(system.greet(a, { you: YOU })).toBeNull();
    expect(system.say(a, { you: YOU }).text).toBe('The authored line.');
    expect(a.said).toBe(1);
    expect(a.spec.quest).toBe('errand');
  });

  it('accepts an eligible apology once, while authored quests remain available to a wary player', async () => {
    const system = await create([{ ...worker, still: true }]);
    const a = system.actors[0];
    a.disposition.notice({ kind: 'blast', by: 'player', witnessed: true });
    step(system, 40);
    expect(system.socialOptions(a, { you: YOU }).some((o) => o.intent === 'apologise')).toBe(true);
    const before = a.disposition.view().grievance;
    expect(system.social(a, 'apologise', { you: YOU }).text).toMatch(/forget/);
    expect(a.disposition.view().grievance).toBeLessThan(before);
    step(system, 2);
    expect(system.social(a, 'apologise', { you: YOU })).toBeNull();
    expect(system.say(a, { you: YOU }).text).toBe('The authored line.');
  });

  it('a fixed quest keeper acknowledges lingering stress without locking the authored quest', async () => {
    const system = await create([{ ...worker, still: true }]);
    const a = system.actors[0];
    system.hear({ at: { x: 0, y: 1.6, z: 0 }, by: 'player', kind: 'blast' });
    step(system, 4);
    expect(a.disposition.view().stress).toBeGreaterThan(0.25);
    expect(system.social(a, 'work', { you: YOU }).text).toMatch(/shaken/);
    expect(system.say(a, { you: YOU }).text).toBe('The authored line.');
  });

  it('credits only the actual giver once, including hidden givers without a remote gesture', async () => {
    const system = await create([{ ...worker, still: true }, { ...worker, id: 'other', at: [2, 0], still: true }]);
    const [a, other] = system.actors;
    system.hide('worker');
    const before = a.fig.calls.length;
    expect(system.helped('missing', 'errand')).toBe(false);
    expect(system.helped('worker', 'errand')).toBe(true);
    expect(system.helped('worker', 'errand')).toBe(false);
    expect(a.disposition.view().helped).toBe(1);
    expect(other.disposition.view().helped).toBe(0);
    expect(a.fig.calls).toHaveLength(before);
    system.hide('worker', false);
    expect(system.greet(a, { you: YOU }).text).toMatch(/remember your help/);
  });

  it('persists accepted conversation events immediately, without waiting for scene disposal', async () => {
    const values = new Map();
    const storage = { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) };
    const options = () => ({ memory: createDispositionStore({ storage }) });
    const first = await create([{ ...worker, still: true }], options());
    const a = first.actors[0];
    a.disposition.notice({ kind: 'blast', by: 'player', witnessed: true });
    step(first, 40);
    expect(first.social(a, 'apologise', { you: YOU })).not.toBeNull();
    step(first, 2);
    expect(first.greet(a, { you: YOU })).not.toBeNull();
    const next = await create([{ ...worker, still: true }], options());
    expect(next.actors[0].disposition.view().grievance).toBeGreaterThan(0.2);
    expect(next.socialOptions(next.actors[0], { you: YOU }).map((o) => o.intent)).toEqual(['work']);
  });

  it('persists new harm and renewed quiet waiting before a reload, with one flush per bounded sound batch', async () => {
    const values = new Map();
    let writes = 0;
    const storage = { getItem: (key) => values.get(key), setItem: (key, value) => { writes++; values.set(key, value); } };
    const options = () => ({ memory: createDispositionStore({ storage }) });
    const first = await create([{ ...worker, still: true }], options());
    first.hear({ at: { x: 0, y: 1.6, z: 0 }, by: 'player', kind: 'blast' });
    first.update(DT, YOU);
    const afterHarm = await create([{ ...worker, still: true }], options());
    expect(afterHarm.actors[0].disposition.view().grievance).toBeGreaterThan(0);
    expect(afterHarm.actors[0].disposition.view().canApologise).toBe(false);
    step(afterHarm, 40);
    expect(afterHarm.actors[0].disposition.view().canApologise).toBe(true);
    afterHarm.greet(afterHarm.actors[0], { you: YOU }); // persist an eligible repair
    const before = writes;
    for (const x of [0, 3, 6, 9]) afterHarm.hear({ at: { x, y: 1.6, z: 0 }, kind: 'blast' });
    afterHarm.update(DT, YOU);
    expect(writes - before).toBe(1);
    const returned = await create([{ ...worker, still: true }], options());
    expect(returned.actors[0].disposition.view().canApologise).toBe(false);
    expect(returned.social(returned.actors[0], 'apologise', { you: YOU })).toBeNull();
    step(returned, 8);
    expect(returned.actors[0].disposition.view().canApologise).toBe(false);
  });
});

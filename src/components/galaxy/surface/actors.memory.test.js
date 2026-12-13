import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createDispositionStore } from '../../../lib/ai/dispositionStore';
import { reserve, slotOf, taken } from '../../../lib/ai/needs';
import { createActors, think } from './actors';
import { createSolids } from './walker';

const DT = 1 / 30;
const ORIGIN = { x: 0, y: 0, z: 0, yaw: 0, speed: 0 };
const flat = { heightAt: () => 0, solids: null, normalAt: () => [0, 1, 0], reach: 600 };
async function create(life, opts = {}) {
  const figs = [];
  const system = createActors({
    parent: new THREE.Group(), world: flat, place: 'test-town', life,
    memory: createDispositionStore({ storage: null }),
    figure: () => {
      const calls = [];
      const fig = { model: new THREE.Group(), tall: 1.8, calls, update() {}, dispose() {},
        react: (event) => (calls.push(event), { clip: event }),
        play: (clip) => calls.push(clip), stop() {}, base() {}, look: (p) => calls.push(['look', p]) };
      figs.push(fig);
      return Promise.resolve(fig);
    }, ...opts,
  });
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
  return { system, figs };
}
const step = (system, seconds, you = null) => {
  for (let t = 0; t < seconds; t += DT) system.update(DT, you, ORIGIN);
};

describe('people keep an ordinary life through a scare', () => {
  it('does not carry an abandoned patrol dwell to an unrelated destination', () => {
    const b = { x: 0, z: 0, yaw: Math.PI / 2, to: [3, 0], speed: 1, wait: 0, home: [0, 0], resumeWait: 20 };
    think(b, { speed: 1 }, DT, () => 0.5, { avoid: () => true, t: 1 });
    expect(b.to).toBeNull();
    expect(b.resumeWait).toBeNull();
  });

  it('a nearby talker escapes instead of being held by the conversation range', async () => {
    const { system } = await create([{ id: 'worker', kind: 'villager', at: [1, 0], says: ['A quiet day.'], speed: 1 }]);
    step(system, 0.2, ORIGIN);
    system.hear({ at: { x: 0, y: 1.4, z: 0 }, by: 'player' });
    step(system, 3, ORIGIN);
    expect(Math.hypot(system.actors[0].b.x, system.actors[0].b.z)).toBeGreaterThan(3);
    expect(system.actors[0].disposition.view().stress).toBeGreaterThan(0);
  });

  it('returns to unfinished work after repeated shots, with no occupied slot while away', async () => {
    const { system } = await create([{ kind: 'villager', at: [3, 0], needs: ['work'], speed: 2 }], {
      wants: [{ id: 'work', kind: 'work', at: [3, 0], slots: 1, clip: 'interact', pause: 30 }],
    });
    const a = system.actors[0];
    const q = system.places[0];
    reserve(q, a.b);
    Object.assign(a.b, { to: null, wait: 9, want: null, use: { want: q, face: 0 } });
    system.hear({ at: [0, 0] });
    step(system, 0.1);
    expect(taken(q)).toBe(0);
    expect(a.b.interrupted.wait).toBe(9);
    step(system, 2);
    system.hear({ at: [0, 0] });
    step(system, 0.1);
    expect(a.b.interrupted.wait).toBe(9);
    let resumed = false;
    for (let t = 0; t < 60; t += DT) {
      system.update(DT, null, ORIGIN);
      if (a.b.use?.want === q) { resumed = true; break; }
    }
    expect(resumed).toBe(true);
    expect(a.b.wait).toBeLessThanOrEqual(9);
    expect(a.b.wait).toBeGreaterThan(8);
    expect(slotOf(q, a.b)).toBe(0);
  });

  it('releases reservations when hidden and disposed, and fixed quest actors stay put', async () => {
    const { system } = await create([{ id: 'keeper', kind: 'villager', at: [3, 0], still: true, says: ['Welcome.'] }], {
      wants: [{ id: 'work', kind: 'work', at: [3, 0], slots: 1 }],
    });
    const a = system.actors[0];
    const q = system.places[0];
    system.hear({ at: [0, 0] });
    step(system, 4, ORIGIN);
    expect([a.b.x, a.b.z]).toEqual([3, 0]);
    expect(system.say(a).text).toBe('Welcome.');
    reserve(q, a.b);
    a.b.want = q;
    system.hide('keeper');
    expect(taken(q)).toBe(0);
    system.hide('keeper', false);
    reserve(q, a.b);
    a.b.want = q;
    system.dispose();
    expect(taken(q)).toBe(0);
  });
});

describe('only a witnessed source earns a grudge', () => {
  it('cannot identify a source through a thin wall less than a metre away', async () => {
    const solids = createSolids();
    solids.box(0, 0.4, 2, 0.05);
    const { system } = await create([{ kind: 'villager', at: [0, 0], face: 0, still: true }], { world: { ...flat, solids } });
    system.hear({ at: { x: 0, y: 1.4, z: 0.8 }, by: 'player' });
    system.update(DT, null, ORIGIN);
    const state = system.actors[0].disposition.view();
    expect(state.stress).toBeGreaterThan(0);
    expect(state.grievance).toBe(0);
  });

  it('recognises a source over a low barrier and under an overhead one', async () => {
    const solids = createSolids();
    solids.box(0, 3, 2, 0.25, 0, { top: 0.5 });
    solids.box(0, 5, 2, 0.25, 0, { base: 3, top: 4 });
    const { system } = await create([{ kind: 'villager', at: [0, 0], face: 0, still: true }], { world: { ...flat, solids } });
    system.hear({ at: { x: 0, y: 1.4, z: 8 }, by: 'player' });
    system.update(DT, null, ORIGIN);
    expect(system.actors[0].disposition.view().grievance).toBeGreaterThan(0);
  });

  it('hears through a wall without identifying the player behind it', async () => {
    const solids = createSolids();
    solids.box(0, -4, 4, 0.5);
    const { system } = await create([{ id: 'listener', kind: 'villager', at: [0, -8], face: 0, still: true }], { world: { ...flat, solids } });
    system.hear({ at: { x: 0, y: 1.4, z: 0 }, by: 'player' });
    system.update(DT, null, ORIGIN);
    expect(system.actors[0].disposition.view().stress).toBeGreaterThan(0);
    expect(system.actors[0].disposition.view().grievance).toBe(0);
  });

  it('keeps unknown gunfire and another floor unattributed, and recognises the explicit player', async () => {
    const { system } = await create([
      { id: 'front', kind: 'villager', at: [0, -8], face: 0, still: true },
      { id: 'back', kind: 'villager', at: [0, -8], face: Math.PI, still: true },
      { id: 'floor', kind: 'villager', at: [0, -8], face: 0, still: true },
      { id: 'room', kind: 'villager', at: [0, -8], face: 0, still: true, zone: 'room' },
    ]);
    step(system, 0.1);
    system.actors[2].holder.position.y = 15;
    system.hear({ at: { x: 0, y: 1.4, z: 0 } });
    system.update(DT, null, ORIGIN);
    expect(system.actors.every((a) => a.disposition.view().grievance === 0)).toBe(true);
    system.actors[2].holder.position.y = 15;
    system.hear({ at: { x: 0, y: 1.4, z: 0 }, by: 'player' });
    system.update(DT, null, ORIGIN);
    expect(system.actors[0].disposition.view().grievance).toBeGreaterThan(0);
    for (const a of system.actors.slice(1)) expect(a.disposition.view().grievance).toBe(0);
  });

  it('retains the named person across recreation and does not wave at a remembered aggressor', async () => {
    const values = new Map();
    const storage = { getItem: (k) => values.get(k), setItem: (k, v) => values.set(k, v) };
    const life = [{ id: 'keeper', kind: 'villager', at: [0, -3], face: 0, still: true, says: ['Welcome.'] }];
    const first = await create(life, { memory: createDispositionStore({ storage }) });
    first.system.hear({ at: { x: 0, y: 1.4, z: 0 }, by: 'player', kind: 'blast' });
    step(first.system, 0.1);
    const grudge = first.system.actors[0].disposition.view().grievance;
    first.system.dispose();
    const next = await create(life, { memory: createDispositionStore({ storage }) });
    expect(next.system.actors[0].disposition.view().grievance).toBe(grudge);
    step(next.system, 1, ORIGIN);
    expect(next.figs[0].calls).not.toContain('greet');
    expect(next.system.say(next.system.actors[0]).text).toBe('Welcome.');
  });

  it('a repeated friendly encounter builds familiarity without changing authored dialogue', async () => {
    const { system, figs } = await create([{ id: 'keeper', kind: 'villager', at: [0, -8], still: true, says: ['Welcome.'] }]);
    const a = system.actors[0];
    step(system, 0.1, ORIGIN);
    expect(figs[0].calls.some((c) => c[0] === 'look' && c[1])).toBe(false);
    const nearby = { ...ORIGIN, z: -6 };
    expect(system.say(a, { you: nearby }).text).toBe('Welcome.');
    const first = a.disposition.view().familiarity;
    system.say(a, { you: nearby });
    expect(a.disposition.view().familiarity).toBe(first);
    step(system, 31);
    system.say(a, { you: nearby });
    expect(a.disposition.view().mood).toBe('familiar');
    step(system, 0.1, ORIGIN);
    expect(figs[0].calls.some((c) => c[0] === 'look' && c[1]?.x === 0 && c[1]?.z === 0)).toBe(true);
  });
});

describe('a crowd hears bounded work', () => {
  it('coalesces a repeated shot and processes at most four of sixteen retained sounds a frame', async () => {
    const { system, figs } = await create([{ kind: 'villager', at: [0, 0], still: true }]);
    for (let i = 0; i < 100; i++) system.hear({ at: [1, 0] });
    system.update(DT, null, ORIGIN);
    expect(figs[0].calls.filter((x) => x === 'gunfire')).toHaveLength(1);
    figs[0].calls.length = 0;
    for (let i = 0; i < 25; i++) system.hear({ at: [-24 + i * 2, 0] });
    system.update(DT, null, ORIGIN);
    expect(figs[0].calls.filter((x) => x === 'gunfire')).toHaveLength(4);
    for (let i = 0; i < 5; i++) system.update(DT, null, ORIGIN);
    expect(figs[0].calls.filter((x) => x === 'gunfire')).toHaveLength(16);
    expect(system.actors[0].disposition.view().memories).toHaveLength(1);
  });
});

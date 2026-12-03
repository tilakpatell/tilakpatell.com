import { beforeAll, describe, expect, it } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { createStore } from '../../../runtime/store';
import { universeStore } from '../../../runtime/local';
import { UNIVERSE, fullSector } from '../../expanse/shared/gen';
import { KNOWN, createKnown, knowable, systemIdOf } from './known';

const fresh = () => createStore({ indexedDB: new IDBFactory(), name: 'tp-universe', tables: [KNOWN.table] });
const keys = async (store) => (await store.list(KNOWN.table)).map(([k]) => k).sort();
let s;
beforeAll(() => {
  s = fullSector(UNIVERSE, 1, 0, 0);
});

describe('the places you know', () => {
  it('is the table the universe’s own store holds', async () => {
    expect(await universeStore().set(KNOWN.table, 'E:1,0:3', { how: 'named', t: 1 })).toBe(true);
  });
  it('keeps ids in the generator’s form and what you did there, never lowered', async () => {
    let now = 100;
    const k = createKnown({ store: fresh(), clock: () => now });
    await k.ready;
    expect(k.add('e:1,0:3', 'named')).toBe(true);
    expect([k.has('E:1,0,0:3'), k.how('E:1,0:3')]).toEqual([true, 'named']);
    for (const bad of ['marvel', 'nonsense', '', null]) expect(k.add(bad, 'visited')).toBe(false);
    expect(k.add('E:1,0:3', 'bogus')).toBe(false);
    now = 200;
    expect(k.add('E:1,0:3', 'visited')).toBe(true);
    expect(k.add('E:1,0:3', 'named')).toBe(false);
    expect(k.how('E:1,0:3')).toBe('visited');
  });
  it('lasts: the next visit reads what this one wrote, adds before the read included', async () => {
    const store = fresh();
    let n = 0;
    const a = createKnown({ store, clock: () => ++n });
    a.add('E:1,0:3', 'visited');
    await a.ready;
    a.add('E:2,0:5:1', 'named');
    await a.flush();
    const b = createKnown({ store });
    await b.ready;
    expect(b.list().map((r) => [r.id, r.how])).toEqual([['E:2,0:5:1', 'named'], ['E:1,0:3', 'visited']]);
  });
  it('drops the oldest past its cap, from memory and the table alike', async () => {
    const store = fresh();
    let n = 0;
    const k = createKnown({ store, clock: () => ++n, cap: 5, slack: 2 });
    await k.ready;
    for (let i = 0; i < 6; i++) k.add(`E:1,0:${i}`, 'named');
    await k.flush();
    expect(k.size).toBe(4);
    expect([k.has('E:1,0:0'), k.has('E:1,0:1'), k.has('E:1,0:5')]).toEqual([false, false, true]);
    expect(await keys(store)).toEqual(k.list().map((r) => r.id).sort());
  });
  it('moves a place up when it is visited again after an hour, and no sooner', async () => {
    let now = 0;
    const k = createKnown({ store: fresh(), clock: () => now });
    await k.ready;
    k.add('E:1,0:3', 'visited');
    now = KNOWN.touch - 1;
    expect(k.add('E:1,0:3', 'visited')).toBe(false);
    now = KNOWN.touch + 1;
    expect(k.add('E:1,0:3', 'visited')).toBe(true);
  });
  it('lets go of a broken row, and works with no store at all', async () => {
    const store = fresh();
    await store.set(KNOWN.table, 'junk', { how: 'visited', t: 1 });
    await store.set(KNOWN.table, 'E:1,0:2', 'x');
    await store.set(KNOWN.table, 'e:1,0:7', { how: 'named', t: 2 });
    await store.set(KNOWN.table, 'E:1,0:4', { how: 'named', t: 3 });
    const k = createKnown({ store });
    await k.ready;
    await k.flush();
    expect(k.list().map((r) => r.id)).toEqual(['E:1,0:4']);
    expect(await keys(store)).toEqual(['E:1,0:4']);
    const bare = createKnown();
    await bare.ready;
    expect(bare.add('E:1,0:3', 'named')).toBe(true);
  });
  it('lets a place go, before the read too, and lists the same array until something changes', async () => {
    const store = fresh();
    await store.set(KNOWN.table, 'E:1,0:4', { how: 'named', t: 3 });
    await store.set(KNOWN.table, 'E:1,0:5', { how: 'visited', t: 4 });
    let n = 10;
    const k = createKnown({ store, clock: () => ++n });
    k.add('E:1,0:6', 'named');
    k.remove('e:1,0:4'); // (asked before the table is read: it goes when it is)
    await k.ready;
    const once = k.list();
    expect(once.map((r) => r.id)).toEqual(['E:1,0:6', 'E:1,0:5']);
    expect(k.list()).toBe(once);
    expect(k.add('E:1,0:5', 'named')).toBe(false);
    expect(k.list()).toBe(once);
    expect(k.remove('E:1,0:5')).toBe(true);
    expect(k.remove('E:1,0:5')).toBe(false);
    expect(k.list()).not.toBe(once);
    expect([k.has('E:1,0:5'), k.how('E:1,0:5'), k.how('marvel'), k.size]).toEqual([false, null, null, 1]);
    await k.flush();
    expect(await keys(store)).toEqual(['E:1,0:6']);
  });
  // (before the read, an answer is about what this visit has asked: a caller
  // that counts on it waits for ready)
  it('answers an add or a remove asked before the read by this visit alone, and the table wins once it is in', async () => {
    const store = fresh();
    await store.set(KNOWN.table, 'E:1,0:4', { how: 'visited', t: 3 });
    await store.set(KNOWN.table, 'E:1,0:5', { how: 'named', t: 4 });
    let n = 10;
    const k = createKnown({ store, clock: () => ++n });
    expect(k.add('E:1,0:4', 'named')).toBe(true); // (the table holds it visited: nothing will be written)
    expect(k.remove('E:1,0:5')).toBe(false); // (the table holds it: it goes)
    await k.ready;
    expect([k.how('E:1,0:4'), k.has('E:1,0:5')]).toEqual(['visited', false]);
    await k.flush();
    expect(await store.list(KNOWN.table)).toEqual([['E:1,0:4', { how: 'visited', t: 3 }]]);
    expect([k.add('E:1,0:4', 'named'), k.remove('E:1,0:4')]).toEqual([false, true]);
  });
  it('knows the system of a planet, a moon or a station, and what is worth knowing by name alone', () => {
    expect(['E:1,0:3:2:1', 'e:1,0:3:2', 'E:1,0:3', 'E:1,0:w10003', 'E:1,0:w64', 'E:1,0:w20000', 'marvel'].map(systemIdOf)).toEqual(['E:1,0:3', 'E:1,0:3', 'E:1,0:3', 'E:1,0:3', null, null, null]);
    expect(s.stations.length).toBeGreaterThan(0);
    for (const st of s.stations) expect(systemIdOf(st.id), st.id).toBe(st.system); // (lane 3's numbers, read from a real sector)
    expect(knowable({ place: 'system' })).toBe(true);
    expect(knowable({ place: 'thing' })).toBe(false);
    expect(knowable({ place: 'thing' }, { shape: 'dot', priority: 20 })).toBe(true);
    expect(knowable({ place: 'extra' }, { shape: 'dot', priority: 15 })).toBe(false);
    expect(knowable(null)).toBe(false);
  });
});

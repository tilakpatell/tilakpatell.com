import { describe, expect, it } from 'vitest';
import { createSaves } from '../../../runtime/saves';
import { EMPTY_FOR, KNOWN_KEEP, MARKET_KEY, SHIPS_KEY, SHOCKS_KEEP, createMarket } from './store';

const memory = (init = {}) => {
  const m = new Map(Object.entries(init).map(([k, v]) => [k, JSON.stringify(v)]));
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const open = (local, t = 1000) => createMarket({ saves: createSaves({ local, session: memory() }), now: () => t, later: (fn) => (fn(), 1), cancel: () => {} });
const here = { sector: [3, 0, 1], pocket: null };

describe('the market’s saves', () => {
  it('keeps a crew’s hold, a field emptied and a wreck salvaged across a reload', () => {
    const local = memory();
    const a = open(local);
    a.hold('rv', 16).add('iron', 5, here);
    a.empty('E:3,1:f2', 1000);
    a.salvage('E:3,1:d7');
    const b = open(local);
    expect(b.hold('rv', 16).count('iron')).toBe(5);
    expect(b.hold('xwing', 6).used).toBe(0);
    expect(b.isEmpty('E:3,1:f2', 1000 + EMPTY_FOR - 1)).toBe(true);
    expect(b.isEmpty('E:3,1:f2', 1000 + EMPTY_FOR)).toBe(false);
    expect(b.salvaged('E:3,1:d7')).toBe(true);
    expect(b.salvaged('E:3,1:d8')).toBe(false);
  });

  it('remembers what you sold at a station, fading', () => {
    const m = open(memory());
    m.note('s1', 'food', 10, 0);
    expect(m.yours('s1', 'food', 0)).toBe(10);
    expect(m.yours('s1', 'food', 15 * 60 * 1000)).toBeCloseTo(5, 6);
    m.note('s1', 'food', -5, 15 * 60 * 1000);
    expect(m.yours('s1', 'food', 15 * 60 * 1000)).toBeCloseTo(0, 6);
  });

  it('gives the wallet the crew’s hold as its cargo', () => {
    const m = open(memory());
    m.hold('cruiser', 10).add('exotic', 2, here);
    const cargo = m.cargo('cruiser', 10);
    expect(cargo.has({ exotic: 2 })).toBe(true);
    expect(cargo.take({ exotic: 2 })).toBe(true);
    expect(m.hold('cruiser', 10).count('exotic')).toBe(0);
  });

  it('shocks a price for a while, and not for keeps', () => {
    const m = open(memory());
    m.shock('s1', 'medicine', 2, 5000);
    expect(m.shockOf('s1', 'medicine', 4999)).toBe(2);
    expect(m.shockOf('s1', 'medicine', 5000)).toBe(1);
  });

  it('keeps a shock across a reload till it ends, and lets go of it once it has', () => {
    const local = memory();
    const a = open(local, 1000);
    a.shock('s1', 'cells', 1.4, 61000);
    a.shock('s2', 'iron', 1.3, 1500);
    const b = open(local, 2000);
    expect(b.shockOf('s1', 'cells', 2000)).toBe(1.4);
    expect(b.shockOf('s2', 'iron', 2000)).toBe(1);
    expect(JSON.parse(local.m.get(MARKET_KEY)).data.shocks).toEqual([['s1|cells', 1.4, 61000], ['s2|iron', 1.3, 1500]]);
    b.changed();
    expect(JSON.parse(local.m.get(MARKET_KEY)).data.shocks).toEqual([['s1|cells', 1.4, 61000]]);
    const c = open(local, 70000);
    expect(c.shockOf('s1', 'cells', 70000)).toBe(1);
    c.changed();
    expect(JSON.parse(local.m.get(MARKET_KEY)).data.shocks).toBeUndefined();
  });

  it('loads a save from before shocks were kept, and one with a broken shock', () => {
    const old = memory({ [MARKET_KEY]: { yours: {}, emptied: {}, salvaged: [], pod: null, known: {}, jobs: [] } });
    expect(open(old).shockOf('s1', 'cells', 1000)).toBe(1);
    const odd = memory({ [MARKET_KEY]: { shocks: [['s1|cells', 'x', 5000], 'junk', ['s2|iron', 1.2, 9000], ['s3|ice', -1, 9000]] } });
    const m = open(odd);
    expect(m.shockOf('s1', 'cells', 1000)).toBe(1);
    expect(m.shockOf('s2', 'iron', 1000)).toBe(1.2);
    expect(m.shockOf('s3', 'ice', 1000)).toBe(1);
  });

  it('extends a shock still on with a fresh one, the larger and the later, never stacking', () => {
    const m = open(memory(), 1000);
    m.shock('s1', 'cells', 1.4, 5000);
    m.shock('s1', 'cells', 1.3, 9000);
    expect(m.shockOf('s1', 'cells', 4000)).toBe(1.4);
    expect(m.shockOf('s1', 'cells', 8000)).toBe(1.4);
    expect(m.shockOf('s1', 'cells', 9000)).toBe(1);
  });

  it('keeps no more than SHOCKS_KEEP shocks, the soonest to end let go first', () => {
    const local = memory();
    const m = open(local, 1000);
    for (let i = 0; i < SHOCKS_KEEP + 8; i++) m.shock(`s${i}`, 'cells', 1.3, 10000 + i);
    m.changed();
    const kept = JSON.parse(local.m.get(MARKET_KEY)).data.shocks;
    expect(kept.length).toBe(SHOCKS_KEEP);
    expect(m.shockOf('s0', 'cells', 2000)).toBe(1);
    expect(m.shockOf(`s${SHOCKS_KEEP + 7}`, 'cells', 2000)).toBe(1.3);
  });

  it('keeps the stations docked at, newest first, the oldest dropped past the most', () => {
    const local = memory();
    const a = open(local);
    const station = (id, t) => a.know({ stationId: id, label: `Port ${id}`, sector: [1, 0, 2], pocket: null, type: 'mining', area: { id: 'ice', kind: 'region', danger: 0.2, richness: 0.1, d: 2 } }, t);
    station('s1', 10);
    station('s2', 20);
    station('s1', 30); // (docked at again: newest now)
    a.know({ stationId: 'junk' }, 40);
    a.know(null, 40);
    const b = open(local);
    expect(b.known().map((s) => [s.stationId, s.t, s.label])).toEqual([
      ['s1', 30, 'Port s1'],
      ['s2', 20, 'Port s2'],
    ]);
    expect(b.known()[0]).toMatchObject({ sector: [1, 0, 2], type: 'mining', area: { id: 'ice', danger: 0.2 } });
    for (let i = 0; i < KNOWN_KEEP + 5; i++) station(`x${i}`, 100 + i);
    expect(a.known()).toHaveLength(KNOWN_KEEP);
    expect(a.known().some((s) => s.stationId === 's2')).toBe(false);
  });

  it('keeps the deliveries taken on across a reload, and drops one done', () => {
    const local = memory();
    const a = open(local);
    expect(a.addJob({ id: 'home:1:0', from: 'home', to: 'citadel', toLabel: 'The Citadel’s market', good: 'alloys', n: 5, deposit: 200, pay: 90, until: 9000 })).toBe(true);
    expect(a.addJob({ id: 'home:1:0', to: 'x', good: 'alloys', n: 1, deposit: 1, pay: 1, until: 1 })).toBe(false); // (the same job twice)
    expect(a.addJob({ id: 'bad' })).toBe(false);
    const b = open(local);
    expect(b.jobs()).toEqual([{ id: 'home:1:0', from: 'home', to: 'citadel', toLabel: 'The Citadel’s market', good: 'alloys', n: 5, deposit: 200, pay: 90, until: 9000 }]);
    b.dropJob('home:1:0');
    expect(open(local).jobs()).toEqual([]);
  });

  it('keeps each crew’s hull wear beside its hold, and a quiet change isn’t told', () => {
    const local = memory();
    const a = open(local);
    const told = [];
    a.on(() => told.push(1));
    a.setWear('falcon', 0.3, { quiet: true });
    expect(told).toEqual([]);
    a.setWear('rv', 2);
    expect(told).toEqual([1]);
    a.hold('falcon', 12).add('iron', 2, here);
    const b = open(local);
    expect(b.wearOf('falcon')).toBe(0.3);
    expect(b.wearOf('rv')).toBe(1);
    expect(b.wearOf('xwing')).toBe(0);
    expect(b.hold('falcon', 12).count('iron')).toBe(2);
    b.setWear('falcon', 0);
    expect(open(local).wearOf('falcon')).toBe(0);
  });

  it('keeps a crew’s hold insured across a reload, and a claim clears it', () => {
    const local = memory();
    const a = open(local);
    a.insure('rv', 420.7);
    a.insure('xwing', -3);
    expect(open(local).insuredOf('rv')).toBe(420);
    expect(open(local).insuredOf('xwing')).toBe(0);
    const b = open(local);
    expect(b.claim('rv')).toBe(420);
    expect(b.claim('rv')).toBe(0);
    expect(open(local).insuredOf('rv')).toBe(0);
  });

  it('reads junk saves as nothing', () => {
    const local = memory({ [SHIPS_KEY]: { v: 1, data: 'x' }, [MARKET_KEY]: { v: 1, data: { yours: 3, emptied: [1], salvaged: 'no', known: { s1: { t: 'x' }, s2: 7 } } } });
    const m = open(local);
    expect(m.hold('rv', 16).used).toBe(0);
    expect(m.salvaged('no')).toBe(false);
    expect(m.known()).toEqual([]);
  });
});

describe('the cargo pod', () => {
  it('keeps one pod across a reload, and forgets an empty one', () => {
    const local = memory();
    const a = open(local);
    a.setPod({ crew: 'rv', at: [1, 2, 3], sector: [0, 0, 0], t: 5, lots: [{ good: 'iron', n: 4, from: here }] });
    expect(open(local).pod()).toMatchObject({ crew: 'rv', at: [1, 2, 3], lots: [{ good: 'iron', n: 4 }] });
    open(local).setPod({ crew: 'rv', at: [1, 2, 3], lots: [] });
    expect(open(local).pod()).toBe(null);
  });

  it('says the shock on now and its end, or none', () => {
    const m = createMarket({ now: () => 1000 });
    m.shock('s1', 'cells', 1.3, 61000);
    expect(m.shockAt('s1', 'cells', 1000)).toEqual({ mul: 1.3, until: 61000 });
    expect(m.shockAt('s1', 'cells', 61000)).toBeNull();
    expect(m.shockAt('s1', 'iron', 1000)).toBeNull();
  });

  it('keeps an event’s dearer shock apart from a hail’s, saved and read back with it', () => {
    const local = memory();
    const m = open(local, 1000);
    m.shock('s1', 'iron', 1.4, 61000);
    m.shock('s1', 'iron', 1.3, 31000, { dear: true });
    expect(m.shockOf('s1', 'iron', 1000)).toBe(1.4);
    expect(m.dearOf('s1', 'iron', 1000)).toBe(1.3);
    expect(m.dearAt('s1', 'iron', 31000)).toBeNull();
    m.changed();
    const back = open(local, 2000);
    expect(back.dearAt('s1', 'iron', 2000)).toEqual({ mul: 1.3, until: 31000 });
    expect(back.shockOf('s1', 'iron', 2000)).toBe(1.4);
  });
});

import { describe, expect, it } from 'vitest';
import { createSaves } from '../../../runtime/saves';
import { EXPLORE_KEY, createRecord } from './record';

const memory = (init = {}) => {
  const m = new Map(Object.entries(init).map(([k, v]) => [k, JSON.stringify(v)]));
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const open = (local) => createRecord({ saves: createSaves({ local, session: memory() }), now: () => 1000, later: (fn) => (fn(), 1), cancel: () => {} });

describe('the explorer’s record', () => {
  it('charts a sector once, paying once, and counts how far out', () => {
    const r = open(memory());
    expect(r.chart([3, -1, 7], 40)).toBe(40);
    expect(r.chart([3, -1, 7], 40)).toBe(0);
    expect(r.isCharted([3, -1, 7])).toBe(true);
    expect(r.record()).toEqual({ sectors: 1, systems: 0, surveyed: 0, furthest: 7, data: 40 });
  });

  it('scans each system and thing once', () => {
    const r = open(memory());
    expect(r.scanSystem([1, 0, 1], 3, 25)).toBe(25);
    expect(r.scanSystem([1, 0, 1], 3, 25)).toBe(0);
    expect(r.scanThing([1, 0, 1], 'E:1,1:t9', 30)).toBe(30);
    expect(r.scanThing([1, 0, 1], 'E:1,1:t9', 30)).toBe(0);
    expect(r.isScanned([1, 0, 1], 3)).toBe(true);
    expect(r.scannedIn([1, 0, 1])).toBe(1);
    expect(r.data).toBe(55);
  });

  it('says whether a thing was scanned, without scanning it', () => {
    const r = open(memory());
    expect(r.isThingScanned([1, 0, 1], 'E:1,1:w20075')).toBe(false);
    expect(r.isThingScanned([1, 0, 1], 'E:1,1:w20075')).toBe(false);
    expect(r.data).toBe(0);
    r.scanThing([1, 0, 1], 'E:1,1:w20075', 30);
    r.scanThing([1, 0, 1], 'E:1,1:t9', 5);
    expect(r.isThingScanned([1, 0, 1], 'E:1,1:w20075')).toBe(true);
    expect(r.isThingScanned([1, 0, 1], 'E:1,1:t9')).toBe(true);
    expect(r.isThingScanned([1, 0, 1], 'E:1,1:w20076')).toBe(false);
    expect(r.isThingScanned([9, 0, 9], 'E:9,9:w20075')).toBe(false);
  });

  it('pays a survey once, when every system is scanned', () => {
    const r = open(memory());
    r.chart([2, 0, 2]);
    r.scanSystem([2, 0, 2], 0);
    expect(r.survey([2, 0, 2], 2, 250)).toBe(0);
    r.scanSystem([2, 0, 2], 1);
    expect(r.survey([2, 0, 2], 2, 250)).toBe(250);
    expect(r.survey([2, 0, 2], 2, 250)).toBe(0);
    expect(r.record().surveyed).toBe(1);
  });

  it('pays the bank out once, and keeps it all across a reload', () => {
    const local = memory();
    const a = open(local);
    a.chart([5, 0, 0], 40);
    a.scanSystem([5, 0, 0], 2, 25);
    const b = open(local);
    expect(b.data).toBe(65);
    expect(b.isScanned([5, 0, 0], 2)).toBe(true);
    expect(b.payOut()).toBe(65);
    expect(b.payOut()).toBe(0);
    expect(open(local).data).toBe(0);
  });

  it('keeps old scans, the bank and new systems beyond the first 32 across a reload', () => {
    const local = memory({ [EXPLORE_KEY]: { v: 1, data: {
      charted: { '1,0,0': { s: 0x80000001, ids: ['E:1,0:w81'] } },
      counts: { sectors: 1, systems: 2 }, data: 23,
    } } });
    const sector = [1, 0, 0];
    const record = open(local);
    expect(record.isScanned(sector, 31)).toBe(true);
    expect(record.isScanned(sector, 32)).toBe(false);
    for (let i = 1; i < 210; i++) record.scanSystem(sector, i, 1);
    expect(record.survey(sector, 210, 50)).toBe(50);
    expect(record.scanThing(sector, 'E:1,0:w81', 5)).toBe(0);
    const restored = open(local);
    expect(restored.record()).toMatchObject({ systems: 210, surveyed: 1, data: 281 });
    expect(restored.isScanned(sector, 209)).toBe(true);
    expect(restored.isScanned(sector, -1)).toBe(false);
    expect(restored.survey(sector, 210, 50)).toBe(0);
  });

  it('keeps every scanned contact in a large sector after reloading', () => {
    const local = memory();
    const record = open(local);
    const sector = [2, 0, 1];
    for (let n = 30000; n < 30158; n++) record.scanThing(sector, `E:2,1:w${n}`, 2);
    expect(open(local).scanThing(sector, 'E:2,1:w30000', 2)).toBe(0);
  });

  it('reads junk as an empty record', () => {
    const r = open(memory({ [EXPLORE_KEY]: { v: 1, data: { charted: { nope: 1, '1,2,3': 'x' }, data: -4, counts: 'z' } } }));
    expect(r.record()).toEqual({ sectors: 0, systems: 0, surveyed: 0, furthest: 0, data: 0 });
    expect(r.charted()).toEqual([]);
  });
});

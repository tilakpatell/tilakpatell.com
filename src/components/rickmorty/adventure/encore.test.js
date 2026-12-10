import { beforeEach, describe, expect, it } from 'vitest';
import { createSaves } from '../../../runtime/saves';
import { CONTRACT, ENCORE_KEY, POOLS, areaOf, contractsFor, createEncore, dayOf } from './encore';

const memoryStore = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
let saves;
beforeEach(() => {
  saves = createSaves({ local: memoryStore(), session: memoryStore() });
});

describe('dayOf', () => {
  it('names a day by its local date', () => {
    expect(dayOf(new Date(2026, 11, 9, 23, 59))).toBe('2026-12-09');
    expect(dayOf(new Date(2027, 0, 1, 0, 0))).toBe('2027-01-01');
  });
});

describe('the pools', () => {
  it('hold C-137’s places, the Citadel’s shifts and the dialled planets', () => {
    expect(POOLS.c137.length).toBeGreaterThan(10);
    expect(POOLS.c137.some((p) => p.id === 'vat')).toBe(true);
    expect(POOLS.c137.some((p) => ['pluto', 'birdworld'].includes(p.id))).toBe(false);
    expect(POOLS.citadel.map((p) => p.id)).toEqual(['daycare', 'wafers', 'locos']);
    expect(POOLS.planet.map((p) => p.id).sort()).toEqual(['birdworld', 'gearworld', 'pluto', 'squanch']);
    for (const pool of Object.values(POOLS)) for (const p of pool) expect(p.name.length).toBeGreaterThan(2);
  });
});

describe('contractsFor', () => {
  it('gives three a day, one in each area, the same all day', () => {
    const a = contractsFor('2026-12-09');
    expect(a.map((c) => c.area)).toEqual(['c137', 'citadel', 'planet']);
    expect(contractsFor('2026-12-09')).toEqual(a);
    for (const c of a) {
      expect(c.id).toBe(`2026-12-09:${c.area}:${c.place}`);
      expect(c.says).toContain(POOLS[c.area].find((p) => p.id === c.place).name);
      expect(c.says).not.toMatch(/[{}']/);
      expect(c.pay).toBe(CONTRACT.pay);
    }
  });
  it('changes from day to day', () => {
    const days = Array.from({ length: 30 }, (_, i) => contractsFor(`2026-12-${String(i + 1).padStart(2, '0')}`)[0].place);
    expect(new Set(days).size).toBeGreaterThan(8);
  });
  it('is nothing for a day that is not one', () => {
    expect(contractsFor('soon')).toEqual([]);
    expect(contractsFor(null)).toEqual([]);
  });
});

describe('createEncore', () => {
  const day = '2026-12-09';
  it('pays a contract once, and the full day once all three are done', () => {
    const e = createEncore({ saves, day });
    const [a, b, c] = e.contracts;
    expect(e.win(a.area, a.place)).toBe(CONTRACT.pay);
    expect(e.win(a.area, a.place)).toBe(0);
    expect(e.win(b.area, b.place)).toBe(CONTRACT.pay);
    expect(e.win(c.area, c.place)).toBe(CONTRACT.pay + CONTRACT.full);
    expect(e.isDone(a.id) && e.isDone(c.id)).toBe(true);
    expect(e.left).toBe(0);
  });
  it('pays nothing for a win that is no contract today', () => {
    const e = createEncore({ saves, day });
    const other = POOLS.c137.find((p) => p.id !== e.contracts[0].place);
    expect(e.win('c137', other.id)).toBe(0);
    expect(e.left).toBe(3);
  });
  it('keeps what is done through a reload, and starts a new day afresh', () => {
    const one = createEncore({ saves, day });
    const [a] = one.contracts;
    one.win(a.area, a.place);
    expect(saves.get(ENCORE_KEY, null)).toEqual({ day, done: [a.id] });
    expect(createEncore({ saves, day }).isDone(a.id)).toBe(true);
    const next = createEncore({ saves, day: '2026-12-10' });
    expect(next.left).toBe(3);
  });
  it('takes a win by its place alone, working out its area', () => {
    const e = createEncore({ saves, day });
    const [a, b] = e.contracts;
    expect(e.won(a.place)).toBe(CONTRACT.pay);
    expect(e.won(b.place)).toBe(CONTRACT.pay);
    expect(e.won('nowhere')).toBe(0);
  });
  it('tells its listeners when a contract is done', () => {
    const e = createEncore({ saves, day });
    let n = 0;
    const off = e.on(() => (n += 1));
    e.won(e.contracts[0].place);
    e.won(e.contracts[0].place);
    off();
    e.won(e.contracts[1].place);
    expect(n).toBe(1);
  });
});

describe('areaOf', () => {
  it('names a place’s area', () => {
    expect(areaOf('vat')).toBe('c137');
    expect(areaOf('daycare')).toBe('citadel');
    expect(areaOf('pluto')).toBe('planet');
    expect(areaOf('nowhere')).toBe(null);
  });
});

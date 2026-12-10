import { describe, expect, it } from 'vitest';
import { GOODS, RESTOCK, newRestock, shelve, stepRestock } from './restock';

// shelve each crate where it goes
const shelveAll = (r, t = 0.5) => {
  const ev = [];
  while (r.state === 'on') {
    stepRestock(r, t);
    ev.push(...shelve(r, r.queue[0]));
  }
  return ev;
};

describe('Morty Mart’s restock', () => {
  it('stocks four goods of our own, each with its own shelf', () => {
    expect(GOODS).toHaveLength(4);
    expect(new Set(GOODS.map((g) => g.id)).size).toBe(4);
    for (const g of GOODS) expect(g.name).toMatch(/^[A-Z]/);
  });

  it('brings the same crates for the same seed, and others for another', () => {
    expect(newRestock(5)).toEqual(newRestock(5));
    expect(newRestock(5).queue).toHaveLength(RESTOCK.crates);
    const runs = new Set([1, 2, 3, 4].map((s) => newRestock(s).queue.join()));
    expect(runs.size).toBe(4);
  });

  it('brings every good, and no more of one than its shelf has room for', () => {
    for (const seed of [1, 7, 99]) {
      const r = newRestock(seed);
      for (const g of GOODS) {
        const n = r.queue.filter((q) => q === g.id).length;
        expect(n).toBeGreaterThan(0);
        expect(n).toBeLessThanOrEqual(RESTOCK.room);
      }
    }
  });

  it('shelves a crate on its own shelf, and is won when the last is shelved in time', () => {
    const r = newRestock(3);
    const ev = shelveAll(r);
    expect(ev.filter((e) => e.type === 'shelved')).toHaveLength(RESTOCK.crates);
    expect(ev.at(-1)).toEqual({ type: 'won', t: r.t });
    expect(r.state).toBe('won');
    expect(r.shelves[GOODS[0].id]).toBeGreaterThan(0);
  });

  it('costs time for a crate put on the wrong shelf, and keeps the crate', () => {
    const r = newRestock(3);
    const first = r.queue[0];
    const wrong = GOODS.find((g) => g.id !== first).id;
    const left = r.left;
    expect(shelve(r, wrong)).toEqual([{ type: 'wrong', good: first, shelf: wrong }]);
    expect(r.left).toBeCloseTo(left - RESTOCK.wrong);
    expect(r.queue[0]).toBe(first);
    expect(r.streak).toBe(0);
  });

  it('gives a little time back for a run of right shelves', () => {
    const r = newRestock(8);
    const ev = [];
    for (let i = 0; i < RESTOCK.run; i++) ev.push(...shelve(r, r.queue[0]));
    expect(ev.filter((e) => e.type === 'run')).toEqual([{ type: 'run', gain: RESTOCK.gain }]);
    expect(r.left).toBeCloseTo(RESTOCK.time + RESTOCK.gain);
  });

  it('runs out of time, and then shelves nothing more', () => {
    const r = newRestock(2);
    const ev = stepRestock(r, RESTOCK.time + 1);
    expect(ev).toEqual([{ type: 'out' }]);
    expect(r.state).toBe('out');
    expect(shelve(r, r.queue[0])).toEqual([]);
    expect(stepRestock(r, 1)).toEqual([]);
  });

  it('can be won by a careful hand and not by guessing', () => {
    // careful: a second a crate, and right; guessing: a shelf at random every half second
    let won = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const r = newRestock(seed);
      shelveAll(r, 1.2);
      if (r.state === 'won') won++;
    }
    expect(won).toBe(40);
    let luck = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const r = newRestock(seed);
      let k = seed;
      while (r.state === 'on') {
        stepRestock(r, 0.5);
        k = (k * 16807) % 2147483647;
        shelve(r, GOODS[k % GOODS.length].id);
      }
      if (r.state === 'won') luck++;
    }
    expect(luck).toBeLessThan(4);
  });
});

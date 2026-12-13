import { describe, expect, it } from 'vitest';
import { REGULARS_FROM, SPECIAL_ODDS, bookAfter, dressDay, freshBook, readBook, specialOf, usualOf } from './regulars';
import { planDay, REGULARS } from './day';
import { DISHES, dishesFor, rankOf } from './menu';

const SEEDS = Array.from({ length: 30 }, (_, i) => i * 7919 + 11);
const saveAt = (day, points = 0) => ({ v: 1, day, points, tips: 0, best: 0, served: 0 });
const dressed = (day, points, seed, book = freshBook()) => dressDay(planDay(saveAt(day, points), seed), book, seed);

describe('the house’s book', () => {
  it('reads nothing, rubbish or an old save as a fresh book', () => {
    for (const raw of [null, undefined, '', 'x', 42, [], { v: 1, day: 3, points: 9 }, { book: 'no' }, { book: [] }]) expect(readBook(raw)).toEqual(freshBook());
  });

  it('keeps what it knows, clamped, and drops what it doesn’t', () => {
    const raw = { day: 4, book: { regulars: { ravi: { visits: 3, usual: 'idli', stars: 4.5 }, nobody: { visits: 2, usual: 'idli' }, lakshmi: { visits: -2, usual: 'not_a_dish' } }, streak: 7.6, specials: 'lots' } };
    expect(readBook(raw)).toEqual({ v: 1, regulars: { ravi: { visits: 3, usual: 'idli', stars: 4.5 } }, streak: 7, specials: 0 });
    expect(readBook(JSON.stringify(raw))).toEqual(readBook(raw));
  });
});

describe('the day’s special', () => {
  it('is one food open at the rank, the same all day, and varies from day to day', () => {
    for (const points of [0, 500, 4000]) {
      const open = dishesFor(rankOf(points));
      const seen = new Set();
      for (let day = 1; day < 30; day++) {
        const s = specialOf(day, open);
        expect(open).toContain(s);
        expect(DISHES[s].kind).not.toBe('drink');
        expect(specialOf(day, open)).toBe(s);
        seen.add(s);
      }
      expect(seen.size).toBeGreaterThan(Math.min(3, open.length - 2));
    }
    expect(specialOf(3, [])).toBe(null);
  });

  it('is asked for by more of the day’s guests', () => {
    let asked = 0;
    let all = 0;
    for (const seed of SEEDS) {
      const p = dressed(6, 900, seed);
      for (const g of p.guests) {
        all += 1;
        if (g.order.items.some((i) => i.dish === p.special)) asked += 1;
      }
      expect(p.guests.filter((g) => g.order.items.some((i) => i.dish === p.special)).every((g) => g.order.special)).toBe(true);
    }
    expect(asked / all).toBeGreaterThan(SPECIAL_ODDS * 0.8);
  });
});

describe('the regulars', () => {
  it('each has a usual open at every rank', () => {
    for (const reg of REGULARS) for (const points of [0, 200, 4000]) expect(dishesFor(rankOf(points))).toContain(usualOf(reg.id, dishesFor(rankOf(points)), freshBook()));
    // (the one they had last time, once they've a usual on the book)
    const book = { ...freshBook(), regulars: { ravi: { visits: 2, usual: 'medu_vada', stars: 5 } } };
    expect(usualOf('ravi', dishesFor(0), book)).toBe('medu_vada');
    expect(usualOf('ravi', ['idli'], book)).toBe('idli');
  });

  it('one comes in every day from the second on, never two of the same', () => {
    for (const seed of SEEDS)
      for (const day of [REGULARS_FROM, 4, 9]) {
        const p = dressed(day, 300, seed);
        const regs = p.guests.filter((g) => g.who && g.who !== 'king');
        expect(regs.length).toBeGreaterThanOrEqual(1);
        expect(new Set(regs.map((g) => g.who)).size).toBe(regs.length);
        expect(new Set(p.guests.map((g) => g.name)).size).toBe(p.guests.length);
      }
  });

  it('a regular who’s been before orders their usual first, marked', () => {
    const book = { ...freshBook(), regulars: Object.fromEntries(REGULARS.map((r) => [r.id, { visits: 2, usual: 'masala_dosa', stars: 4 }])) };
    for (const seed of SEEDS) {
      const p = dressed(5, 300, seed, book);
      for (const g of p.guests.filter((x) => x.who && x.who !== 'king')) {
        expect(g.order.items[0].dish).toBe('masala_dosa');
        expect(g.order.usual).toBe('masala_dosa');
        expect(g.order.items.filter((i) => i.dish === 'masala_dosa')).toHaveLength(1);
        expect(g.visits).toBe(2);
      }
    }
  });

  it('a first visit has no usual yet', () => {
    for (const seed of SEEDS) for (const g of dressed(3, 300, seed).guests) if (g.who) expect(g.order.usual ?? null).toBe(null);
  });

  it('leaves the first day as it was planned, but for the special', () => {
    for (const seed of SEEDS) {
      const plan = planDay(saveAt(1), seed);
      const p = dressDay(plan, freshBook(), seed);
      expect(p.guests.map((g) => g.name)).toEqual(plan.guests.map((g) => g.name));
      expect(p.guests.map((g) => g.arrive)).toEqual(plan.guests.map((g) => g.arrive));
    }
  });

  it('is the same for the same seed and book', () => {
    for (const seed of SEEDS) expect(dressed(4, 300, seed)).toEqual(dressed(4, 300, seed));
  });

  it('every order still asks only for what’s open, with the dish’s own sides', () => {
    for (const seed of SEEDS) {
      const p = dressed(7, 1500, seed);
      const open = dishesFor(p.rank);
      for (const g of p.guests) for (const i of g.order.items) expect(open).toContain(i.dish);
    }
  });
});

describe('the book after a day', () => {
  it('counts each regular served, remembers what they had and the best streak', () => {
    const seen = [
      { who: 'ravi', dish: 'idli', stars: 4.5, walked: false },
      { who: 'bunny', dish: 'medu_vada', stars: 2, walked: false },
      { who: 'chintu', dish: 'plain_dosa', stars: 0, walked: true },
      { who: null, dish: 'idli', stars: 5, walked: false },
    ];
    const b = bookAfter(freshBook(), { seen, streak: 4, specials: 2 });
    expect(b.regulars).toEqual({ ravi: { visits: 1, usual: 'idli', stars: 4.5 }, bunny: { visits: 1, usual: 'medu_vada', stars: 2 } });
    expect(b.streak).toBe(4);
    expect(b.specials).toBe(2);
    const b2 = bookAfter(b, { seen: [{ who: 'ravi', dish: 'pongal', stars: 5, walked: false }], streak: 2, specials: 1 });
    // (their usual stays what they first had; the best streak stays the best)
    expect(b2.regulars.ravi).toEqual({ visits: 2, usual: 'idli', stars: 5 });
    expect(b2.streak).toBe(4);
    expect(b2.specials).toBe(3);
    expect(readBook({ book: b2 })).toEqual(b2);
  });
});

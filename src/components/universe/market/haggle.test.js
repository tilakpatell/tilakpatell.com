import { describe, expect, it } from 'vitest';
import { MAX_COUNTERS, STEP, VENDORS, askOf, bidOf, counter, floorOf, levelOf, stallBuy, stallSell, takenOf, topOf, vendorAt, vendorOf, walksAway } from './haggle';

// (a board's bid and ask, as prices.js makes them, the ask over the bid by about the spread; every vendor,
// standing and counter: the Lean proof's statements, run)
const BOARDS = Array.from({ length: 40 }, (_, i) => {
  const s = 1 + i * 7;
  return { s, p: Math.max(s + 1, Math.ceil(s * 1.12)) };
});
const KINDS = Object.keys(VENDORS);
const deals = function* () {
  for (const kind of KINDS) for (let level = 0; level <= 9; level++) for (let k = 0; k <= MAX_COUNTERS; k++) yield { kind, level, k };
};

describe('haggling at a stall', () => {
  it('has the proof’s steps, three counters', () => {
    expect(STEP).toEqual([0, 5, 8, 10]);
    expect(MAX_COUNTERS).toBe(3);
  });

  it('buying: between the floor and the ask, never under base or the board’s price, a counter never dearer, standing never worse', () => {
    for (const { s, p } of BOARDS)
      for (const base of [0, 1, s, p, p + 9])
        for (const d of deals()) {
          const at = stallBuy({ buy: p, sell: s, base }, d);
          expect(Number.isInteger(at)).toBe(true);
          expect(at).toBeLessThanOrEqual(askOf(p, VENDORS[d.kind].mark));
          expect(at).toBeGreaterThanOrEqual(floorOf(s, p, base));
          expect(at).toBeGreaterThanOrEqual(Math.min(base, p));
          if (d.k > 0) expect(at).toBeLessThanOrEqual(stallBuy({ buy: p, sell: s, base }, { ...d, k: d.k - 1 }));
          if (d.level > 0) expect(at).toBeLessThanOrEqual(stallBuy({ buy: p, sell: s, base }, { ...d, level: d.level - 1 }));
        }
  });

  it('selling: between their bid and the top, never over the board’s ask, the same ways up', () => {
    for (const { s, p } of BOARDS)
      for (const d of deals()) {
        const at = stallSell({ sell: s, buy: p }, d);
        expect(at).toBeGreaterThanOrEqual(bidOf(s, VENDORS[d.kind].mark));
        expect(at).toBeLessThanOrEqual(topOf(s, p));
        expect(at).toBeLessThanOrEqual(p);
        if (d.k > 0) expect(at).toBeGreaterThanOrEqual(stallSell({ sell: s, buy: p }, { ...d, k: d.k - 1 }));
        if (d.level > 0) expect(at).toBeGreaterThanOrEqual(stallSell({ sell: s, buy: p }, { ...d, level: d.level - 1 }));
      }
  });

  it('never pays a round trip: what any stall pays is no more than what any stall, or the board, sells it for', () => {
    for (const { s, p } of BOARDS) {
      const most = Math.max(...[...deals()].map((d) => stallSell({ sell: s, buy: p }, d)));
      const least = Math.min(p, ...[...deals()].map((d) => stallBuy({ buy: p, sell: s, base: 0 }, d)));
      expect(most).toBeLessThanOrEqual(least);
    }
  });

  it('a stall-keeper asks over the board and a hero haggles under it; the feared pay the ask', () => {
    const board = { buy: 1120, sell: 1000, base: 900 };
    const ask = askOf(1120, VENDORS.stall.mark);
    expect(ask).toBe(1176);
    // (the floor: two thirds across the spread from 1000 to 1120)
    expect(floorOf(1000, 1120, 900)).toBe(1080);
    expect([0, 1, 2, 3].map((k) => stallBuy(board, { kind: 'stall', level: levelOf(3), k }))).toEqual([1176, 1128, 1100, 1080]);
    expect(stallBuy(board, { kind: 'stall', level: levelOf(0), k: 3 })).toBe(1118);
    expect(stallBuy(board, { kind: 'stall', level: levelOf(-3), k: 3 })).toBe(ask);
    // (a clerk: the board's price, whoever asks)
    expect(stallBuy(board, { kind: 'clerk', level: 9, k: 3 })).toBe(1120);
    expect(stallSell(board, { kind: 'clerk', level: 9, k: 3 })).toBe(1000);
  });

  it('moves a credit a counter at least while there’s room: a cheap good’s few credits come off one by one', () => {
    expect([0, 1, 2, 3].map((k) => takenOf(1, k))).toEqual([0, 1, 1, 1]);
    expect([0, 1, 2, 3].map((k) => takenOf(2, k))).toEqual([0, 1, 2, 2]);
    expect([0, 1, 2, 3].map((k) => takenOf(96, k))).toEqual([0, 48, 76, 96]);
    expect(takenOf(5, 9)).toBe(5);
    // (a 38-credit good to a neutral pilot: 38, then a credit off, and that's all there is)
    const board = { buy: 36, sell: 32, base: 30 };
    expect([0, 1, 2, 3].map((k) => stallBuy(board, { kind: 'stall', level: 3, k }))).toEqual([37, 36, 36, 36]);
  });

  it('reads your standing with the ordinary ships: the feared 0, the neutral 3, a hero 6', () => {
    expect([-6, -3, -2.5, 0, 2.9, 3, 6, 99, NaN].map(levelOf)).toEqual([0, 0, 1, 3, 5, 6, 9, 9, 3]);
    expect(vendorAt({ family: 'sw', type: 'frontier' }, -3)).toEqual({ kind: 'junk', family: 'sw', level: 0, feared: true });
    expect(vendorAt({ family: 'rm', type: 'industry' }, 3)).toEqual({ kind: 'stall', family: 'rm', level: 6, feared: false });
  });

  it('keeps clerks at the law’s posts, the edge’s dealers by family, a stall-keeper elsewhere', () => {
    expect(vendorOf({ family: 'sw', type: 'military' })).toBe('clerk');
    expect(vendorOf({ family: 'sw', type: 'frontier' })).toBe('junk');
    expect(vendorOf({ family: 'rm', type: 'haven' })).toBe('pawn');
    expect(vendorOf({ family: 'own', type: 'grave' })).toBe('stall');
    expect(vendorOf({ family: 'rm', type: 'industry' })).toBe('stall');
    expect(vendorOf()).toBe('stall');
  });

  it('counters a step at a time, both prices your way, to the last', () => {
    const quote = { buy: { buy: 1120, sell: 1000, base: 900 }, sell: { sell: 1000, buy: 1120 } };
    // (a station and good whose third counter the stall-keeper takes)
    const where = Array.from({ length: 200 }, (_, i) => ({ station: `st${i}`, good: 'ore', hour: 7 })).find((w) => !walksAway({ ...w, kind: 'stall' }));
    let deal = { kind: 'stall', level: 6, k: 0 };
    const seen = [];
    for (let i = 0; i < 4; i++) {
      deal = counter({ quote, deal, ...where });
      seen.push([deal.k, deal.moved, deal.last, stallBuy(quote.buy, deal), stallSell(quote.sell, deal)]);
    }
    expect(seen.map(([k]) => k)).toEqual([1, 2, 3, 3]);
    expect(seen.map(([, moved]) => moved)).toEqual([true, true, true, false]);
    expect(seen.map(([, , last]) => last)).toEqual([false, false, true, true]);
    for (let i = 1; i < 3; i++) {
      expect(seen[i][3]).toBeLessThan(seen[i - 1][3]);
      expect(seen[i][4]).toBeGreaterThan(seen[i - 1][4]);
    }
    // (a row the station doesn't sell: only the bid moves)
    expect(counter({ quote: { buy: null, sell: quote.sell }, deal: { kind: 'stall', level: 6, k: 0 }, ...where })).toMatchObject({ k: 1, moved: true });
  });

  it('gets nothing out of a clerk or for the feared, and says so', () => {
    const quote = { buy: { buy: 1120, sell: 1000, base: 900 }, sell: { sell: 1000, buy: 1120 } };
    expect(counter({ quote, deal: { kind: 'clerk', level: 9, k: 0 }, station: 'a', good: 'ore' })).toMatchObject({ k: 1, moved: false, last: true });
    expect(counter({ quote, deal: { kind: 'stall', level: 0, k: 0 }, station: 'a', good: 'ore' })).toMatchObject({ k: 1, moved: false, last: true });
  });

  it('walks away at the third counter as often as their temper, the same within the hour, back to the ask', () => {
    for (const kind of ['stall', 'junk', 'pawn']) {
      const n = 4000;
      let gone = 0;
      for (let i = 0; i < n; i++) if (walksAway({ station: `st${i % 97}`, good: `g${i % 13}`, hour: i, kind })) gone++;
      expect(Math.abs(gone / n - VENDORS[kind].temper / 100)).toBeLessThan(0.03);
    }
    expect(walksAway({ station: 'x', good: 'ore', hour: 5, kind: 'clerk' })).toBe(false);
    const quote = { buy: { buy: 1120, sell: 1000, base: 900 }, sell: { sell: 1000, buy: 1120 } };
    const where = Array.from({ length: 200 }, (_, i) => ({ station: `st${i}`, good: 'ore', hour: 7 })).find((w) => walksAway({ ...w, kind: 'junk' }));
    expect(walksAway({ ...where, kind: 'junk' })).toBe(true);
    const third = counter({ quote, deal: { kind: 'junk', level: 6, k: 2 }, ...where });
    expect(third).toMatchObject({ k: 0, gone: true, last: true });
    expect(counter({ quote, deal: third, ...where })).toMatchObject({ k: 0, gone: true, moved: false });
    expect(stallBuy(quote.buy, third)).toBe(askOf(1120, VENDORS.junk.mark));
  });
});

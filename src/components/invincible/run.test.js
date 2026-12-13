import { describe, expect, it } from 'vitest';
import { FIRST, LAST, MOMENTS, TRADES, momentsIn, tradeOf } from './run';

describe('the run', () => {
  it('is 144 issues in 25 trades, end to end with no gaps', () => {
    expect(FIRST).toBe(1);
    expect(LAST).toBe(144);
    expect(TRADES).toHaveLength(25);
    TRADES.forEach((t, i) => {
      expect(t.vol, t.title).toBe(i + 1);
      expect(t.to, t.title).toBeGreaterThanOrEqual(t.from);
      expect(t.from, t.title).toBe(i ? TRADES[i - 1].to + 1 : FIRST);
    });
    expect(TRADES.at(-1).to).toBe(LAST);
  });

  it('names most of them after sitcoms, all but volumes 14, 18, 22, 24 and 25', () => {
    expect(TRADES.filter((t) => !t.sitcom).map((t) => t.vol)).toEqual([14, 18, 22, 24, 25]);
  });

  it('finds the trade an issue is in, and nothing outside the run', () => {
    expect(tradeOf(1).title).toBe('Family Matters');
    expect(tradeOf(7).vol).toBe(2);
    expect(tradeOf(60).title).toBe('Still Standing');
    expect(tradeOf(78).title).toBe('The Viltrumite War');
    expect(tradeOf(144).vol).toBe(25);
    expect(tradeOf(0)).toBeNull();
    expect(tradeOf(145)).toBeNull();
  });

  it('keeps its turning points in order, each inside the run, and finds those in a trade', () => {
    MOMENTS.forEach((m, i) => {
      expect(m.issue).toBeGreaterThanOrEqual(FIRST);
      expect(m.issue).toBeLessThanOrEqual(LAST);
      if (i) expect(m.issue).toBeGreaterThan(MOMENTS[i - 1].issue);
      expect(m.text.length, `#${m.issue}`).toBeGreaterThan(20);
    });
    expect(momentsIn(tradeOf(7)).map((m) => m.issue)).toEqual([7, 8]);
    expect(momentsIn(tradeOf(140)).map((m) => m.issue)).toEqual([140, 141, 144]);
    expect(momentsIn(null)).toEqual([]);
  });
});

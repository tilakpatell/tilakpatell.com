import { describe, expect, it } from 'vitest';
import { SYSTEMS } from '../ships/profiles';
import { GOODS } from './goods';
import { DOCK, INSURE, dockFee, holdWorth, insureFee, payout } from './sinks';

const all = (n) => Object.fromEntries(SYSTEMS.map((s) => [s, n]));

describe('insuring the hold', () => {
  it('values the hold at its goods’ base, and charges a small share to cover it', () => {
    const lots = [{ good: 'spice', n: 2 }, { good: 'iron', n: 5 }, { good: 'nope', n: 3 }];
    expect(holdWorth(lots)).toBe(2 * GOODS.spice.base + 5 * GOODS.iron.base);
    expect(insureFee(1000)).toBe(Math.round(1000 * INSURE.fee));
    expect(insureFee(10)).toBe(INSURE.min);
    expect(insureFee(0)).toBe(0);
  });

  it('pays back a share of what was lost, no more than was insured', () => {
    expect(payout(400, 1000)).toBe(Math.round(400 * INSURE.cover));
    expect(payout(1000, 300)).toBe(Math.round(300 * INSURE.cover));
    expect(payout(0, 300)).toBe(0);
  });
});

describe('a docking fee', () => {
  it('is charged at the busy hand-made markets, more for a better ship, and never at a generated station', () => {
    expect(dockFee('home', all(1))).toBe(DOCK.base + DOCK.perTier);
    expect(dockFee('citadel', all(5))).toBe(DOCK.base + 5 * DOCK.perTier);
    expect(dockFee('E:3,1:st0', all(5))).toBe(0);
    expect(dockFee(null)).toBe(0);
  });
});

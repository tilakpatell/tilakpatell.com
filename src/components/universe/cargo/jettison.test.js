import { describe, expect, it } from 'vitest';
import { pickLot, why } from './jettison';

const at = (sx) => ({ sector: [sx, 0, 0], pocket: null });

describe('jettison in flight', () => {
  it('dumps the cheapest good’s oldest lot, whole, with where it came from', () => {
    const lots = [
      { good: 'titanium', n: 2, from: at(1) },
      { good: 'ice', n: 3, from: at(2) },
      { good: 'ice', n: 1, from: at(3) },
      { good: 'components', n: 1, from: at(4) },
    ];
    expect(pickLot(lots)).toEqual({ good: 'ice', n: 3, from: at(2) });
  });

  it('never dumps a good a contract is waiting on', () => {
    const lots = [
      { good: 'ice', n: 3, from: at(1) },
      { good: 'scrap', n: 2, from: at(1) },
    ];
    expect(pickLot(lots, [{ good: 'ice' }])).toMatchObject({ good: 'scrap' });
    expect(pickLot(lots, [{ good: 'ice' }, { good: 'scrap' }])).toBeNull();
    expect(why(lots, [{ good: 'ice' }, { good: 'scrap' }])).toBe('contract');
  });

  it('says so when there’s nothing to dump', () => {
    expect(pickLot([])).toBeNull();
    expect(why([])).toBe('empty');
    expect(why([{ good: 'ice', n: 1, from: at(0) }])).toBeNull();
  });

  it('ignores junk', () => {
    expect(pickLot([null, { good: 'nope', n: 2 }, { good: 'iron', n: 0 }, { good: 'iron', n: 1, from: at(0) }])).toMatchObject({ good: 'iron', n: 1 });
  });
});

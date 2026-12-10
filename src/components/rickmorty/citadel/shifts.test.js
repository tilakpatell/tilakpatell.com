import { describe, expect, it } from 'vitest';
import { BESTS, SHIFTS, SHIFT_PAY, againLine, createShifts, payShift, freshSeed, keepBest, readBests, timeOf } from './shifts';
import { RM_EARN, earnOf } from '../earn';
import { EARN } from '../../universe/economy';
import { contractsFor, createEncore } from '../adventure/encore';

describe('the Citadel’s shifts, again', () => {
  it('are the day care, the wafer line, the Locos, Mortytown’s two doors and the traders’ parcels, kept under their own key', () => {
    expect(SHIFTS).toEqual(['daycare', 'wafers', 'locos', 'restock', 'cards', 'errand']);
    expect(BESTS).toBe('tp-citadel-bests');
  });

  it('read back only a best time for a shift, in seconds', () => {
    expect(readBests(null)).toEqual({});
    expect(readBests([3])).toEqual({});
    expect(readBests({ daycare: 41.5, wafers: -2, locos: 'x', council: 12, extra: 3 })).toEqual({ daycare: 41.5 });
    expect(readBests({ wafers: Infinity, locos: 0 })).toEqual({});
  });

  it('keep the quicker time, and say when it’s a new best', () => {
    const a = keepBest({}, 'daycare', 52.04);
    expect(a).toEqual({ bests: { daycare: 52.04 }, best: true, was: null });
    const b = keepBest(a.bests, 'daycare', 60);
    expect(b).toEqual({ bests: { daycare: 52.04 }, best: false, was: 52.04 });
    const c = keepBest(b.bests, 'daycare', 40);
    expect(c.best).toBe(true);
    expect(c.bests.daycare).toBe(40);
    expect(c.was).toBe(52.04);
    // (the old one's untouched: a new object)
    expect(b.bests.daycare).toBe(52.04);
  });

  it('keep no time for something that isn’t a shift, or isn’t a time', () => {
    expect(keepBest({ wafers: 30 }, 'council', 10)).toEqual({ bests: { wafers: 30 }, best: false, was: null });
    expect(keepBest({ wafers: 30 }, 'wafers', NaN)).toEqual({ bests: { wafers: 30 }, best: false, was: 30 });
    expect(keepBest({ wafers: 30 }, 'wafers', 0)).toEqual({ bests: { wafers: 30 }, best: false, was: 30 });
  });

  it('pay a shift worked again a little, every time, and less than a quest', () => {
    expect(RM_EARN.shift).toBe('found');
    expect(earnOf('shift', 'daycare')).toEqual({ what: 'found', once: null });
    expect(EARN[RM_EARN.shift].credits * SHIFT_PAY.repeats).toBeLessThan(EARN[RM_EARN.citadel].credits);
  });

  it('pay at most three shifts again a visit', () => {
    const s = createShifts();
    expect([s.again('daycare'), s.again('wafers'), s.again('locos'), s.again('daycare')]).toEqual([true, true, true, false]);
    expect(s.left()).toBe(0);
    expect(s.again('council')).toBe(false);
    expect(createShifts().left()).toBe(SHIFT_PAY.repeats);
  });

  it('give a fresh seed each visit, a whole number above nought', () => {
    expect(freshSeed(() => 0)).toBe(1);
    expect(freshSeed(() => 0.999999999)).toBeLessThan(2 ** 31);
    const seen = new Set(Array.from({ length: 20 }, (_, i) => freshSeed(() => (i + 0.5) / 20)));
    expect(seen.size).toBe(20);
    for (const v of seen) expect(Number.isInteger(v) && v > 0).toBe(true);
  });

  it('say a time the way the HUD does', () => {
    expect(timeOf(41.26)).toBe('41.3 s');
    expect(timeOf(75)).toBe('1:15');
    expect(timeOf(125.9)).toBe('2:05');
    expect(timeOf(null)).toBe('—');
  });

  it('say a shift worked again, its time and the best', () => {
    expect(againLine('daycare', 41.26, { best: true, was: 52 })).toBe('All six Mortys back in the pen, in 41.3 s. A new best.');
    expect(againLine('wafers', 75, { best: false, was: 61 })).toBe('Three good wafers off the line, in 1:15. Your best is 1:01.');
    expect(againLine('locos', 125, { best: true, was: null })).toBe('All three Locos handed over again, in 2:05.');
    expect(againLine('restock', 21.04, { best: false, was: 19.5 })).toBe('Morty Mart’s shelves stocked, in 21.0 s. Your best is 19.5 s.');
    expect(againLine('cards', 64, { best: true, was: null })).toBe('The back table cleared, in 1:04.');
    expect(againLine('council', 3, { best: false, was: null })).toBe('');
  });

  // a day whose Citadel contract is the given shift (the contracts are seeded by the day)
  const dayFor = (shift) => {
    for (let d = 1; d <= 28; d++) {
      const day = `2026-12-${String(d).padStart(2, '0')}`;
      if (contractsFor(day).some((c) => c.area === 'citadel' && c.place === shift)) return day;
    }
    return null;
  };
  const paying = (day) => {
    const encore = createEncore({ day });
    const earned = [];
    const credited = [];
    const deps = { shifts: createShifts(), earn: (deed, id) => earned.push([deed, id]) || true, contract: (id) => (credited.push(encore.won(id)), credited.at(-1)) };
    return { earned, credited, pay: (id, again) => payShift(id, again, deps) };
  };

  it('pays today’s Encore contract once when its shift is won, beside the repeat’s own pay', () => {
    const day = dayFor('wafers');
    expect(day).not.toBe(null);
    const { earned, pay } = paying(day);
    expect(pay('wafers', true)).toEqual({ repeat: true, contract: 60 });
    expect(pay('wafers', true)).toEqual({ repeat: true, contract: 0 });
    expect(earned).toEqual([
      ['shift', 'wafers'],
      ['shift', 'wafers'],
    ]);
  });

  it('leaves a shift that isn’t today’s contract paid as it was, and a first win unpaid but for a contract', () => {
    const day = dayFor('wafers');
    const { earned, pay } = paying(day);
    expect(pay('daycare', true)).toEqual({ repeat: true, contract: 0 });
    expect(pay('restock', true)).toEqual({ repeat: true, contract: 0 });
    expect(pay('locos', false)).toEqual({ repeat: false, contract: 0 });
    expect(earned).toEqual([
      ['shift', 'daycare'],
      ['shift', 'restock'],
    ]);
  });
});

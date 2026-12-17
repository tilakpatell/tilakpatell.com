import { describe, expect, it } from 'vitest';
import { FORMS, MOVES } from './sevenForms.js';
import { TELL, naturalTell, tellFloor, holdFor, tellOf, kindOf, bearing, mayBeUnblockable } from './sevenFormsTell.js';

const LEVELS = ['easy', 'normal', 'hard', 'outlaw'];
const strikes = (fm) => [...new Set([...fm.light, ...fm.heavy, ...fm.special])].filter((id) => MOVES[id]);

describe('every strike is announced (the design, section 4)', () => {
  it('has a floor by level, longest at easy', () => {
    expect(TELL.floor).toEqual({ easy: 0.55, normal: 0.45, hard: 0.36, outlaw: 0.3 });
    expect(tellFloor('normal')).toBe(0.45);
    expect(tellFloor('normal', { unblockable: true })).toBeCloseTo(0.6);
    expect(tellFloor('normal', { from: 'behind' })).toBeCloseTo(0.7);
    expect(tellFloor('nonsense')).toBe(0.45);
  });

  it('measures a move’s own wind-up: a chain’s second link can be all but none', () => {
    expect(naturalTell(MOVES.DC2, FORMS[1])).toBeCloseTo(0.03 / (1.45 * 1.14));
    expect(naturalTell(MOVES.HH, FORMS[4])).toBeCloseTo(0.68 / (1.15 * 0.92));
    expect(naturalTell(MOVES.HH, FORMS[4], 0.5)).toBeCloseTo((2 * 0.68) / (1.15 * 0.92));
  });

  it('never lets an opponent’s strike come sooner than the floor, in any form, at any level, from anywhere', () => {
    for (const level of LEVELS) {
      for (const fm of FORMS) {
        for (const id of strikes(fm)) {
          for (const from of ['front', 'side', 'behind']) {
            for (const unblockable of [false, mayBeUnblockable(MOVES[id])]) {
              const t = tellOf(MOVES[id], fm, level, { from, unblockable });
              expect(t.in, `${level} ${fm.name} ${id} ${from}`).toBeGreaterThanOrEqual(tellFloor(level, { from, unblockable }) - 1e-9);
            }
          }
        }
      }
    }
  });

  it('holds no longer than it must when the move’s own wind-up is long enough', () => {
    expect(holdFor(MOVES.HH, FORMS[4], 'normal')).toBe(0);
    expect(holdFor(MOVES.DC2, FORMS[1], 'normal')).toBeCloseTo(0.45 - naturalTell(MOVES.DC2, FORMS[1]));
  });

  it('lets a delay only lengthen the tell, and never by more than its most', () => {
    const base = tellOf(MOVES.RS, FORMS[0], 'hard').in;
    expect(tellOf(MOVES.RS, FORMS[0], 'hard', { delay: 0.2 }).in).toBeCloseTo(base + 0.2);
    expect(tellOf(MOVES.RS, FORMS[0], 'hard', { delay: 9 }).in).toBeCloseTo(base + TELL.maxDelay);
    expect(tellOf(MOVES.RS, FORMS[0], 'hard', { delay: -1 }).in).toBeCloseTo(base);
  });

  it('counts a chain link’s floor from the end of the last live edge', () => {
    const fm = FORMS[1];
    const nat = naturalTell(MOVES.DC2, fm);
    // the link starts 0.2 s after DC1’s edge ended: it needs only the rest of the floor
    expect(holdFor(MOVES.DC2, fm, 'normal', { since: 0.2 })).toBeCloseTo(0.45 - 0.2 - nat);
    expect(tellOf(MOVES.DC2, fm, 'normal', { since: 0.2 }).dur + 0.2).toBeGreaterThanOrEqual(0.45 - 1e-9);
    expect(holdFor(MOVES.DC2, fm, 'normal', { since: 1 })).toBe(0);
    expect(holdFor(MOVES.DC2, fm, 'normal', { since: -3 })).toBe(holdFor(MOVES.DC2, fm, 'normal'));
  });

  it('gives the tell’s whole length with what is left of it', () => {
    const t = tellOf(MOVES.RS, FORMS[0], 'normal');
    expect(t.dur).toBe(t.in);
    expect(t.dur).toBeCloseTo(0.45);
  });

  it('names the kind the drawing marks: unblockable, heavy or normal', () => {
    expect(kindOf(MOVES.GS, FORMS[6], true)).toBe('unblockable');
    expect(kindOf(MOVES.HH, FORMS[4], false)).toBe('heavy');
    expect(kindOf(MOVES.RS, FORMS[0], false)).toBe('normal');
    expect(mayBeUnblockable(MOVES.HH)).toBe(true);
    expect(mayBeUnblockable(MOVES.OH)).toBe(false);
    expect(kindOf(MOVES.OH, FORMS[0], true)).toBe('heavy'); // a move that may not be unblockable never is
  });

  it('says where a strike comes from, by the target’s facing', () => {
    const def = { pos: [0, 0], yaw: 0 }; // faces +z
    expect(bearing({ pos: [0, 2] }, def)).toBe('front');
    expect(bearing({ pos: [2, 0] }, def)).toBe('side');
    expect(bearing({ pos: [0.3, -2] }, def)).toBe('behind');
  });
});

import { describe, expect, it } from 'vitest';
import { padActs, padFiring, stickCurve } from './padActs';

const up = { a: false, b: false, x: false, y: false, lt: false, rt: false, lx: 0, ly: 0, rx: 0, ry: 0 };
const press = (k) => ({ ...up, [k]: true });

describe('C-137 on a controller', () => {
  it('uses with A, jumps with X, and opens or shuts Things to do with Y (B shuts it)', () => {
    expect(padActs(press('a'), up)).toEqual(['act']);
    expect(padActs(press('x'), up)).toEqual(['jump']);
    expect(padActs(press('y'), up)).toEqual(['openList']);
    expect(padActs(press('y'), up, { list: true })).toEqual(['closeList']);
    expect(padActs(press('b'), up, { list: true })).toEqual(['closeList']);
    expect(padActs(press('b'), up)).toEqual([]);
  });

  it('in a fight fires with RT and locks on with LT; in Total Rickall X or RT shoots and LT locks on', () => {
    expect(padActs(press('rt'), up, { duel: true })).toEqual(['fire']);
    expect(padActs(press('lt'), up, { duel: true })).toEqual(['lock']);
    expect(padActs(press('x'), up, { duel: true })).toEqual(['jump']);
    expect(padActs(press('x'), up, { rickall: true })).toEqual(['shoot']);
    expect(padActs(press('rt'), up, { rickall: true })).toEqual(['shoot']);
    expect(padActs(press('lt'), up, { rickall: true })).toEqual(['lock']);
    // (no fight: the triggers do nothing on foot)
    expect(padActs(press('rt'), up)).toEqual([]);
    expect(padActs(press('lt'), up)).toEqual([]);
  });

  it('with Things to do open over the world, neither jumps, fires nor locks on', () => {
    expect(padActs(press('x'), up, { list: true })).toEqual([]);
    expect(padActs(press('a'), up, { list: true })).toEqual([]);
    expect(padActs(press('rt'), up, { rickall: true, list: true })).toEqual([]);
    expect(padActs(press('rt'), up, { duel: true, list: true })).toEqual([]);
    expect(padActs(press('lt'), up, { duel: true, list: true })).toEqual([]);
  });

  it('goes to the next thing in reach with right on the d-pad, on foot, not in Total Rickall nor under the list', () => {
    expect(padActs(press('right'), up)).toEqual(['cycle']);
    expect(padActs(press('right'), up, { rickall: true })).toEqual([]);
    expect(padActs(press('right'), up, { flying: true })).toEqual(['weapon']); // (in the cruiser, its next weapon)
    expect(padActs(press('right'), up, { list: true })).toEqual([]);
    expect(padActs(press('right'), press('right'))).toEqual([]);
  });
  it('on foot: up turns the view, left the portal gun, down the last emote, L3 the wardrobe', () => {
    expect(padActs(press('up'), up)).toEqual(['view']);
    expect(padActs(press('left'), up)).toEqual(['gun']);
    expect(padActs(press('down'), up)).toEqual(['emote']);
    expect(padActs(press('l3'), up)).toEqual(['wardrobe']);
    expect(padActs(press('back'), up)).toEqual([]);
    // (none under the list, nor the emote and wardrobe in a fight)
    expect(padActs(press('left'), up, { list: true })).toEqual([]);
    expect(padActs(press('down'), up, { duel: true })).toEqual([]);
    expect(padActs(press('back'), up, { rickall: true })).toEqual([]);
  });
  it('in the cruiser: the bumpers are its powers, right its next weapon, up the seat’s view', () => {
    expect(padActs(press('lb'), up, { flying: true })).toEqual(['power1']);
    expect(padActs(press('rb'), up, { flying: true })).toEqual(['power2']);
    expect(padActs(press('right'), up, { flying: true })).toEqual(['weapon']);
    expect(padActs(press('up'), up, { flying: true })).toEqual(['view']);
    expect(padActs(press('down'), up, { flying: true })).toEqual([]);
    // (on foot the bumpers run: no act)
    expect(padActs(press('lb'), up)).toEqual([]);
  });
  it('bends a stick by its square, its sign kept, never past it', () => {
    expect(stickCurve(0)).toBe(0);
    expect(stickCurve(1)).toBe(1);
    expect(stickCurve(-1)).toBe(-1);
    expect(stickCurve(0.5)).toBeCloseTo(0.25, 12);
    expect(stickCurve(-0.5)).toBeCloseTo(-0.25, 12);
    for (const v of [0.1, 0.3, 0.7, 0.9]) expect(Math.abs(stickCurve(v))).toBeLessThanOrEqual(v);
    expect(stickCurve(2)).toBe(1);
  });
  it('acts on a press, not a hold, and does nothing with no pad', () => {
    expect(padActs(press('a'), press('a'))).toEqual([]);
    expect(padActs(null, up)).toEqual([]);
  });

  it('with an episode’s card up, closes it at any press or the stick’s first move, and does nothing else', () => {
    expect(padActs(press('a'), up, { card: true })).toEqual(['closeCard']);
    expect(padActs({ ...up, lx: 0.6 }, up, { card: true })).toEqual(['closeCard']);
    expect(padActs(up, up, { card: true })).toEqual([]);
  });

  it('in the cruiser, keeps firing while X is held (RT is its throttle), and doesn’t jump', () => {
    expect(padFiring(press('x'), { flying: true })).toBe(true);
    expect(padFiring(press('rt'), { flying: true })).toBe(false);
    expect(padFiring(press('x'), { flying: false })).toBe(false);
    expect(padFiring(null, { flying: true })).toBe(false);
    expect(padActs(press('x'), up, { flying: true })).toEqual([]);
  });
});

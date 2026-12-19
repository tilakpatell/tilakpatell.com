import { describe, expect, it } from 'vitest';
import { GROUND, OVER, READ, READINGS, WHERE, enter, isGround, isOver, leave, overOf, readOf, start } from './where.js';

describe('where', () => {
  it('is a closed list of twelve, the first seven ground and the last five over it', () => {
    expect(WHERE).toEqual(['cruise', 'bound', 'parked', 'docking', 'landed', 'afoot', 'seated', 'talk', 'sheet', 'cover', 'between', 'page']);
    expect(GROUND).toEqual(WHERE.slice(0, 7));
    expect(OVER).toEqual(WHERE.slice(7));
    expect(Object.isFrozen(WHERE)).toBe(true);
    for (const w of WHERE) expect(isGround(w) !== isOver(w)).toBe(true);
  });

  it('reads each in one of four ways: the first seven and a talk as play, then sheet, cover, between', () => {
    expect(READINGS).toEqual(['play', 'sheet', 'cover', 'between']);
    for (const w of [...GROUND, 'talk']) expect(readOf(w)).toBe('play');
    expect(readOf('sheet')).toBe('sheet');
    expect(readOf('cover')).toBe('cover');
    expect(readOf('between')).toBe('between');
    expect(readOf('page')).toBe('between');
    expect(Object.keys(READ)).toEqual([...WHERE]);
  });

  it('starts on the ground, now and under the same', () => {
    expect(start()).toEqual({ now: 'cruise', under: 'cruise' });
    expect(start('afoot')).toEqual({ now: 'afoot', under: 'afoot' });
    expect(() => start('sheet')).toThrow(/ground/);
  });

  it('lays one of the last five over the ground, which is kept and comes back when it goes', () => {
    const s = enter(start('afoot'), 'sheet');
    expect(s).toEqual({ now: 'sheet', under: 'afoot' });
    expect(overOf(s)).toBe('sheet');
    expect(leave(s)).toEqual({ now: 'afoot', under: 'afoot' });
    expect(overOf(leave(s))).toBe(null);
  });

  it('lets a newer over replace the one up, never stacking two', () => {
    const s = enter(enter(start('parked'), 'sheet'), 'cover');
    expect(s).toEqual({ now: 'cover', under: 'parked' });
    expect(leave(s)).toEqual({ now: 'parked', under: 'parked' });
  });

  it('moves the ground under an over without lifting it, as the world goes on under a sheet', () => {
    const s = enter(enter(start('cruise'), 'sheet'), 'bound');
    expect(s).toEqual({ now: 'sheet', under: 'bound' });
    expect(leave(s)).toEqual({ now: 'bound', under: 'bound' });
  });

  it('moves the ground plainly when nothing is over it', () => {
    expect(enter(start('cruise'), 'docking')).toEqual({ now: 'docking', under: 'docking' });
  });

  it('leaves nothing when nothing is over the ground', () => {
    const s = start('seated');
    expect(leave(s)).toBe(s);
  });

  it('refuses a name not on the list, and hands back frozen values', () => {
    expect(() => enter(start(), 'menu')).toThrow(/no where/);
    expect(() => readOf('flying')).toThrow(/no where/);
    expect(Object.isFrozen(enter(start(), 'talk'))).toBe(true);
  });
});

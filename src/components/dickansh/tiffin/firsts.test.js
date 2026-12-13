import { describe, expect, it } from 'vitest';
import { HOW, howTo, seenAfter } from './firsts';
import { STATION_KINDS } from './stations';

describe('the first time at a station', () => {
  it('has a way to start for every station, short enough for the narrowest strip', () => {
    for (const k of STATION_KINDS) {
      expect(HOW[k]).toMatch(/^[A-Z]/);
      expect(HOW[k].length).toBeLessThanOrEqual(40);
    }
  });
  it('shows it until the first step is done there, once', () => {
    const guide = { done: [false, false], at: 0 };
    expect(howTo('tawa', guide, [])).toBe(HOW.tawa);
    expect(howTo('tawa', { done: [true, false], at: 1 }, [])).toBeNull();
    expect(howTo('tawa', guide, ['tawa'])).toBeNull();
    expect(howTo('tawa', null, [])).toBeNull();
  });
  it('remembers a station once its first step is done, and only then', () => {
    expect(seenAfter([], 'tawa', { done: [false], at: 0 })).toEqual([]);
    expect(seenAfter([], 'tawa', { done: [true, false], at: 1 })).toEqual(['tawa']);
    const had = ['tawa'];
    expect(seenAfter(had, 'tawa', { done: [true], at: 0 })).toBe(had);
    expect(seenAfter('nonsense', 'fryer', { done: [true], at: 0 })).toEqual(['fryer']);
  });
});

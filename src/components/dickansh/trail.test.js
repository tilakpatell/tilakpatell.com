import { afterEach, describe, expect, it } from 'vitest';
import { TRAIL, lineOf, progress, stampNews, stampsFor } from './trail';
import { setNames } from './names';
import { wayTo } from './ways';

afterEach(() => setNames({}));

describe('his trail', () => {
  it('has a stop in every place, each with words, a way there and what stamps it', () => {
    expect(TRAIL.map((s) => s.id)).toEqual(['gate', 'museum', 'talkies', 'net', 'towels', 'party', 'house', 'tiffin', 'wall']);
    for (const s of TRAIL) {
      expect(s.line.length).toBeGreaterThan(20);
      expect(s.by.length).toBeGreaterThan(0);
      expect(wayTo(s.to, 'universe') ?? wayTo(s.to, 'gate')).not.toBeNull();
    }
    expect(TRAIL.at(-1).to).toBe('friends');
  });
  it('stamps from the world’s events: a place, any exhibit, a place at the party', () => {
    expect(stampsFor('talkies')).toEqual(['trail:talkies']);
    expect(stampsFor(4)).toEqual(['trail:museum']);
    expect(stampsFor(-1)).toEqual([]);
    expect(stampsFor('at:house')).toEqual(['trail:house']);
    expect(stampsFor('cook')).toEqual(['trail:tiffin']);
    expect(stampsFor('pc')).toEqual([]);
  });
  it('counts what is stamped and names the next stop not yet', () => {
    expect(progress([])).toMatchObject({ got: 0, of: 9, done: false });
    expect(progress([]).next.id).toBe('gate');
    expect(progress(['trail:gate', 'towels', 'trail:net']).next.id).toBe('museum');
    expect(progress(TRAIL.map((s) => `trail:${s.id}`))).toMatchObject({ got: 9, next: null, done: true });
  });
  it('says a stamp once, as it is given', () => {
    expect(stampNews([], ['trail:gate'])).toBe('His trail 1/9 · The gateway. Next: The museum');
    expect(stampNews(['trail:gate'], ['trail:gate'])).toBeNull();
    const all = TRAIL.map((s) => `trail:${s.id}`);
    expect(stampNews(all.slice(0, -1), all)).toBe('His trail, every stop · Why you’re here');
  });
  it('reads a stop’s words from the sealed names, else its own', () => {
    expect(lineOf(TRAIL[0])).toBe(TRAIL[0].line);
    setNames({ 'trail.gate': 'A made-up line for the gate' });
    expect(lineOf(TRAIL[0])).toBe('A made-up line for the gate');
  });
});

import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, count, earn, newsOf } from './achievements';
import { TRAIL } from './trail';

describe('the world’s achievements', () => {
  it('earns a place by going there, once', () => {
    const a = earn([], 'towels');
    expect(a).toEqual(['towels', 'trail:towels']);
    expect(earn(a, 'towels')).toBe(a);
    expect(count(earn(a, 'pc'))).toEqual({ got: 2, of: 26 });
  });

  it('earns the tour only when every exhibit has been stood at', () => {
    let have = [];
    for (const i of [0, 1]) have = earn(have, i, 3);
    expect(have).not.toContain('tour');
    have = earn(have, 2, 3);
    expect(have).toContain('tour');
    expect(count(have)).toEqual({ got: 1, of: 26 });
  });

  it('earns the party’s by what’s done there', () => {
    let have = [];
    for (const id of ['entry', 'granby', 'afoot', 'rounds', 'mass', 'mela', 'games', 'metre', 'meter']) have = earn(have, id);
    expect(count(have).got).toBe(9);
  });

  it('earns the Tiffin House’s four: a meal, a day, a good day and the last rank', () => {
    let have = [];
    for (const id of ['tiffin', 'cook', 'dosa', 'owner']) {
      have = earn(have, id);
      expect(ACHIEVEMENTS.find((a) => a.id === id).his).toBeFalsy();
    }
    expect(have.filter((id) => !id.startsWith('trail:'))).toEqual(['tiffin', 'cook', 'dosa', 'owner']);
  });

  it('earns the Tiffin House’s pass ones: a regular’s usual and five in a row', () => {
    let have = [];
    for (const id of ['usual', 'streak']) {
      have = earn(have, id);
      expect(ACHIEVEMENTS.find((a) => a.id === id).his).toBeFalsy();
    }
    expect(have).toEqual(['usual', 'streak']);
  });

  it('never hands a visitor the two that are his', () => {
    const his = ACHIEVEMENTS.filter((a) => a.his).map((a) => a.id);
    expect(his).toEqual(['chopped', 'cruise']);
    let have = [];
    for (const id of [...his, -1, 'nowhere']) have = earn(have, id, 2);
    expect(have).toEqual([]);
  });

  it('stamps his trail as each place is reached, and earns it once every stop is', () => {
    let have = [];
    const events = ['universe', 0, 'talkies', 'net', 'towels', 'granby', 'at:house', 'cook'];
    for (const e of events) have = earn(have, e, 13);
    expect(have).not.toContain('trail');
    expect(newsOf([], earn([], 'net'))).toEqual({ id: 'trail-stamp', text: 'His trail 1/9 · The net centre. Next: The gateway' });
    const before = have;
    have = earn(have, 'friends', 13);
    expect(have).toContain('trail');
    expect(TRAIL.every((s) => have.includes(`trail:${s.id}`))).toBe(true);
    // (the achievement is said, not the stamp, when both come at once)
    expect(newsOf(before, have).text).toBe('Achievement earned · Why you’re here');
    expect(newsOf(have, have)).toBeNull();
  });

  it('keeps a stamp out of the count, and a party place that is not a stop unstamped', () => {
    expect(count(earn([], 'at:pool'))).toEqual({ got: 0, of: 26 });
    expect(earn([], 'at:pool')).toEqual([]);
  });
});

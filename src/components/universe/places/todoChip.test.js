import { describe, expect, it } from 'vitest';
import { SAY_MS, chipSays } from './todoChip';

describe('todoChip', () => {
  it('says its count for four seconds as you enter, then rests as its key alone (J15)', () => {
    expect(SAY_MS).toBe(4000);
    expect(chipSays({ now: 0, since: 0 })).toBe('count');
    expect(chipSays({ now: 3999, since: 0 })).toBe('count');
    expect(chipSays({ now: 4000, since: 0 })).toBe('rest');
  });
  it('says it again for four seconds when a row is done', () => {
    expect(chipSays({ now: 60000, since: 0, doneAt: 58000 })).toBe('count');
    expect(chipSays({ now: 62000, since: 0, doneAt: 58000 })).toBe('rest');
  });
  it('rests as soon as the list is open (the list says it), and says the count while focused', () => {
    expect(chipSays({ now: 0, since: 0, open: true })).toBe('rest');
    expect(chipSays({ now: 9000, since: 0, focused: true })).toBe('count');
  });
  it('waits on the next change: how long till it rests, or null', () => {
    expect(chipSays.until({ now: 1000, since: 0 })).toBe(3000);
    expect(chipSays.until({ now: 59000, since: 0, doneAt: 58000 })).toBe(3000);
    expect(chipSays.until({ now: 9000, since: 0 })).toBeNull();
  });
});

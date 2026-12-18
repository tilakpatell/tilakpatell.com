import { describe, expect, it } from 'vitest';
import { lifeOf } from './news.js';
import { AGAIN_MS, STILL_MS, again, trackerNews } from './tracker.js';

describe('the tracker’s line', () => {
  it('is the news’ own line, merged as the one tracker', () => {
    const t = trackerNews('Find the boathouse');
    expect(t).toEqual({ kind: 'changed', key: 'tracker', words: 'Find the boathouse' });
    expect(trackerNews('Find the boathouse', { done: true }).words).toBe('Done · Find the boathouse');
    expect(trackerNews(null)).toBe(null);
    expect(lifeOf(t)).toBe(4000);
  });

  it('comes again for 6 s once you have stood still 20 s, and not while you move', () => {
    expect(STILL_MS).toBe(20000);
    expect(AGAIN_MS).toBe(6000);
    expect(again({ stillSince: null, now: 99999 }).show).toBe(false);
    expect(again({ stillSince: 0, now: 19999 }).show).toBe(false);
    expect(again({ stillSince: 0, now: 20000 })).toEqual({ show: true, until: 26000 });
    expect(again({ stillSince: 0, now: 26000 }).show).toBe(false);
  });
});

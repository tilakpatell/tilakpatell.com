import { describe, expect, it } from 'vitest';
import { KINDS, LINE_MAX, OUT_MS, STALE_MS, WAIT_MAX, lifeOf, outOf, queue, step, tell } from './news.js';

const n = (kind, words, extra = {}) => ({ kind, words, ...extra });

describe('the line of news', () => {
  it('has four kinds, each with a weight', () => {
    expect(Object.keys(KINDS)).toEqual(['arrived', 'changed', 'gained', 'site']);
    expect(() => tell(queue(), n('toast', 'Hello'), 0)).toThrow(/no news kind/);
  });

  it('is nine words at most, and an act carries one cap and one verb', () => {
    expect(LINE_MAX).toBe(9);
    expect(() => tell(queue(), n('site', 'one two three four five six seven eight nine ten'), 0)).toThrow(/over 9/);
    expect(() => tell(queue(), n('site', 'Saved', { act: { verb: 'Open' } }), 0)).toThrow(/one cap/);
  });

  it('stands four seconds, and a second more for each six words past six', () => {
    expect(lifeOf(n('site', 'one two three'))).toBe(4000);
    expect(lifeOf(n('site', 'a b c d e f'))).toBe(4000);
    expect(lifeOf(n('site', 'a b c d e f g'))).toBe(5000);
    expect(lifeOf(n('arrived', 'a b c d e f g h i', { second: 'j k l m' }))).toBe(6000);
  });

  it('shows one at a time, the heavier first, the next when the last is done', () => {
    let q = queue();
    q = tell(q, n('gained', '2 iron taken'), 0);
    q = tell(q, n('arrived', 'Tau Ceti'), 10);
    q = step(q, 20);
    expect(q.up.item.words).toBe('Tau Ceti');
    expect(q.up.until).toBe(4020);
    expect(step(q, 4019).up.item.words).toBe('Tau Ceti');
    expect(step(q, 4020).up.item.words).toBe('2 iron taken');
  });

  it('keeps three waiting and tells the rest as a count, cleared when all is told', () => {
    let q = queue();
    for (let i = 0; i < 5; i++) q = tell(q, n('site', `Note ${i}`), i);
    expect(q.waiting).toHaveLength(WAIT_MAX);
    expect(q.more).toBe(2);
    for (let t = 10; t < 40000; t += 1000) q = step(q, t);
    expect(q.up).toBe(null);
    expect(q.more).toBe(0);
  });

  it('merges the same news, up or waiting', () => {
    let q = step(tell(queue(), n('gained', '1 iron taken', { key: 'iron' }), 0), 0);
    q = tell(q, n('gained', '2 iron taken', { key: 'iron' }), 1000);
    expect(q.up.item.words).toBe('2 iron taken');
    expect(q.up.until).toBe(5000);
    q = tell(q, n('site', 'Saved', { key: 's' }), 1100);
    q = tell(q, n('site', 'Saved again', { key: 's' }), 1200);
    expect(q.waiting).toHaveLength(1);
    expect(q.waiting[0]).toMatchObject({ at: 1100, item: { words: 'Saved again' } });
  });

  it('waits in a fight and drops what is stale when it ends', () => {
    let q = step(tell(queue(), n('changed', 'Wanted'), 0), 0);
    q = step(q, 100, { fight: true });
    expect(q.up).toBe(null);
    expect(q.waiting).toHaveLength(1);
    q = tell(q, n('gained', '3 iron taken'), STALE_MS);
    q = step(q, STALE_MS + 500);
    expect(q.up.item.words).toBe('3 iron taken');
    expect(q.waiting).toHaveLength(0);
  });

  it('goes in 150 ms when another waits, else in 400 ms', () => {
    const one = step(tell(queue(), n('site', 'A'), 0), 0);
    expect(outOf(one)).toBe(OUT_MS.last);
    expect(outOf(tell(one, n('site', 'B'), 1))).toBe(OUT_MS.next);
    expect([OUT_MS.next, OUT_MS.last]).toEqual([150, 400]);
  });

  it('is frozen, and a step with nothing to do gives the same queue', () => {
    const q = step(tell(queue(), n('site', 'A'), 0), 0);
    expect(Object.isFrozen(q)).toBe(true);
    expect(step(q, 10)).toBe(q);
  });
});

import { describe, expect, it } from 'vitest';
import { LISTS, mark, read, tally, tick, verdict } from './homework';

describe('the homework', () => {
  it('names each thing once', () => {
    for (const l of LISTS) expect(new Set(l.items).size, l.id).toBe(l.items.length);
    expect(new Set(LISTS.map((l) => l.id)).size).toBe(LISTS.length);
  });

  it('ticks a thing off and back on', () => {
    const m = mark('films', 'Shrek');
    const done = tick([], m);
    expect(done).toEqual([m]);
    expect(tick(done, m)).toEqual([]);
    expect(tick(done, 'films:Not a film')).toBe(done);
  });

  it('reads back only what it knows', () => {
    expect(read(JSON.stringify([mark('films', 'Up'), 'films:Nope', 4]))).toEqual([mark('films', 'Up')]);
    expect(read('not json')).toEqual([]);
    expect(read('{"a":1}')).toEqual([]);
    expect(read(null)).toEqual([]);
  });

  it('counts how far through a list is', () => {
    const films = LISTS[0];
    expect(tally([], films)).toEqual({ n: 0, of: films.items.length, all: false });
    expect(tally(films.items.map((i) => mark('films', i)), films).all).toBe(true);
  });

  it('has something to say of it', () => {
    const all = LISTS.flatMap((l) => l.items.map((i) => mark(l.id, i)));
    expect(verdict([])).toMatch(/Nothing/);
    expect(verdict([all[0]])).toMatch(/^1 of /);
    expect(verdict(all.slice(0, all.length - 1))).toMatch(/Nearly/);
    expect(verdict(all)).toMatch(/All of it/);
  });
});

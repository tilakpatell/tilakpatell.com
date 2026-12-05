import { describe, expect, it } from 'vitest';
import { FILMS, FORUM, SHELVES, find } from './films';

describe('the net centre’s films', () => {
  it('names each film once', () => {
    const titles = FILMS.map((f) => f.title);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('puts every film on a shelf that exists, and leaves no shelf empty', () => {
    const ids = SHELVES.map((s) => s.id);
    for (const f of FILMS) for (const s of f.shelves) expect(ids, `${f.title}: ${s}`).toContain(s);
    for (const s of SHELVES) expect(find(s.id).length, s.id).toBeGreaterThan(0);
  });

  it('leads only to a trailer, where to watch, and the subreddit', () => {
    const allowed = ['https://www.youtube.com/results?search_query=', 'https://www.justwatch.com/in/search?q=', 'https://www.reddit.com/r/tollywood/'];
    for (const f of FILMS) {
      expect(f.links).toHaveLength(3);
      for (const l of f.links) expect(allowed.some((a) => l.href.startsWith(a)), `${f.title}: ${l.href}`).toBe(true);
    }
    expect(FORUM.href).toBe('https://www.reddit.com/r/tollywood/');
  });

  it('writes every title in Telugu too', () => {
    for (const f of FILMS) expect(f.te, f.title).toMatch(/[ఀ-౿]/);
  });

  it('finds a film by its title, its maker or who is in it', () => {
    expect(find('all', 'pushpa').map((f) => f.title)).toEqual(['Pushpa 2: The Rule', 'Pushpa: The Rise']);
    expect(find('all', 'rajamouli').length).toBe(12);
    expect(find('spy', 'sampoornesh').map((f) => f.title)).toEqual(['Hrudaya Kaleyam', 'Kobbari Matta']);
    expect(FILMS.length).toBeGreaterThan(120);
    expect(find('bunny', '').every((f) => f.cast.includes('Allu Arjun'))).toBe(true);
    expect(find('all', 'no such film')).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import { PLACES, RECENT, SEARCH, WIDER, address, archiveOf, found, viaOf, go, here, home, lookUp, meant, page, readOf, readerOf, reading, shown, start, step } from './browse';

describe('what was typed in the address bar', () => {
  it('goes to an address as it is', () => {
    expect(address('https://en.wikipedia.org/wiki/Pushpa_2:_The_Rule')).toBe('https://en.wikipedia.org/wiki/Pushpa_2:_The_Rule');
    expect(address('  https://archive.org/details/movies?tab=about  ')).toBe('https://archive.org/details/movies?tab=about');
  });

  it('puts https before a bare site name', () => {
    expect(address('wikipedia.org')).toBe('https://wikipedia.org/');
    expect(address('archive.org/details/movies')).toBe('https://archive.org/details/movies');
  });

  it('never comes out as anything but https', () => {
    expect(address('http://example.com/a')).toBe('https://example.com/a');
    for (const t of ['javascript:alert(1)', 'data:text/html,<p>hi', 'file:///etc/passwd', 'ftp://example.com', 'about:blank']) expect(address(t), t).toMatch(/^find:/);
  });

  it('searches for words, numbers and anything else that is no site', () => {
    expect(address('pushpa 2 box office')).toBe(`${SEARCH}pushpa%202%20box%20office`);
    expect(address('3.5')).toBe(`${SEARCH}3.5`);
    expect(address('localhost')).toBe(`${SEARCH}localhost`);
    expect(address('192.168.1.1')).toBe(`${SEARCH}192.168.1.1`);
    expect(address('someone@example.com')).toBe(`${SEARCH}someone%40example.com`);
  });

  it('is nowhere when nothing was typed', () => {
    expect(address('')).toBeNull();
    expect(address('   ')).toBeNull();
    expect(address(null)).toBeNull();
  });
});

describe('where the window has been', () => {
  const a = 'https://a.example/';
  const b = 'https://b.example/';
  const c = 'https://c.example/';

  it('starts on the first page, with nowhere to go back to', () => {
    const t = start();
    expect(here(t)).toBeNull();
    expect(step(t, -1)).toBe(t);
    expect(step(t, 1)).toBe(t);
  });

  it('steps back to the first page and on again', () => {
    let t = go(go(start(), a), b);
    expect(here(t)).toBe(b);
    t = step(t, -1);
    expect(here(t)).toBe(a);
    t = step(t, -1);
    expect(here(t)).toBeNull();
    expect(here(step(step(t, 1), 1))).toBe(b);
  });

  it('forgets what was ahead once somewhere new is gone to', () => {
    const t = go(step(go(go(start(), a), b), -1), c);
    expect(t.list).toEqual([a, c]);
    expect(step(t, 1)).toBe(t);
  });

  it('does not count the same page twice running, nor nowhere', () => {
    const t = go(start(), a);
    expect(go(t, a)).toBe(t);
    expect(go(t, null)).toBe(t);
  });

  it('goes home without losing the way back', () => {
    const t = home(go(go(start(), a), b));
    expect(here(t)).toBeNull();
    expect(here(step(t, 1))).toBe(a);
  });

  it('keeps only so much of it', () => {
    let t = start();
    for (let i = 0; i < 60; i++) t = go(t, `https://site${i}.example/`);
    expect(t.list.length).toBe(40);
    expect(here(t)).toBe('https://site59.example/');
  });
});

describe('what the window does with a place', () => {
  it('draws what a search found itself', () => {
    expect(page(address('pushpa 2 box office'))).toEqual({ kind: 'found', words: 'pushpa 2 box office' });
    expect(shown(address('50% & more?'))).toBe('50% & more?');
    expect(shown('https://archive.org/')).toBe('https://archive.org/');
    expect(shown(null)).toBe('');
  });

  it('plays a video in the player that may be framed', () => {
    expect(page('https://www.youtube.com/watch?v=aqz-KE-bpKQ')).toEqual({ kind: 'video', video: 'aqz-KE-bpKQ' });
    expect(page('https://youtu.be/aqz-KE-bpKQ')).toEqual({ kind: 'video', video: 'aqz-KE-bpKQ' });
  });

  it('says so of a site that refuses a frame, and frames the rest', () => {
    expect(page('https://www.youtube.com/results?search_query=pushpa')).toEqual({ kind: 'refused', host: 'youtube.com' });
    expect(page('https://old.reddit.com/r/tollywood/')).toEqual({ kind: 'refused', host: 'old.reddit.com' });
    expect(page('https://www.google.com/')).toEqual({ kind: 'refused', host: 'google.com' });
    expect(page('https://notgoogle.com/')).toEqual({ kind: 'frame' });
    expect(page('https://en.wikipedia.org/wiki/RRR')).toEqual({ kind: 'frame' });
    expect(page(null)).toEqual({ kind: 'first' });
  });
});

describe('with the site’s own fetcher there', () => {
  it('asks it for every page but the few that frame as they are', () => {
    expect(page('https://www.reddit.com/r/tollywood/', { via: true })).toEqual({ kind: 'via', host: 'reddit.com' });
    expect(page('https://example.org/', { via: true })).toEqual({ kind: 'via', host: 'example.org' });
    expect(page('https://en.wikipedia.org/wiki/RRR', { via: true })).toEqual({ kind: 'frame' });
    expect(page('https://web.archive.org/web/2/https://example.org/', { via: true })).toEqual({ kind: 'frame' });
    // (a video is still the player's, a search still the window's own)
    expect(page('https://youtu.be/aqz-KE-bpKQ', { via: true }).kind).toBe('video');
    expect(page(address('some words'), { via: true }).kind).toBe('found');
    expect(viaOf('https://example.org/a?b=1&c=2')).toBe('/dk-browse?u=https%3A%2F%2Fexample.org%2Fa%3Fb%3D1%26c%3D2');
  });
});

describe('a page that refuses a frame', () => {
  const href = 'https://www.reddit.com/r/tollywood/';

  it('can be read in the window, under its own address', () => {
    expect(page(readOf(href))).toEqual({ kind: 'read', of: href });
    expect(shown(readOf(href))).toBe(href);
    expect(readerOf(href)).toBe(`https://r.jina.ai/${href}`);
    expect(page(readOf('javascript:alert(1)'))).toEqual({ kind: 'first' });
  });

  it('can be seen as the archive last saved it, in a frame', () => {
    expect(page(archiveOf(href))).toEqual({ kind: 'frame' });
    expect(address(archiveOf(href))).toBe(archiveOf(href));
  });

  it('is read as headings, paragraphs and links, with the pictures out', () => {
    const got = reading('Title: The talk\nURL Source: x\nMarkdown Content:\n# A **heading**\n\nSome words and [a link](https://example.org/a "t") after.\n\n![pic](https://example.org/p.png)\n\n[![logo](https://example.org/l.png) Home](https://example.org/)\n\n- an item with [a bad link](javascript:void)\n---\n');
    expect(got.title).toBe('The talk');
    expect(got.blocks).toEqual([
      { kind: 'h', parts: [{ t: 'A heading' }] },
      { kind: 'p', parts: [{ t: 'Some words and ' }, { t: 'a link', href: 'https://example.org/a' }, { t: ' after.' }] },
      { kind: 'p', parts: [{ t: ' Home', href: 'https://example.org/' }] },
      { kind: 'li', parts: [{ t: 'an item with ' }, { t: 'a bad link' }] },
    ]);
    expect(reading(null)).toEqual({ title: '', blocks: [] });
    expect(reading('x\n'.repeat(2000)).blocks.length).toBe(400);
  });
});

describe('what the machine was last asked', () => {
  it('is each a search, said once', () => {
    expect(new Set(RECENT).size).toBe(RECENT.length);
    for (const w of RECENT) expect(page(address(w)).kind, w).toBe('found');
  });
});

describe('looking words up', () => {
  it('asks Wikipedia in a way any page may', () => {
    const u = new URL(lookUp('pushpa & co'));
    expect(u.hostname).toBe('en.wikipedia.org');
    expect(u.searchParams.get('origin')).toBe('*');
    expect(u.searchParams.get('srsearch')).toBe('pushpa & co');
    for (const w of WIDER) expect(w.href('a b')).toMatch(/^https:\/\/.+a%20b$/);
  });

  it('reads the answer as rows, with the markup out of them', () => {
    const rows = found({ query: { search: [{ title: 'Pushpa 2: The Rule', snippet: '<span class="searchmatch">Pushpa</span> 2 is a film &amp; a half' }, { title: '' }, null] } });
    expect(rows).toEqual([{ title: 'Pushpa 2: The Rule', about: 'Pushpa 2 is a film & a half', href: 'https://en.wikipedia.org/wiki/Pushpa_2%3A_The_Rule' }]);
    expect(page(rows[0].href).kind).toBe('frame');
    expect(found(null)).toEqual([]);
    expect(found({ error: {} })).toEqual([]);
  });

  it('offers a word back the way its owner says it', () => {
    expect(meant('spinach quesadilla')).toBe('SpinNACH Quesadiya');
    expect(meant('Thor Ragnarok deluxe')).toBe('Thor RagnorAk DelUX');
    expect(meant('samsung galaxy')).toBe('samsung GaLAXy');
    expect(meant('a comb')).toBe('a Koomb');
    expect(meant('combine harvester')).toBeNull();
    expect(meant('')).toBeNull();
  });
});

describe('the first page', () => {
  it('leads only to https sites, each named once', () => {
    for (const p of PLACES) {
      expect(address(p.href), p.name).toBe(p.href);
      expect(page(p.href).kind, p.name).toBe('frame');
    }
    expect(new Set(PLACES.map((p) => p.href)).size).toBe(PLACES.length);
  });
});

import { describe, expect, it } from 'vitest';
import { GOOGLE_HOME, KEY, MAX, addPick, dropPick, googleFor, pickOf, readPicks, resultsOf, searchUrl, writePicks, youtubeFor } from './picks';

const store = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
};

describe('the music finder’s searches', () => {
  it('looks things up on Google in a frame, and on YouTube in a tab', () => {
    expect(googleFor('dhurandhar songs')).toBe('https://www.google.com/search?igu=1&q=dhurandhar%20songs');
    expect(googleFor('  ')).toBe(GOOGLE_HOME);
    expect(googleFor('naatu naatu', { videos: true })).toBe('https://www.google.com/search?igu=1&tbm=vid&q=naatu%20naatu');
    expect(youtubeFor('pushpa 2 & co')).toBe('https://www.youtube.com/results?search_query=pushpa%202%20%26%20co');
    expect(youtubeFor('')).toBe('https://www.youtube.com/');
  });
});

describe('the songs picked', () => {
  it('takes a pasted YouTube link, newest first and once each', () => {
    let { picks, pick } = addPick([], 'https://youtu.be/7GrxUtMTMcg', 1);
    expect(pick).toEqual({ kind: 'video', id: '7GrxUtMTMcg' });
    ({ picks } = addPick(picks, 'https://www.youtube.com/watch?v=sF0UG1mP3Es&t=4', 2));
    ({ picks } = addPick(picks, '7GrxUtMTMcg', 3));
    expect(picks.map((p) => p.id)).toEqual(['7GrxUtMTMcg', 'sF0UG1mP3Es']);
    expect(picks[0].at).toBe(3);
  });
  it('turns away what isn’t a video, and keeps no more than its most', () => {
    expect(addPick([], 'not a link at all').pick).toBeNull();
    expect(addPick([], 'https://example.com/watch?v=7GrxUtMTMcg').pick).toBeNull();
    let picks = [];
    for (let i = 0; i < MAX + 5; i++) picks = addPick(picks, `id${String(i).padStart(9, '0')}`, i).picks;
    expect(picks).toHaveLength(MAX);
    expect(picks[0].id).toBe(`id${String(MAX + 4).padStart(9, '0')}`);
  });
  it('takes a playlist or an album, but not a mix made for one viewer', () => {
    expect(pickOf('https://www.youtube.com/playlist?list=PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG')).toEqual({ kind: 'list', id: 'PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG' });
    expect(pickOf('music.youtube.com/playlist?list=OLAK5uy_kAbCdEfGhIjKlMnOpQrStUvWxYz0123')).toEqual({ kind: 'list', id: 'OLAK5uy_kAbCdEfGhIjKlMnOpQrStUvWxYz0123' });
    expect(pickOf('https://www.youtube.com/watch?v=7GrxUtMTMcg&list=PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG')).toEqual({ kind: 'video', id: '7GrxUtMTMcg' });
    expect(pickOf('https://www.youtube.com/playlist?list=RDCLAK5uy_mix0000000')).toBeNull();
    expect(pickOf('https://evil.example/playlist?list=PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG')).toBeNull();
  });
  it('drops one', () => {
    expect(dropPick([{ id: 'a', at: 1 }, { id: 'b', at: 2 }], 'a')).toEqual([{ id: 'b', at: 2 }]);
  });
  it('keeps them in the browser, and reads back only good ones', () => {
    const s = store();
    writePicks(s, [{ kind: 'video', id: '7GrxUtMTMcg', at: 5 }]);
    expect(readPicks(s)).toEqual([{ kind: 'video', id: '7GrxUtMTMcg', at: 5 }]);
    expect(readPicks(store({ [KEY]: '[{"id":"<script>","at":1},{"id":"sF0UG1mP3Es","at":2},null]' }))).toEqual([{ kind: 'video', id: 'sF0UG1mP3Es', at: 2 }]);
    expect(readPicks(store({ [KEY]: '{oops' }))).toEqual([]);
    expect(readPicks(store({ [KEY]: '[{"kind":"list","id":"PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG","at":3}]' }))).toEqual([{ kind: 'list', id: 'PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG', at: 3 }]);
    expect(readPicks(null)).toEqual([]);
  });
});

describe('YouTube’s search inside the finder', () => {
  it('asks for videos that may be embedded, with the site’s key', () => {
    const url = new URL(searchUrl(' pushpa songs ', 'KEY123'));
    expect(url.origin + url.pathname).toBe('https://www.googleapis.com/youtube/v3/search');
    expect(url.searchParams.get('q')).toBe('pushpa songs');
    expect(url.searchParams.get('key')).toBe('KEY123');
    expect(url.searchParams.get('videoEmbeddable')).toBe('true');
  });
  it('reads its answer as picks, and leaves out what isn’t one', () => {
    const json = {
      items: [
        { id: { kind: 'youtube#video', videoId: '7GrxUtMTMcg' }, snippet: { title: 'A song', channelTitle: 'A label', thumbnails: { medium: { url: 'https://i.ytimg.com/x.jpg' } } } },
        { id: { kind: 'youtube#playlist', playlistId: 'PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG' }, snippet: { title: 'A list' } },
        { id: { kind: 'youtube#video', videoId: 'nope' } },
        null,
      ],
    };
    expect(resultsOf(json)).toEqual([
      { kind: 'video', id: '7GrxUtMTMcg', title: 'A song', by: 'A label', thumb: 'https://i.ytimg.com/x.jpg' },
      { kind: 'list', id: 'PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG', title: 'A list', by: '', thumb: null },
    ]);
    expect(resultsOf(null)).toEqual([]);
  });
});

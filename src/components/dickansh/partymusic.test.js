import { describe, expect, it } from 'vitest';
import { SAI, SPEECH, embedSai, songOf } from './partymusic';

describe('Sai’s playlist', () => {
  it('is the songs found on YouTube, in the playlist’s order, each an id', () => {
    expect(SAI.tracks.length).toBeGreaterThan(80);
    for (const t of SAI.tracks) expect(t.id).toMatch(/^[\w-]{11}$/);
    expect(new Set(SAI.tracks.map((t) => t.id)).size).toBe(SAI.tracks.length);
    expect(SAI.tracks[0].title).toMatch(/Aaya Sher/);
  });

  it('plays in YouTube’s own player from a song, the rest after it and round again', () => {
    const url = new URL(embedSai({ origin: 'https://example.com', from: 2 }));
    const ids = SAI.tracks.map((t) => t.id);
    expect(url.pathname).toBe(`/embed/${ids[2]}`);
    const list = url.searchParams.get('playlist').split(',');
    expect(list[0]).toBe(ids[3]);
    expect(list.at(-1)).toBe(ids[1]);
    expect(list).toHaveLength(ids.length - 1);
    expect(url.searchParams.get('enablejsapi')).toBe('1');
    expect(url.searchParams.get('autoplay')).toBe('1');
  });

  it('knows the song playing from the player’s word, its place in the list, or the last it knew', () => {
    const ids = SAI.tracks.map((t) => t.id);
    expect(songOf({ video: ids[5] }, null, 0)).toBe(ids[5]);
    expect(songOf({ index: 1 }, null, 2)).toBe(ids[3]);
    expect(songOf({}, ids[7], 0)).toBe(ids[7]);
  });
});

describe('his speech', () => {
  it('comes in a while after the music starts, over it, and again later', () => {
    expect(SPEECH.id).toMatch(/^[\w-]{11}$/);
    expect(SPEECH.after).toBeGreaterThan(60);
    expect(SPEECH.again).toBeGreaterThan(SPEECH.after);
    expect(SPEECH.duck).toBeLessThan(100);
  });
});

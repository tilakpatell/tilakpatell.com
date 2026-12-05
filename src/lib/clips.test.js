import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CLIPS, filmSrc, wordsOf } from './clips';
import { voiceOf } from './voiced';

const at = (path) => new URL(`../../public${path}`, import.meta.url);

describe('the recorded clips', () => {
  it('each have their file under public/', () => {
    // a missing one is served as the site's HTML page, and decodeAudioData throws on it
    const clips = Object.entries(CLIPS);
    expect(clips.length).toBeGreaterThan(0);
    for (const [id, clip] of clips) {
      expect(clip.src, id).toMatch(/^\/audio\/.+\.mp3$/);
      expect(existsSync(at(clip.src)), `${id}: ${clip.src}`).toBe(true);
    }
  });
});

describe('the films’ own lines', () => {
  it('are found by their words, whatever the punctuation, quotes or apostrophes', () => {
    expect(wordsOf('“Fly, you fools.”')).toBe(wordsOf('Fly, you fools!'));
    expect(wordsOf('I’m going on an adventure!')).toBe('im going on an adventure');
    expect(filmSrc('gandalf', 'Fly, you fools.')).toBe('/audio/clips/fly-you-fools.mp3');
    expect(filmSrc('pippin', 'Great! Where are we going?')).toBe('/audio/clips/where-are-we-going.mp3');
  });
  it('are only the speaker’s, and only those words', () => {
    expect(filmSrc('pippin', 'Fly, you fools!')).toBeNull();
    expect(filmSrc('gandalf', 'Fly, you fools, and hurry.')).toBeNull();
    expect(filmSrc(null, 'Fly, you fools!')).toBeNull();
    expect(filmSrc('gandalf', undefined)).toBeNull();
  });
  it('each name a voice the site knows, and no two have one voice say the same words', () => {
    const seen = new Map();
    for (const [id, clip] of Object.entries(CLIPS).filter(([, c]) => c.voice)) {
      expect(voiceOf(clip.voice), id).toBe(clip.voice); // the voice, not a stand-in (aragorn, not strider)
      expect(clip.line, id).toBeTruthy();
      const key = `${clip.voice}|${wordsOf(clip.line)}`;
      expect(seen.get(key), `${id} says what ${seen.get(key)} says`).toBeUndefined();
      seen.set(key, id);
    }
    expect(seen.size).toBeGreaterThan(20);
  });
});

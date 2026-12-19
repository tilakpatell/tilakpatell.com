import { describe, expect, it } from 'vitest';
import { voiceOf } from '../../lib/voiced';
import { VOICED as REMEMBER } from './rules/remember';
import { VOICELINES, hogwartsVoice } from './voicelines';

describe('Hogwarts’s voice lines', () => {
  it('resolve speakers from ids and display names, and keep non-spoken bubbles silent', () => {
    expect(hogwartsVoice('snape', 'Professor Snape')).toBe('snape');
    expect(hogwartsVoice('head-gryffindor', 'Professor McGonagall')).toBe('mcgonagall');
    expect(hogwartsVoice(null, 'Peeves')).toBe('peeves');
    expect(hogwartsVoice(null, 'Malfoy')).toBe('malfoy');
    expect(hogwartsVoice(null, 'Lee Jordan')).toBe('leejordan');
    expect(hogwartsVoice('portrait:cadogan', 'Sir Cadogan')).toBe('cadogan');
    expect(hogwartsVoice('portrait:quill', 'Hesper Quill, librarian')).toBe('portraitgent');
    expect(hogwartsVoice('baron', 'The Bloody Baron')).toBeNull();
    expect(hogwartsVoice('stars', 'Orion')).toBeNull();
    expect(hogwartsVoice('book', 'Moste Potente Potions')).toBeNull();
    expect(hogwartsVoice('portrait:spaniel', 'Lord Bertram’s spaniel')).toBeNull();
    expect(hogwartsVoice(null, 'Lumos · in your spellbook')).toBeNull();
  });

  it('export Malfoy’s callbacks alongside the castle’s cast with canonical voice ids and no narration', () => {
    for (const row of REMEMBER) expect(VOICELINES).toContainEqual(row);
    const seen = new Set();
    for (const l of VOICELINES) {
      expect(voiceOf(l.who), l.text).toBe(l.who);
      expect(l.who).not.toBe('harry'); // Bree’s gatekeeper is harry; Hogwarts never collides with it
      expect(l.who).not.toBe('quill'); // Home’s archivist is quill
      const key = `${l.who}|${l.text}`;
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
    }
    expect(VOICELINES.length).toBeGreaterThan(180);
  });
});

import { describe, expect, it } from 'vitest';
import { musicBank, musicKey } from './padNotes';

describe('music controller notes', () => {
  it('covers every fret, bowl, harmonium note and tabla stroke in bounded groups', () => {
    for (const [id, last] of [['sitar', ']'], ['jaltarang', ']'], ['harmonium', 'i'], ['tabla', 'f']]) {
      let bank = 0;
      while (musicBank(id, bank, 1) !== bank) bank = musicBank(id, bank, 1);
      expect(['a', 'x', 'y'].map((button) => musicKey(id, bank, button))).toContain(last);
      expect(musicBank(id, 0, -1)).toBe(0);
      expect(musicKey(id, 0, 'b')).toBe('');
    }
  });
});

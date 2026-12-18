import { describe, expect, it } from 'vitest';
import { LINES, VIEWS, budget } from './calm.mjs';

const fine = { cover: 0.004, words: 4, caps: 1, sizes: 2, colours: 2, panels: 0, controls: 2, leastHit: 44 };

describe('the calm surface’s budget (§3.11)', () => {
  it('has a line for every screen but the board of parts', () => {
    expect(VIEWS.filter((v) => !LINES[v])).toEqual(['parts']);
    expect(() => budget('menu', fine)).toThrow(/no calm view/);
  });

  it('holds the calm screen at rest to 1.5%, six words and the way out’s one cap, with no panel', () => {
    expect(budget('rest', fine)).toEqual([]);
    expect(budget('rest', { ...fine, cover: 0.02, words: 7, caps: 2, panels: 1 })).toEqual(['panels 1 > 0', 'cover 0.02 > 0.015', 'words 7 > 6', 'caps 2 > 1']);
  });

  it('adds a prompt’s 7 words and 2 caps, and lets a lesson wear two caps with the way out’s given way', () => {
    expect(LINES.prompt).toEqual({ cover: 0.025, words: 13, caps: 3 });
    expect(LINES.lesson.caps).toBe(2);
    expect(LINES.worst.cover).toBe(0.03);
  });

  it('holds two sizes and four colour roles everywhere', () => {
    expect(budget('wheel', { ...fine, sizes: 3, colours: 5 })).toEqual(['sizes 3 > 2', 'colour roles 5 > 4']);
  });

  it('by touch: no cap, at most 8 controls, every hit 44 px or more; a tablet is not held to 1920’s cover', () => {
    expect(budget('worst', { ...fine, cover: 0.05, caps: 0 }, { touch: true, wide: false })).toEqual([]);
    expect(budget('worst', { ...fine, caps: 1, controls: 9, leastHit: 40 }, { touch: true })).toEqual(['caps by touch 1 > 0', 'controls on the picture 9 > 8', 'least hit 40 < 44']);
  });
});

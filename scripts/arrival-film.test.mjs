import { describe, expect, it } from 'vitest';
import { BLEND, framesOf, todoOf } from './arrival-film.mjs';

const film = { from: 2.75, seconds: 12 };

describe('the arrival films’ frames', () => {
  it('keeps the frames before the cloud’s whitest and the cross-fade’s, and draws the world’s from there', () => {
    expect(framesOf(film)).toEqual({ first: 66, n: 288, kept: 66 + BLEND });
  });

  it('draws what is not drawn yet, within a range, every nth', () => {
    const at = framesOf(film);
    expect(todoOf(at)).toHaveLength(288 - 66);
    expect(todoOf(at, { has: (i) => i < 100 })[0]).toBe(100);
    expect(todoOf(at, { frames: '60-70' })).toEqual([66, 67, 68, 69, 70]);
    expect(todoOf(at, { frames: '66-287', every: 100 })).toEqual([66, 166, 266]);
  });
});

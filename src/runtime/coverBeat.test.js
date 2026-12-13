import { describe, expect, it } from 'vitest';
import { COVER_EVERY, createCoverBeat } from './coverBeat';

describe('a covered world’s beat (coverBeat)', () => {
  it('draws every beat while nothing hides the page', () => {
    const beat = createCoverBeat();
    for (let i = 0; i < 10; i++) expect(beat.draw(false, 0.016)).toBeCloseTo(0.016);
  });

  it('draws one beat in four under a whole cover, the first of them at once', () => {
    const beat = createCoverBeat();
    const drawn = Array.from({ length: 12 }, () => beat.draw(true, 0.016) !== null);
    expect(COVER_EVERY).toBe(4);
    expect(drawn).toEqual([true, false, false, false, true, false, false, false, true, false, false, false]);
  });

  it('gives a draw the time since the last one drawn', () => {
    const beat = createCoverBeat();
    beat.draw(true, 0.016);
    beat.draw(true, 0.016);
    beat.draw(true, 0.016);
    beat.draw(true, 0.016);
    expect(beat.draw(true, 0.016)).toBeCloseTo(0.064);
  });

  it('draws the first beat after the cover starts to lift, whatever the count', () => {
    const beat = createCoverBeat();
    beat.draw(true, 0.016);
    beat.draw(true, 0.016);
    expect(beat.draw(false, 0.016)).toBeCloseTo(0.032);
    // (a cover again starts its count again: its first beat drawn)
    expect(beat.draw(true, 0.016)).not.toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { END, WHY, endWords, whyWords } from './words';

describe('the station’s words', () => {
  it('say each of the end’s refusals', () => {
    expect(whyWords('lost')).toBe(WHY.lost);
    expect(whyWords('ended')).toBe(WHY.ended);
  });

  it('say how the engagement ended, and why', () => {
    expect(endWords(null)).toBe('');
    expect(endWords({ how: 'won', why: 'struck' })).toBe(`${END.won}: the last of them struck`);
    expect(endWords({ how: 'lost', why: 'sections' })).toBe(`${END.lost}: the hull has broken`);
    expect(endWords({ how: 'broken-off', why: 'range' })).toBe(`${END['broken-off']}: out of their range`);
  });
});

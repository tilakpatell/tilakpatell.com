import { describe, expect, it } from 'vitest';
import { LEGEND_MAX, legendFor } from './legend.js';

describe('the legend for a hand (§4.4)', () => {
  const acts = [
    { verb: 'confirm', words: 'Select', cap: 'Enter' },
    { verb: 'other', words: 'Reset', cap: 'R' },
    { verb: 'back', words: 'Back', cap: 'Esc' },
    { verb: 'last', words: 'Last tab', cap: 'Q' },
    { verb: 'next', words: 'Next tab', cap: 'T' },
  ];

  it('puts Back first and keeps at most four acts', () => {
    const l = legendFor({ acts, hand: 'keys' });
    expect(LEGEND_MAX).toBe(4);
    expect(l.acts.map((a) => a.verb)).toEqual(['back', 'confirm', 'other', 'last']);
  });

  it('draws nothing by touch: one Back stands at the sheet’s head instead (A16)', () => {
    expect(legendFor({ acts, hand: 'touch', live: true })).toEqual({ acts: [], live: false, back: 'head' });
  });

  it('leaves out an act the hand has no cap for', () => {
    const l = legendFor({ acts: [{ verb: 'back', words: 'Back', cap: 'B' }, { verb: 'other', words: 'Reset', cap: null }], hand: 'letters' });
    expect(l.acts.map((a) => a.verb)).toEqual(['back']);
  });

  it('says “Live” only while the world goes on (A12)', () => {
    expect(legendFor({ acts, hand: 'keys', live: true }).live).toBe(true);
    expect(legendFor({ acts, hand: 'keys' }).live).toBe(false);
    expect(legendFor({ acts, hand: 'keys' }).back).toBe('legend');
  });
});

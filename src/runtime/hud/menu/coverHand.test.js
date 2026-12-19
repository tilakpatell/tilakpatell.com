import { describe, expect, it } from 'vitest';
import { coverCaps, coverLegend, handFor } from './coverHand.js';

describe('coverHand', () => {
  it('resolves the active hand from pad, touch and controller family', () => {
    expect(handFor({})).toBe('keys');
    expect(handFor({ touch: true })).toBe('touch');
    expect(handFor({ pad: true, family: 'xbox' })).toBe('letters');
    expect(handFor({ pad: true, family: 'playstation' })).toBe('shapes');
    expect(handFor({ pad: true, family: 'generic' })).toBe('diamond');
    // a connected controller in use overrides a coarse pointer
    expect(handFor({ pad: true, touch: true, family: 'xbox' })).toBe('letters');
  });

  it('builds caps for keys, Xbox, PlayStation, generic pads and null for touch', () => {
    expect(coverCaps('keys')).toEqual({
      back: { kind: 'text', text: 'Esc' },
      confirm: { kind: 'text', text: 'Enter' },
      last: { kind: 'text', text: 'Q' },
      next: { kind: 'text', text: 'T' },
      tabs: { kind: 'text', text: 'Q / T' },
    });
    expect(coverCaps('letters').last).toEqual({ kind: 'text', text: 'LB' });
    expect(coverCaps('letters').next).toEqual({ kind: 'text', text: 'RB' });
    expect(coverCaps('shapes').back).toEqual({ kind: 'shape', shape: 'circle' });
    expect(coverCaps('shapes').confirm).toEqual({ kind: 'shape', shape: 'cross' });
    expect(coverCaps('diamond').back).toEqual({ kind: 'place', place: 'e' });
    expect(coverCaps('diamond').confirm).toEqual({ kind: 'place', place: 's' });
    expect(coverCaps('touch')).toEqual({ back: null, confirm: null, last: null, next: null, tabs: null });
  });

  it('produces an adaptive legend with Back first, Live only while live, and head Back on touch', () => {
    const keys = coverLegend({ hand: 'keys', live: false, backWords: 'Back to flying' });
    expect(keys.back).toBe('legend');
    expect(keys.live).toBe(false);
    expect(keys.acts.map((a) => [a.verb, a.words])).toEqual([
      ['back', 'Back to flying'],
      ['confirm', 'Select'],
      ['tabs', 'Tabs'],
    ]);

    const live = coverLegend({ hand: 'letters', live: true });
    expect(live.live).toBe(true);
    expect(live.acts[0].cap).toEqual({ kind: 'text', text: 'B' });

    const touch = coverLegend({ hand: 'touch', live: true });
    expect(touch).toEqual({ acts: [], live: false, back: 'head' });
  });
});

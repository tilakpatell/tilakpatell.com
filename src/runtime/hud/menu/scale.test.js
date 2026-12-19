import { describe, expect, it } from 'vitest';
import { HAND_SCALE, isPad, scaleFor } from './scale.js';

describe('the HUD’s scale a hand starts at (A27)', () => {
  it('is 1.25 with a controller and 1 by keys and by touch', () => {
    expect(HAND_SCALE).toEqual({ pad: 1.25, keys: 1, touch: 1 });
    expect(scaleFor({ hand: 'letters' })).toBe(1.25);
    expect(scaleFor({ hand: 'shapes' })).toBe(1.25);
    expect(scaleFor({ hand: 'diamond' })).toBe(1.25);
    expect(scaleFor({ hand: 'keys' })).toBe(1);
    expect(scaleFor({ hand: 'touch' })).toBe(1);
    expect(isPad('keys')).toBe(false);
  });

  it('keeps the visitor’s own once changed', () => {
    expect(scaleFor({ hand: 'letters', kept: 1.1 })).toBe(1.1);
    expect(scaleFor({ hand: 'keys', kept: 1.5 })).toBe(1.5);
    expect(scaleFor({ hand: 'keys', kept: null })).toBe(1);
  });
});

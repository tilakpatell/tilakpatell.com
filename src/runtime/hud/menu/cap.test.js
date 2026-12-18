import { describe, expect, it } from 'vitest';
import { CAP_FAMILIES, capOf, capWidth } from './cap.js';

describe('the cap (§4.4)', () => {
  it('knows four families and none by touch', () => {
    expect(CAP_FAMILIES).toEqual(['keys', 'letters', 'shapes', 'diamond']);
    expect(capOf('Enter', 'touch')).toBe(null);
    expect(capOf(null, 'keys')).toBe(null);
  });

  it('draws a key and a letter as their legend, a shape as a shape and a place as a dot on a diamond', () => {
    expect(capOf('Esc', 'keys')).toEqual({ kind: 'text', text: 'Esc' });
    expect(capOf('LB', 'letters')).toEqual({ kind: 'text', text: 'LB' });
    expect(capOf('cross', 'shapes')).toEqual({ kind: 'shape', shape: 'cross' });
    expect(capOf('L1', 'shapes')).toEqual({ kind: 'text', text: 'L1' });
    expect(capOf('s', 'diamond')).toEqual({ kind: 'place', place: 's' });
    expect(capOf('R', 'diamond')).toEqual({ kind: 'text', text: 'R' });
  });

  it('is as wide as its legend and never under 20 u', () => {
    expect(capWidth({ kind: 'text', text: 'Q' })).toBe(20);
    expect(capWidth({ kind: 'text', text: 'Enter' })).toBe(45);
    expect(capWidth({ kind: 'shape', shape: 'cross' })).toBe(20);
  });
});

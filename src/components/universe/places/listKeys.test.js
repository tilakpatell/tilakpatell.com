import { describe, expect, it } from 'vitest';
import { nextFocus } from './listKeys';

describe('listKeys', () => {
  const a = { id: 'close' };
  const b = { id: 'row' };
  it('keeps Tab inside the open list (J12): from outside it goes in, at its end it comes round', () => {
    expect(nextFocus([a, b], null)).toBe(a);
    expect(nextFocus([a, b], { id: 'menu' })).toBe(a);
    expect(nextFocus([a, b], a)).toBe(b);
    expect(nextFocus([a, b], b)).toBe(a);
    expect(nextFocus([a], a)).toBe(a);
  });
  it('goes the other way with Shift', () => {
    expect(nextFocus([a, b], a, true)).toBe(b);
    expect(nextFocus([a, b], { id: 'menu' }, true)).toBe(b);
  });
  it('has nowhere to go in a list with no control', () => {
    expect(nextFocus([], a)).toBeNull();
  });
});

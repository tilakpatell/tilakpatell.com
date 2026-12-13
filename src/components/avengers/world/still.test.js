import { describe, expect, it } from 'vitest';
import { holdsStill } from './still';

describe('the compound under its menu', () => {
  it('holds still with the menu up and nobody else there', () => {
    expect(holdsStill({ menu: true, others: 0 })).toBe(true);
  });
  it('goes on while the menu is shut', () => {
    expect(holdsStill({ menu: false, others: 0 })).toBe(false);
  });
  it('goes on for the others while anyone else is there', () => {
    expect(holdsStill({ menu: true, others: 1 })).toBe(false);
    expect(holdsStill({ menu: true, others: 3 })).toBe(false);
  });
  it('takes a count it was never given as nobody', () => {
    expect(holdsStill({ menu: true })).toBe(true);
    expect(holdsStill({ menu: true, others: Number.NaN })).toBe(true);
    expect(holdsStill()).toBe(false);
  });
});

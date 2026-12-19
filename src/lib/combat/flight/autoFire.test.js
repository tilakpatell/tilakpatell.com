import { describe, expect, it } from 'vitest';
import { autoFireWants } from './autoFire';

describe('assisted fire', () => {
  const all = { on: true, locked: true, friend: false, inReach: true, hot: true };

  it('wants to fire only with the toggle on, a locked foe, in reach, and the sight hot', () => {
    expect(autoFireWants(all)).toBe(true);
  });

  it('does not when any one of them is missing', () => {
    expect(autoFireWants({ ...all, on: false })).toBe(false);
    expect(autoFireWants({ ...all, locked: false })).toBe(false);
    expect(autoFireWants({ ...all, friend: true })).toBe(false);
    expect(autoFireWants({ ...all, inReach: false })).toBe(false);
    expect(autoFireWants({ ...all, hot: false })).toBe(false);
  });

  it('is false for a call with nothing in it, and always a boolean', () => {
    expect(autoFireWants({})).toBe(false);
    expect(autoFireWants()).toBe(false);
    expect(autoFireWants({ ...all, locked: {} })).toBe(true);
  });
});

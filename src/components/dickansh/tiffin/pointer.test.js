import { describe, expect, it } from 'vitest';
import { matches, pointing } from './pointer';

describe('the first day’s pointer', () => {
  const guide = { wants: ['batter:', 'spread', 'take'], at: 0 };
  it('points at what the step wants, the first time at a station only', () => {
    expect(pointing({ first: true, guide, touched: new Set() })).toBe('batter:');
    expect(pointing({ first: false, guide, touched: new Set() })).toBeNull();
    expect(pointing({ first: true, guide: null, touched: new Set() })).toBeNull();
  });
  it('is gone once the hand has been on it, and comes for the next step', () => {
    expect(pointing({ first: true, guide, touched: new Set(['batter:']) })).toBeNull();
    expect(pointing({ first: true, guide: { ...guide, at: 1 }, touched: new Set(['batter:']) })).toBe('spread');
  });
  it('never points at the slot, which is in the HUD, not the scene', () => {
    expect(pointing({ first: true, guide: { wants: ['slot'], at: 0 }, touched: new Set() })).toBeNull();
  });
  it('knows the hand is on a kind of thing by its id’s start', () => {
    expect(matches('batter:', 'batter:rice')).toBe(true);
    expect(matches('batter:', 'spread')).toBe(false);
    expect(matches('spread', 'spread')).toBe(true);
    expect(matches('work', 'work')).toBe(true);
    expect(matches('take', null)).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { SWING, createDuelSound, swingShare } from './duelSound';

describe('the duel’s sound', () => {
  it('swings by the tip’s speed, all of it at SWING.full', () => {
    expect(swingShare(0)).toBe(0);
    expect(swingShare(SWING.full / 2)).toBeCloseTo(0.5);
    expect(swingShare(SWING.full * 3)).toBe(1);
    expect(swingShare(-1)).toBe(0);
  });

  it('is quiet where there is no Web Audio', () => {
    expect(createDuelSound()).toBeNull();
  });
});

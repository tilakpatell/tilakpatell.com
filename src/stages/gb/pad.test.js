import { describe, expect, it } from 'vitest';
import { createGameBoyPad, gameBoyButtons } from './pad';

describe('Game Boy controller', () => {
  it('maps both sticks and the standard buttons to the handheld', () => {
    expect(gameBoyButtons({ ly: -1, lx: 0.8, a: true, b: true, start: true, back: true })).toEqual({ up: true, down: false, left: false, right: true, a: true, b: true, start: true, select: true });
    expect(gameBoyButtons({ down: true, left: true, lx: 0.2, ly: -0.2 })).toMatchObject({ down: true, left: true, up: false, right: false });
  });

  it('waits for held controls to be released on focus and after a dialog', () => {
    const sample = createGameBoyPad();
    const held = { a: true, lx: 1 };
    expect(sample(held, true)).toMatchObject({ a: false, right: false });
    expect(sample(held, true)).toMatchObject({ a: false, right: false });
    sample({}, true);
    expect(sample(held, true)).toMatchObject({ a: true, right: true });
    expect(sample(held, false)).toMatchObject({ a: false, right: false });
    expect(sample(held, true)).toMatchObject({ a: false, right: false });
    sample({}, true);
    expect(sample(held, true)).toMatchObject({ a: true, right: true });
  });

  it('releases all game controls on disconnect', () => {
    const sample = createGameBoyPad();
    sample({}, true);
    expect(sample({ a: true }, true).a).toBe(true);
    expect(sample(null, true)).toEqual(gameBoyButtons(null));
  });
});

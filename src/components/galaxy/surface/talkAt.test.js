import { describe, expect, it } from 'vitest';
import { EDGE, spotOf, talkFor } from './talkAt';

describe('where who’s talking stands on the screen', () => {
  it('puts the middle of the view at the middle of the canvas, up at the top', () => {
    expect(spotOf({ x: 0, y: 0, z: 0.5 }, 800, 600)).toEqual({ x: 400, y: 300 });
    expect(spotOf({ x: -1, y: 1, z: 0.5 }, 800, 600)).toEqual({ x: 0, y: 0 });
    expect(spotOf({ x: 1, y: -1, z: 0.5 }, 800, 600)).toEqual({ x: 800, y: 600 });
  });
  it('is nowhere behind the camera or off the screen', () => {
    expect(spotOf({ x: 0, y: 0, z: 1.2 }, 800, 600)).toBeNull();
    expect(spotOf({ x: EDGE + 0.01, y: 0, z: 0.5 }, 800, 600)).toBeNull();
    expect(spotOf({ x: 0, y: -EDGE - 0.01, z: 0.5 }, 800, 600)).toBeNull();
    expect(spotOf(null, 800, 600)).toBeNull();
    expect(spotOf({ x: 0, y: 0, z: NaN }, 800, 600)).toBeNull();
  });
  it('keeps a line up longer the longer it is', () => {
    expect(talkFor('')).toBe(3.5);
    expect(talkFor('RAAARGH.')).toBeGreaterThan(talkFor('Hm.'));
  });
});

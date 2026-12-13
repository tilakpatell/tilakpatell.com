import { describe, expect, it } from 'vitest';
import { createRest } from './rest';

describe('the world at rest under a panel (rest.js)', () => {
  it('draws the first held frame, then none while nothing it shows changes', () => {
    const rest = createRest();
    const key = ['street', 1, 2, 0.5];
    expect(rest.still(true, key)).toBe(false);
    rest.drawn(key);
    expect(rest.still(true, key)).toBe(true);
    expect(rest.still(true, ['street', 1, 2, 0.5])).toBe(true);
  });

  it('never rests a world that is not held, and draws anew on the next hold', () => {
    const rest = createRest();
    const key = ['street', 1];
    rest.drawn(key);
    expect(rest.still(false, key)).toBe(false);
    // (the hold let go and taken again: its first frame is drawn)
    expect(rest.still(true, key)).toBe(false);
  });

  it('draws when anything in the key differs: the area, the size, the look', () => {
    const rest = createRest();
    const look = {};
    rest.drawn(['street', 1280, 800, look]);
    expect(rest.still(true, ['garage', 1280, 800, look])).toBe(false);
    rest.drawn(['street', 1280, 800, look]);
    expect(rest.still(true, ['street', 1024, 800, look])).toBe(false);
    rest.drawn(['street', 1280, 800, look]);
    expect(rest.still(true, ['street', 1280, 800, {}])).toBe(false);
    rest.drawn(['street', 1280, 800, look]);
    expect(rest.still(true, ['street', 1280, 800, look, 1])).toBe(false);
  });

  it('keeps its own copy of the key, so a caller may fill one array every frame', () => {
    const rest = createRest();
    const key = ['street', 1];
    rest.drawn(key);
    key[1] = 2;
    expect(rest.still(true, key)).toBe(false);
  });

  it('draws once more after a touch (a look put on, an effect asked for)', () => {
    const rest = createRest();
    const key = ['street'];
    rest.drawn(key);
    rest.touch();
    expect(rest.still(true, key)).toBe(false);
    rest.drawn(key);
    expect(rest.still(true, key)).toBe(true);
  });

  it('a frame that could not be drawn is asked for again', () => {
    const rest = createRest();
    const key = ['street'];
    rest.drawn(key);
    rest.missed();
    expect(rest.still(true, key)).toBe(false);
  });

  it('NaN in a key is the same as itself (a camera with no pitch yet)', () => {
    const rest = createRest();
    rest.drawn([NaN, undefined, null]);
    expect(rest.still(true, [NaN, undefined, null])).toBe(true);
  });
});

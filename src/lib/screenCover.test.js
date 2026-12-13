import { describe, expect, it } from 'vitest';
import { screenCovered, setScreenCover } from './screenCover';

describe('the page covered', () => {
  it('is covered while any owner says so, and clear once each has let go', () => {
    const a = {};
    const b = {};
    expect(screenCovered()).toBe(false);
    setScreenCover(a, true);
    setScreenCover(b, true);
    setScreenCover(a, true);
    setScreenCover(a, false);
    expect(screenCovered()).toBe(true);
    setScreenCover(b, false);
    expect(screenCovered()).toBe(false);
    setScreenCover(b, false);
    expect(screenCovered()).toBe(false);
  });
});

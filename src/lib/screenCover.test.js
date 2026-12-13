import { describe, expect, it } from 'vitest';
import { screenCovered, screenOpaque, setScreenCover, setScreenOpaque } from './screenCover';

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

  it('is hidden whole only while an owner says so, apart from being covered', () => {
    const a = {};
    const b = {};
    setScreenCover(a, true);
    expect(screenOpaque()).toBe(false);
    setScreenOpaque(a, true);
    setScreenOpaque(b, true);
    setScreenOpaque(a, false);
    expect(screenOpaque()).toBe(true);
    setScreenOpaque(b, false);
    expect(screenOpaque()).toBe(false);
    expect(screenCovered()).toBe(true);
    setScreenCover(a, false);
  });
});

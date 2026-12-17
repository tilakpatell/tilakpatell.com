import { describe, expect, it } from 'vitest';
import { createSaturnPhoto, stripRow } from './ringSaturnPhoto';

describe("Saturn's photoreal ring from its loaded strips", () => {
  it('reads nothing it cannot: no image, or no document to draw it in', () => {
    expect(stripRow(null, 4)).toBe(null);
    expect(stripRow({ width: 0 }, 3)).toBe(null);
    expect(createSaturnPhoto({ inner: 1, outer: 2, radius: 0.8, colour: null, light: null })).toBe(null);
  });
});

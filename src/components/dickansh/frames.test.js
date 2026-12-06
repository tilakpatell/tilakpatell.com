import { describe, expect, it } from 'vitest';
import { pictureFrame } from './frames';

const triangles = (geo) => (geo.index ? geo.index.count : geo.attributes.position.count) / 3;

describe('a still’s frame', () => {
  it('is a handful of quads on the lowest tier', () => {
    expect(triangles(pictureFrame(9, 5.0625, { low: true }))).toBeLessThan(100);
  });
  it('keeps its moulding everywhere else, many times the low one', () => {
    expect(triangles(pictureFrame(9, 5.0625))).toBeGreaterThan(10 * triangles(pictureFrame(9, 5.0625, { low: true })));
  });
  it('has its gilt and its board as two groups, either way (the ring’s two materials)', () => {
    for (const low of [false, true]) expect(new Set(pictureFrame(9, 5.0625, { low }).groups.map((g) => g.materialIndex))).toEqual(new Set([0, 1]));
  });
  it('frames the picture: wider and taller than it, every way', () => {
    for (const low of [false, true]) {
      const geo = pictureFrame(9, 5.0625, { low });
      geo.computeBoundingBox();
      expect(geo.boundingBox.max.x).toBeGreaterThan(4.5);
      expect(geo.boundingBox.min.y).toBeLessThan(-2.53);
    }
  });
});

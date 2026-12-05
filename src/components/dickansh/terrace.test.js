import { describe, expect, it } from 'vitest';
import { floorDisc, nearOnly } from './terrace';

describe('a station’s own floor', () => {
  const geo = floorDisc({ radius: 6, metres: 1.5, shade: (x, z) => [Math.hypot(x, z) < 1 ? 0.5 : 1, 1, 1] });
  const pos = geo.attributes.position;

  it('is flat, faces up and reaches its edge', () => {
    let far = 0;
    for (let i = 0; i < pos.count; i++) {
      expect(pos.getY(i)).toBe(0);
      expect(geo.attributes.normal.getY(i)).toBeCloseTo(1, 6);
      far = Math.max(far, Math.hypot(pos.getX(i), pos.getZ(i)));
    }
    expect(far).toBeCloseTo(6, 6);
  });

  it('lays its picture by the metre, wherever the corner is', () => {
    for (let i = 0; i < pos.count; i++) {
      expect(geo.attributes.uv.getX(i)).toBeCloseTo(pos.getX(i) / 1.5, 6);
      expect(geo.attributes.uv.getY(i)).toBeCloseTo(pos.getZ(i) / 1.5, 6);
    }
  });

  it('colours its wear into each corner', () => {
    for (let i = 0; i < pos.count; i++) expect(geo.attributes.color.getX(i)).toBe(Math.hypot(pos.getX(i), pos.getZ(i)) < 1 ? 0.5 : 1);
  });
});

describe('a station’s small things', () => {
  it('are drawn from near and left out from far off', () => {
    const near = nearOnly(40);
    expect(near.holder.levels.map((l) => l.distance)).toEqual([0, 40]);
    expect(near.holder.levels[0].object).toBe(near);
    expect(near.holder.levels[1].object.children).toHaveLength(0);
  });
});

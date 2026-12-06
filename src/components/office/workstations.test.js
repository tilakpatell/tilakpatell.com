import { describe, expect, it } from 'vitest';
import { counterSection, upholstery } from './workstations';

describe('the upholstered office chair', () => {
  it.each(['seat', 'back'])('has a closed, smoothly shaded %s cushion within the original footprint', (part) => {
    const geometry = upholstery(part);
    geometry.computeBoundingBox();
    expect(geometry.boundingBox.max.x).toBeCloseTo(part === 'seat' ? 0.25 : 0.23, 2);
    const { position, normal } = geometry.attributes;
    const edges = new Map();
    const indices = geometry.index.array;
    for (let i = 0; i < indices.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        const a = indices[i + j];
        const b = indices[i + (j + 1) % 3];
        const key = a < b ? `${a}/${b}` : `${b}/${a}`;
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    }
    expect([...edges.values()].every(count => count === 2)).toBe(true);
    expect(indices.length / 3).toBeLessThan(600);
    for (let i = 0; i < position.count; i++) expect(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i))).toBeCloseTo(1, 5);
    expect(normal.getZ(0)).toBeGreaterThan(0.9);
    expect(normal.getZ(position.count - 1)).toBeLessThan(-0.9);
  });
});

describe('the curved reception counter', () => {
  it('wraps the veneer by arc length at every angle as the front turns through 45 degrees', () => {
    const outer = 1.2;
    const g = counterSection(1.01, outer, 0.94, 0.5, 0.97, 0.001);
    const { position, normal, uv } = g.attributes;
    let checked = 0;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      const z = position.getZ(i);
      const radial = x * normal.getX(i) + z * normal.getZ(i);
      if (radial < outer * 0.99 || Math.abs(normal.getY(i)) > 0.001) continue;
      checked++;
      expect(uv.getX(i)).toBeCloseTo(outer * Math.atan2(x, z), 5);
      expect(uv.getY(i)).toBeCloseTo(position.getY(i), 5);
    }
    expect(checked).toBeGreaterThan(24);
  });
});

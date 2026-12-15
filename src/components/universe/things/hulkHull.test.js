import { describe, expect, it } from 'vitest';
import { HULK, buildHulk } from './hulkHull';
import { FINE } from '../../../lib/three/hull/build';

const box = (slots) => {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const s of Object.values(slots))
    for (let i = 0; i < s.position.length; i++) {
      lo[i % 3] = Math.min(lo[i % 3], s.position[i]);
      hi[i % 3] = Math.max(hi[i % 3], s.position[i]);
    }
  return { lo, hi, span: hi.map((v, i) => v - lo[i]) };
};

describe('a giant hulk built from the kit', () => {
  it('is two units long along z, as the shape it replaced, and far longer than it is wide', () => {
    const b = box(buildHulk().slots);
    expect(b.span[2]).toBeGreaterThan(1.9);
    expect(b.span[2]).toBeLessThan(2.15);
    expect(b.span[2]).toBeGreaterThan(b.span[0] * 5);
    expect(b.span[2]).toBeGreaterThan(b.span[1] * 5);
    // (about the point it is put at)
    expect(Math.abs(b.lo[2] + b.hi[2])).toBeLessThan(0.2);
  });

  it('is a ship at a ship’s scale: a deck a few of the plan’s units, many sections, lit and dark windows', () => {
    expect(HULK.sections).toBeGreaterThanOrEqual(6);
    expect(HULK.length / HULK.sections).toBeLessThan(60);
    const { slots } = buildHulk();
    expect(Object.keys(slots)).toEqual(expect.arrayContaining(['plating', 'worn', 'dark']));
  });

  it('is the same hulk by its seed, and the same hulk lighter on a level down, never a part short at the kit’s fine', () => {
    const a = buildHulk({ seed: 7 });
    expect(buildHulk({ seed: 7 }).triangles).toBe(a.triangles);
    const light = buildHulk({ seed: 7, detail: FINE });
    expect(light.triangles).toBeLessThanOrEqual(a.triangles);
    expect(Object.keys(light.slots).sort()).toEqual(Object.keys(a.slots).sort());
    box(light.slots).span.forEach((v, i) => expect(Math.abs(v - box(a.slots).span[i])).toBeLessThan(0.05));
  });
});

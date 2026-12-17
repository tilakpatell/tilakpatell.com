import { describe, expect, it } from 'vitest';
import { areas, pxPerMetre } from './texel.mjs';

describe('areas', () => {
  // a 10 m square in two triangles, its UVs 0…1
  const pos = [0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 0, 0, 10, 10, 0, 0, 10, 0];
  const uv = [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1];
  it('sums a mesh’s area in the world and in its UVs, a repeat counted', () => {
    const a = areas(pos, uv, null, [2, 2]);
    expect(a.world).toBeCloseTo(100);
    expect(a.uv).toBeCloseTo(4);
  });
  it('reads an indexed mesh', () => {
    const a = areas([0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10, 0], [0, 0, 1, 0, 1, 1, 0, 1], [0, 1, 2, 0, 2, 3], [1, 1]);
    expect(a.world).toBeCloseTo(100);
    expect(a.uv).toBeCloseTo(1);
  });
});

describe('pxPerMetre', () => {
  it('is a map’s pixels over the metres one repeat covers', () => {
    // one repeat over 10 m: a 1,024 map gives 102.4 pixels a metre
    expect(pxPerMetre(1024, { world: 100, uv: 1 })).toBeCloseTo(102.4);
    expect(pxPerMetre(1024, { world: 0, uv: 0 })).toBeNull();
  });
});

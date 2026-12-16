import { describe, expect, it } from 'vitest';
import { SAME_FLOOR, walkable } from './walk';

describe('where a walker may stand in a station', () => {
  const walk = [
    [0, 10, 0, 10],
    [10, 14, 4, 6],
  ];
  it('stands only in a room or a doorway’s rectangle', () => {
    expect(walkable(5, 5, 0, { walk })).toBe(true);
    expect(walkable(12, 5, 0, { walk })).toBe(true);
    expect(walkable(12, 8, 0, { walk })).toBe(false);
    expect(walkable(-1, 5, 0, { walk })).toBe(false);
  });
  it('not where the station cuts a shape out of a room', () => {
    const well = (x, z) => Math.hypot(x - 5, z - 5) > 2;
    expect(walkable(5, 5, 0, { walk, walkMask: well })).toBe(false);
    expect(walkable(8, 5, 0, { walk, walkMask: well })).toBe(true);
  });
  it('a block stops only a walker on its own floor', () => {
    const blocks = [[5, 0, 5, 1], [2, 4, 2, 1]];
    expect(walkable(5.5, 5, 0, { walk, blocks })).toBe(false);
    expect(walkable(5.5, 5, 4, { walk, blocks })).toBe(true);
    expect(walkable(2, 2, 0, { walk, blocks })).toBe(true);
    expect(walkable(2, 2, 4, { walk, blocks })).toBe(false);
    expect(walkable(2, 2, 4 - SAME_FLOOR + 0.01, { walk, blocks })).toBe(false);
    expect(walkable(2, 2, 4 - SAME_FLOOR - 0.01, { walk, blocks })).toBe(true);
  });
});

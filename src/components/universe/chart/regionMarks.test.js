import { describe, expect, it } from 'vitest';
import { AREA_COLOURS, RING, regionMarks } from './regionMarks';
import { liveMarks } from './marks';
import { generatedRegion } from '../../../lib/space/regions';
import { SECTOR } from '../../../lib/space/address';

describe('the Expanse’s regions on the chart', () => {
  it('wears the kinds’ colours it always did (they are the gas’s now, lib/space/gas.js)', () => {
    expect(AREA_COLOURS).toEqual({ deep: '#8a93b8', ice: '#bfe6ff', reef: '#c08cff', grave: '#b8a98a', cradle: '#ffd38a', haven: '#ff8a7a', forge: '#ffb45a' });
  });

  it('names the generated regions round the ship, each over its middle', () => {
    const ship = { x: 40 * SECTOR, y: 0, z: -20 * SECTOR };
    const marks = regionMarks(ship);
    expect(marks.length).toBe((2 * RING + 1) ** 2);
    for (const m of marks) {
      expect(m.kind).toBe('area');
      expect(m.pickable).toBe(false);
      const sx = Math.round(m.at[0] / SECTOR);
      const sz = Math.round(m.at[2] / SECTOR);
      expect(m.name).toBe(generatedRegion([sx, 0, sz]).name);
      expect(m.levels).toEqual(['neighbourhood', 'universe']);
    }
    expect(new Set(marks.map((m) => m.id)).size).toBe(marks.length);
  });

  it('leaves the Core and the neighbourhoods to their own names', () => {
    const marks = regionMarks({ x: 0, y: 0, z: 0 });
    expect(marks.length).toBeLessThan((2 * RING + 1) ** 2);
    for (const m of marks) expect(m.id.startsWith('area:R:')).toBe(true);
    expect(regionMarks(null)).toEqual([]);
  });

  it('comes in with the live marks, under the neighbourhoods’ and the hand-made places’ priority', () => {
    const live = liveMarks({ ship: { x: 40 * SECTOR, y: 0, z: -20 * SECTOR } });
    const areas = live.filter((m) => m.kind === 'area');
    expect(areas.length).toBe((2 * RING + 1) ** 2);
    for (const m of areas) expect(m.priority).toBeLessThan(80);
  });
});

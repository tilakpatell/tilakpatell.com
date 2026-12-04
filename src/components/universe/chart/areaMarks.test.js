import { describe, expect, it } from 'vitest';
import { SECTOR, sectorAt } from '../../../lib/space/address';
import { MAJOR, REGION_SIZE, generatedRegion, isMajor, regionBlock } from '../../../lib/space/regions';
import { neighbourhoodInSector } from '../neighbourhoods';
import { CAMERA } from './camera';
import { stageView } from './stage';
import { AREAS, AREA_COLOURS, areaMarks, areaSpan, areaView } from './areaMarks';
import { levelOf } from './projection';

const BLOCK = MAJOR.block * REGION_SIZE * SECTOR;
const view = (range, focus = [13 * SECTOR, 0, SECTOR]) => stageView({ focus, range });
const RANGES = [AREAS.from, 500000, 2e6, 1e7, CAMERA.reach];
const near = (v, marks, ranges) => marks.filter((m) => Math.max(Math.abs(m.at[0] - v.focus[0]), Math.abs(m.at[2] - v.focus[2])) <= ranges * v.range);

describe('the Expanse’s major areas on the chart', () => {
  it('wears the kinds’ colours it always did (they are the gas’s now, lib/space/gas.js)', () => {
    expect(AREA_COLOURS).toEqual({ deep: '#8a93b8', ice: '#bfe6ff', reef: '#c08cff', grave: '#b8a98a', cradle: '#ffd38a', haven: '#ff8a7a', forge: '#ffb45a' });
  });

  it('names each for what it is, where it is: a major area’s own name, at its middle', () => {
    for (const range of RANGES) {
      const marks = areaMarks(view(range));
      expect(marks.length, range).toBeGreaterThan(0);
      expect(new Set(marks.map((m) => m.id)).size).toBe(marks.length);
      for (const m of marks) {
        const sector = sectorAt(...m.at);
        const r = generatedRegion(sector);
        expect(m).toMatchObject({ id: `area:${r.id}`, kind: 'area', name: r.name, color: AREA_COLOURS[r.kind], pickable: false });
        expect(isMajor(...regionBlock(sector)), m.id).toBe(true);
        expect(m.at).toEqual([sector[0] * SECTOR, 0, sector[2] * SECTOR]); // (a sector's middle: a system to fly to)
        expect(sector.map((s) => ((s % REGION_SIZE) + REGION_SIZE) % REGION_SIZE)).toEqual([1, 0, 1]); // (its region's middle sector)
        expect(m.levels).not.toContain('system');
      }
    }
  });

  it('is only ever a few names across the stage, however far the chart pulls out', () => {
    for (const range of [...RANGES, 3e5, 7e5, 1.3e6, 4e6, 2.5e7]) {
      for (const focus of [[13 * SECTOR, 0, SECTOR], [-4000 * SECTOR, 0, 9000 * SECTOR], [0, 0, 0]]) {
        const v = view(range, focus);
        // (the stage's middle is AREAS.span ranges across: a lattice of at most `most` a side lies over it, and one more on its edge)
        expect(near(v, areaMarks(v), AREAS.span / 2).length, `${range} ${focus}`).toBeLessThanOrEqual((AREAS.most + 1) ** 2);
        expect(areaSpan(range) * BLOCK * AREAS.most).toBeGreaterThanOrEqual(AREAS.span * range);
      }
    }
  });

  it('names fewer the further out: one of each four, then one of each four of those', () => {
    expect(areaSpan(AREAS.from)).toBe(1);
    expect(RANGES.map(areaSpan)).toEqual([...RANGES.map(areaSpan)].sort((a, b) => a - b));
    for (const range of RANGES) expect(Math.log2(areaSpan(range)) % 1).toBe(0);
    expect(areaSpan(CAMERA.reach)).toBeGreaterThan(areaSpan(2e6));
    // (what's named from far off is named close in too: pull in on one and it's still there)
    const far = view(1e7);
    const [one] = near(far, areaMarks(far), 1);
    expect(one).toBeTruthy();
    for (const range of [4e6, 1e6, AREAS.from]) expect(areaMarks(view(range, one.at)).map((m) => m.id), range).toContain(one.id);
  });

  it('is the same areas wherever the chart is dragged', () => {
    for (const range of [5e5, 4e6]) {
      const a = view(range);
      const b = view(range, [a.focus[0] + 0.8 * range, 0, a.focus[2] - 0.6 * range]);
      const inA = new Map(areaMarks(a).map((m) => [m.id, m]));
      const inB = new Map(areaMarks(b).map((m) => [m.id, m]));
      for (const m of near(a, [...inA.values()], 2)) expect(inB.get(m.id), m.id).toEqual(m);
      for (const m of near(b, [...inB.values()], 2)) expect(inA.get(m.id), m.id).toEqual(m);
    }
  });

  it('centres an area on the current layer and opens it at star-system discovery range', () => {
    const from = { ...view(6e6, [13 * SECTOR, -2 * SECTOR, SECTOR]), pitch: 0, yaw: 0.4, follow: true };
    const [area] = areaMarks(from);
    const target = areaView(from, area.at);
    expect(target).toMatchObject({ focus: [area.at[0], from.focus[1], area.at[2]], pitch: 0, yaw: 0.4, follow: false });
    expect(levelOf(target.range)).toBe('neighbourhood');
    expect(areaMarks(target)).toEqual([]);
  });

  it('leaves the Core and the neighbourhoods their own names, and names none close in', () => {
    for (const range of RANGES) {
      for (const m of areaMarks(view(range, [0, 0, 0]))) {
        expect(m.id).not.toBe('area:R:0,0');
        expect(neighbourhoodInSector(sectorAt(...m.at)), m.id).toBeFalsy();
      }
    }
    for (const range of [800, 8000, 60000, AREAS.from - 1]) expect(areaMarks(view(range)), range).toEqual([]);
    for (const bad of [null, {}, { range: 1e6 }, { range: 1e6, focus: [NaN, 0, 0] }, { range: NaN, focus: [0, 0, 0] }]) expect(areaMarks(bad)).toEqual([]);
  });
});

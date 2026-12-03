import { describe, expect, it } from 'vitest';
import { REGION_SIZE, generatedRegion } from '../../../lib/space/regions';
import { SECTOR } from '../../../lib/space/address';
import { CAMERA } from './camera';
import { FAR, farRegionMarks, farStride } from './farRegions';
import { regionMarks } from './regionMarks';
import { stageView } from './stage';

describe('the Expanse’s regions, from far out', () => {
  it('names none close in: the ship’s own ring is all there is to see', () => {
    expect(farRegionMarks(stageView({ range: FAR.from - 1 }))).toEqual([]);
    expect(farRegionMarks(null)).toEqual([]);
    expect(farRegionMarks(stageView({ range: FAR.from })).length).toBeGreaterThan(0);
  });
  it('names the regions in sight on a lattice that coarsens as the chart pulls out, never a crowd', () => {
    let last = 0;
    for (const range of [900000, 3000000, 12000000, 48000000]) {
      const stride = farStride(range);
      expect(Math.log2(stride) % 1).toBe(0);
      expect(stride).toBeGreaterThanOrEqual(last);
      last = stride;
      const marks = farRegionMarks(stageView({ range }));
      expect(marks.length).toBeGreaterThan(20);
      expect(marks.length).toBeLessThanOrEqual(((2 * CAMERA.show * FAR.most) / FAR.span + 2) ** 2);
      expect(new Set(marks.map((m) => m.id)).size).toBe(marks.length);
      for (const m of marks) {
        expect(m).toMatchObject({ kind: 'area', pickable: false, levels: ['universe'] });
        expect(m.reach).toBe((stride * REGION_SIZE * SECTOR) / 2); // (washed as wide as the stretch it stands for)
        expect(Math.hypot(m.at[0], m.at[2])).toBeLessThanOrEqual(CAMERA.show * range * Math.SQRT2 + REGION_SIZE * SECTOR);
      }
    }
    expect(farStride(48000000)).toBeGreaterThan(farStride(900000));
  });
  it('names each as the region is named everywhere else, and is the same every time', () => {
    const view = stageView({ focus: [5000000, 0, -2000000], range: 6000000 });
    const marks = farRegionMarks(view);
    expect(farRegionMarks(view)).toEqual(marks);
    for (const m of marks.slice(0, 12)) {
      const sector = [Math.round(m.at[0] / SECTOR), 0, Math.round(m.at[2] / SECTOR)];
      const r = generatedRegion(sector);
      expect(m.id).toBe(`area:${r.id}`);
      expect(m.name).toBe(r.name);
    }
    // the lattice is the world's: dragged a little, the same regions are named
    const dragged = new Set(farRegionMarks({ ...view, focus: [5000000 + 40000, 0, -2000000] }).map((m) => m.id));
    expect(marks.filter((m) => dragged.has(m.id)).length).toBeGreaterThan(marks.length * 0.9);
  });
  it('leaves out the Core’s own, and any the chart already has', () => {
    const view = stageView({ range: FAR.from });
    const marks = farRegionMarks(view);
    expect(marks.some((m) => m.id === 'area:R:0,0')).toBe(false);
    // (a ship out at region 4, 0: the ring round it and the lattice, every second region here, both have that one)
    const out = { x: 13 * SECTOR, y: 0, z: SECTOR };
    const near = regionMarks(out);
    const have = new Set(near.map((m) => m.id));
    const there = stageView({ focus: [out.x, 0, out.z], range: FAR.from });
    expect(farStride(FAR.from)).toBe(2);
    expect(farRegionMarks(there).some((m) => have.has(m.id))).toBe(true);
    expect(farRegionMarks(there, have).some((m) => have.has(m.id))).toBe(false);
  });
});

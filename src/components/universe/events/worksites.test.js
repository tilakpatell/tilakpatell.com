import { describe, expect, it } from 'vitest';
import { planWork, workPose } from './worksites';

const host = (what) => ({ id: 'E:2,1:w4', what, at: [90, -20, 300], reach: 45 });
const ship = { x: 90, y: 80, z: 610 };
const pose = (plan, t) => workPose(plan, t, { craft: [], target: [] });
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

describe('ships working at a landmark', () => {
  it('requires the right nearby landmark and room above it', () => {
    expect(planWork('salvage', ship, [host('station')], [])).toBeNull();
    expect(planWork('calibration', { ...ship, z: 40000 }, [host('station')], [])).toBeNull();
    expect(planWork('calibration', ship, [host('station')], [{ at: [90, 57, 300], r: 30 }])).toBeNull();
  });

  it('keeps a tug and its load moving together, twenty-four units apart', () => {
    const plan = planWork('salvage', ship, [host('derelict')], []);
    const a = pose(plan, 1);
    const b = pose(plan, 2);
    expect(distance(a.craft, a.target)).toBeCloseTo(24);
    expect(distance(b.craft, b.target)).toBeCloseTo(24);
    expect(distance(a.craft, b.craft)).toBeCloseTo(2);
    expect(a.craft[1]).toBe(57);
  });

  it('puts a tender on the same circuit for two pilots approaching the station from opposite sides', () => {
    const zone = host('station');
    const a = planWork('calibration', ship, [zone], []);
    const b = planWork('calibration', { x: -66, y: -48, z: 20 }, [zone], []);
    expect(pose(a, 486)).toEqual(pose(b, 486));
    expect(pose(a, 486).target).toEqual(pose(a, 487).target);
    expect(distance(pose(a, 486).craft, pose(a, 486).target)).toBeCloseTo(32);
    expect(distance(pose(a, 486).craft, pose(a, 487).craft)).toBeGreaterThan(1);
  });
});

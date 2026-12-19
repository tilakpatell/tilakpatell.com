import { describe, expect, it } from 'vitest';
import { boardSpot, faceTo, stepOutOf, wayOn } from './stepOut';

// Home's and Projects' bays as homePlan.js lays them out (pad, step out 11 m east of it, the bay's doors)
const HOME = { pad: { x: 0, z: 66 }, doors: [{ id: 'bay-lobby', a: 'bay', b: 'lobby', x: 0, z: 0 }] };
const PROJECTS = {
  pad: { x: 0, z: 66 },
  doors: [
    { id: 'bay-prom', a: 'bay', b: 'prom', x: -36, z: 62 },
    { id: 'prom-bayA', a: 'prom', b: 'bayA', x: -50, z: 66 },
  ],
};
// the way a yaw faces (dockScene.js: forward is [−sin yaw, −cos yaw])
const ahead = (yaw) => [-Math.sin(yaw), -Math.cos(yaw)];

describe('stepOut', () => {
  it('faces a point: yaw 0 looks along −z', () => {
    expect(faceTo({ x: 0, z: 10 }, { x: 0, z: 0 })).toBeCloseTo(0);
    const [fx, fz] = ahead(faceTo({ x: 0, z: 0 }, { x: -5, z: 0 }));
    expect(fx).toBeCloseTo(-1);
    expect(fz).toBeCloseTo(0);
  });

  it('finds the bay’s door into the station, the nearest when there are more', () => {
    expect(wayOn(HOME.doors, { x: 11, z: 66 })?.id).toBe('bay-lobby');
    expect(wayOn(PROJECTS.doors, { x: 11, z: 66 })?.id).toBe('bay-prom');
    expect(wayOn(new Map(PROJECTS.doors.map((d) => [d.id, d])).values(), { x: 11, z: 66 })?.id).toBe('bay-prom');
    expect(wayOn([], { x: 0, z: 0 })).toBeNull();
  });

  it('stands you out beside the ship facing the way on (J8): the door ahead, not where the ship points', () => {
    const at = stepOutOf({ pad: PROJECTS.pad, doors: PROJECTS.doors });
    expect(at).toMatchObject({ x: 11, z: 66, door: { id: 'bay-prom', x: -36, z: 62 } });
    const [fx, fz] = ahead(at.yaw);
    const to = [-47, -4].map((v) => v / Math.hypot(47, 4));
    expect(fx * to[0] + fz * to[1]).toBeCloseTo(1);
    // (with no door, north, as before)
    expect(stepOutOf({ pad: { x: 2, z: 3 }, doors: [] })).toMatchObject({ x: 13, z: 3, yaw: 0, door: null });
    // (a ship that slid in steps out on its side with room, at its own step)
    expect(stepOutOf({ pad: { x: 0, z: 66, side: -1, step: 14 }, doors: HOME.doors })).toMatchObject({ x: -14, z: 66 });
  });

  it('gives where to board from, facing the ship, within the dock’s reach (J13)', () => {
    const by = boardSpot({ x: 0, z: 66 });
    expect(by).toMatchObject({ x: 11, z: 66, reach: 13 });
    const [fx] = ahead(by.yaw);
    expect(fx).toBeCloseTo(-1);
    expect(boardSpot({ x: 0, z: 0, side: -1, step: 20 })).toMatchObject({ x: -20, z: 0, reach: 22 });
    expect(boardSpot(null)).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { GROUNDS, MOST, ROOM, areaOf, stepOf, studentsOf } from './online';
import { HALF } from './places';
import { ahead } from './walk';
import { LOCAL } from '../rooms/host';
import { ROOMS } from '../rooms/index';

const walk = (x, z, yaw = 0, speed = 0) => ({ x, z, yaw, pitch: 0, vx: 0, vz: 0, speed });
const looks = (face) => [Math.sin(face), Math.cos(face)];

describe('the areas', () => {
  it('are the grounds, and each room by a name the link takes', () => {
    expect(areaOf(null)).toBe(GROUNDS);
    expect(areaOf('greatHall')).toBe('greathall');
    const seen = new Set([GROUNDS]);
    for (const id of [...Object.keys(ROOMS), ...Object.keys(LOCAL)]) {
      const area = areaOf(id);
      expect(area).toMatch(/^[a-z0-9-]{1,24}$/);
      seen.add(area);
    }
    // (no two rooms share one, and none is taken for the grounds)
    expect(seen.size).toBe(new Set([...Object.keys(ROOMS), ...Object.keys(LOCAL)]).size + 1);
    expect(areaOf('!!')).toBe(GROUNDS);
  });
});

describe('where you are, to the others', () => {
  it('on foot on the grounds: where you stand, facing as you look', () => {
    const [h, flags] = stepOf({ walk: walk(12, -30, 0.7, 2.4), floor: 4 });
    expect(h).toMatchObject({ x: 12, z: -30, y: 0, speed: 2.4 });
    expect(flags).toEqual({ area: GROUNDS });
    const [fx, fz] = looks(h.face);
    const [ax, az] = ahead(0.7);
    expect(fx).toBeCloseTo(ax);
    expect(fz).toBeCloseTo(az);
  });

  it('on the broom: as high over the ground as you fly, facing as it does', () => {
    const [h, flags] = stepOf({ walk: walk(0, 0), rider: { p: [50, 31, 60], yaw: 1.2, spd: 14 }, floor: 6 });
    expect(h).toMatchObject({ x: 50, z: 60, y: 25, speed: 14 });
    expect(h.face).toBeCloseTo(1.2);
    expect(flags).toEqual({ area: GROUNDS, ride: true });
  });

  it('in a room: in the room’s own frame, on its floor, in its area', () => {
    const [h, flags] = stepOf({ walk: walk(1003, -2004, 0, 1), room: 'staircase', origin: [1000, -500, -2000], roomFloor: 7.5 });
    expect(h).toMatchObject({ x: 3, z: -4, y: 7.5, speed: 1 });
    expect(flags).toEqual({ area: 'staircase' });
    expect(stepOf({ walk: walk(0, 0), room: 'kitchens', origin: [0, 0, 0], roomFloor: -2 })[0].y).toBe(0);
  });

  it('gone, to them, while the world has you on its own rails', () => {
    expect(stepOf({ walk: walk(0, 0), away: true })[1]).toEqual({ area: GROUNDS, inside: true });
  });

  it('has a room the grounds fit in, with the broom’s margin round them', () => {
    expect(ROOM).toMatchObject({ motion: true });
    expect(ROOM.bound).toBeGreaterThanOrEqual(HALF + 150);
    const far = HALF + 149;
    const [h] = stepOf({ walk: walk(0, 0), rider: { p: [far, 40, -far], yaw: 0, spd: 20 }, floor: 0 });
    expect(Math.max(Math.abs(h.x), Math.abs(h.z))).toBeLessThanOrEqual(ROOM.bound);
  });
});

describe('the students drawn', () => {
  it('are the nearest to you, no more than the frame can afford', () => {
    const list = Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, x: i * 10, z: 0 }));
    const got = studentsOf(list, { x: 31, z: 0 });
    expect(got).toHaveLength(MOST);
    expect(got.slice(0, 3).map((p) => p.id)).toEqual(['s3', 's4', 's2']);
    expect(studentsOf([], { x: 0, z: 0 })).toEqual([]);
  });

  it('says your house with your step, so the others see your trim, and nothing that is not one', () => {
    expect(stepOf({ walk: { x: 0, z: 0, yaw: 0 }, house: 'ravenclaw' })[1]).toEqual({ area: GROUNDS, hero: 'ravenclaw' });
    expect(stepOf({ walk: { x: 0, z: 0, yaw: 0 }, house: null })[1]).toEqual({ area: GROUNDS });
    expect(stepOf({ walk: { x: 0, z: 0, yaw: 0 }, house: 'not a house!' })[1]).toEqual({ area: GROUNDS });
  });
});

import { describe, expect, it } from 'vitest';
import { LANE, MOST, ROOM, SIDE, ridersOf, stepOf } from './riders.rules';
import { STAGES } from './stages/index';
import { readStep, writeStep } from '../towns/travellers';

describe('where you are on the Road, to the others', () => {
  it('is the stage as the area and the metres along it, off the company’s files', () => {
    const [h, flags] = stepOf({ stage: 'moria', index: 7, local: 120 }, 2.5);
    expect(h).toEqual({ x: SIDE, z: 120, face: 0, speed: 2.5 });
    expect(flags).toEqual({ area: 'moria' });
  });

  it('faces back up the road walking back, and stands still at a hold', () => {
    expect(stepOf({ stage: 'bree', local: 10 }, -1.5)[0]).toMatchObject({ face: Math.PI, speed: 1.5 });
    expect(stepOf({ stage: 'bree', local: 10 })[0]).toMatchObject({ face: 0, speed: 0 });
  });

  it('has a room every stage fits in, each an area the link takes', () => {
    for (const st of STAGES) {
      expect(st.length).toBeLessThanOrEqual(ROOM.bound);
      expect(st.id).toMatch(/^[a-z0-9-]{1,24}$/);
      // (the far end of the stage comes back as it was sent)
      const sent = writeStep(...stepOf({ stage: st.id, local: st.length }, 2.5));
      expect(readStep(sent, ROOM.bound)).toMatchObject({ z: st.length, area: st.id, moving: true });
    }
  });
});

describe('the riders drawn', () => {
  const row = (id, z) => ({ id, name: id, x: SIDE, z, face: 0, moving: true });

  it('are the nearest along the road, no more than the stage can afford', () => {
    const list = Array.from({ length: 10 }, (_, i) => row(`r${i}`, i * 30));
    const got = ridersOf(list, 95);
    expect(got).toHaveLength(MOST);
    expect(got.map((p) => p.id)).toEqual(['r3', 'r4', 'r2', 'r5', 'r1', 'r6']);
    expect(ridersOf(list, 95, 2).map((p) => p.id)).toEqual(['r3', 'r4']);
    expect(ridersOf([], 0)).toEqual([]);
  });

  it('each stand in a lane of their own, the same every time, clear of the company', () => {
    const [a, b] = ridersOf([row('alpha', 50), row('bravo', 50)], 50);
    expect(a.x).not.toBe(b.x);
    for (const p of [a, b]) {
      expect(Math.abs(p.x - SIDE)).toBeLessThanOrEqual(LANE);
      expect(p.x).toBeGreaterThan(0.9); // (the company walks at ±0.45)
    }
    expect(ridersOf([row('alpha', 50)], 50)[0].x).toBe(a.x);
    expect(a).toMatchObject({ id: 'alpha', z: 50, face: 0, moving: true });
  });
});

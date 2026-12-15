import { describe, expect, it } from 'vitest';
import { BODY } from '../../../lib/rooms/walker';
import { compartmentObstacles, fittings } from './compartmentPlan';
import { DECK } from './destroyer';

describe('the furniture on the command deck', () => {
  it('leaves a straight path from each door to the middle, including the two rooms off the spur', () => {
    const rooms = DECK.rooms.filter((room) => room.kind === 'compartment');
    expect(rooms).toHaveLength(8);
    for (const room of rooms) {
      const blocks = compartmentObstacles(room);
      expect(blocks.length).toBeGreaterThan(0);
      expect(blocks).toHaveLength(fittings(room).length);
      const door = DECK.doors.find((d) => d.a === room.id || d.b === room.id);
      for (const { room: id, box } of blocks) {
        expect(id).toBe(room.id);
        expect(box.y1).toBeGreaterThan(BODY.step);
        expect(box.y1).toBeLessThanOrEqual(room.h);
        for (const axis of ['x', 'z']) {
          const half = (axis === 'x' ? room.w : room.d) / 2;
          expect(box[axis + '0']).toBeGreaterThanOrEqual(room[axis] - half);
          expect(box[axis + '1']).toBeLessThanOrEqual(room[axis] + half);
        }
        const gap = (a) => Math.max(box[a + '0'] - Math.max(room[a], door[a]), Math.min(room[a], door[a]) - box[a + '1'], 0);
        expect(Math.hypot(gap('x'), gap('z')), room.id).toBeGreaterThan(BODY.r);
      }
    }
  });

  it('turns each footprint with the whole compartment and its door', () => {
    const at = (turn) => compartmentObstacles({ id: 'quarters', x: 4, z: -2, depth: 5.299, turn })[0].box;
    expect(at(1).x0 - 4).toBeCloseTo(at(0).z0 + 2);
    expect(at(1).z0 + 2).toBeCloseTo(4 - at(0).x1);
    expect(at(-1).z0 + 2).toBeCloseTo(at(0).x0 - 4);
    expect(at(2).z0 + 2).toBeCloseTo(-2 - at(0).z1);
  });
});

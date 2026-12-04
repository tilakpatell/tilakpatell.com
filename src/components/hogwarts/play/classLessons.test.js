import { describe, expect, it } from 'vitest';
import { createClassLessons } from './classLessons';

function fakes() {
  const calls = [];
  const lessons = {
    active: null,
    room: null,
    start(id, at, world) {
      this.active = id;
      this.room = world.room;
      calls.push(['start', id, world.floorAt(1, 2)]);
      return {};
    },
    stop() {
      calls.push(['stop']);
      this.active = null;
      this.room = null;
    },
    act(down) {
      calls.push(['act', down]);
      return true;
    },
    step() {
      calls.push(['step']);
    },
  };
  const placed = [];
  const rooms = { id: 'transfiguration', room: { floorAt: (x, z) => x + z }, walker: { place: (p, yaw) => placed.push([p, yaw]) } };
  return { calls, lessons, rooms, placed };
}

describe('a lesson in its classroom', () => {
  it('starts on the room’s own walk and floor, where the room stands', () => {
    const { calls, lessons, rooms, placed } = fakes();
    const c = createClassLessons({ lessons, rooms, origin: [10, -2000, 30], keys: ['KeyE'] });
    c.start('transfiguration', { p: [11, -2000, 32], yaw: 0.5 });
    expect(placed).toEqual([[[11, 32], 0.5]]);
    // (the room’s floor read in its own frame, lifted to where the room stands)
    expect(calls[0]).toEqual(['start', 'transfiguration', -2000 + (1 - 10) + (2 - 30)]);
  });

  it('has E before the room’s doors, hears it let go, steps, and ends in another room or outside', () => {
    const { calls, lessons, rooms } = fakes();
    const c = createClassLessons({ lessons, rooms, origin: [0, 0, 0], keys: ['KeyE'] });
    c.start('transfiguration', { p: [0, 0, 0], yaw: 0 });
    const down = { pressed: new Set(['KeyE']), keys: new Set(['KeyE']) };
    const p = c.before(down, (n) => n === 'act');
    expect(p('act')).toBe(false);
    c.after(0.1, down, { x: 0, y: 0 });
    c.before({ pressed: new Set(['KeyQ']), keys: new Set() }, () => false);
    expect(calls.filter((x) => x[0] === 'act').map((x) => x[1])).toEqual([true, false]);
    expect(calls.some((x) => x[0] === 'step')).toBe(true);
    rooms.id = 'charms';
    c.before({ pressed: new Set(), keys: new Set() }, () => false);
    expect(lessons.active).toBeNull();
    c.start('transfiguration', { p: [0, 0, 0], yaw: 0 });
    c.outside();
    expect(lessons.active).toBeNull();
  });
});

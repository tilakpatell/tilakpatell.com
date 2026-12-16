import { describe, expect, it } from 'vitest';
import { BODY } from '../../lib/rooms/walker';
import { PEOPLE, ROOMS } from './shipPlan';
import { NAMES, RUN, START, WHO, createPeople } from './people';

describe('the two people the Destroyer is walked as', () => {
  it('are Vader and Piett, each at his own size', () => {
    expect(WHO).toEqual(['vader', 'piett']);
    expect(Object.keys(NAMES)).toEqual(WHO);
    const people = createPeople();
    expect(people.who).toBe('vader');
    expect(people.me().eye).toBeCloseTo(1.89, 2);
    // (over a deck that is not at its room's zero: flight control's)
    expect(people.eye()).toBeCloseTo(1.89, 2);
    expect(people.eye(9.4)).toBeCloseTo(11.29, 2);
    people.swap();
    expect(people.me().eye).toBeCloseTo(1.62, 2);
    expect(PEOPLE.vader.eye).toBeGreaterThan(PEOPLE.piett.eye + 0.2);
  });

  it('walk at a person’s pace and run no faster than a body runs', () => {
    const people = createPeople();
    expect(people.speed()).toBe(1.4);
    expect(people.speed(true)).toBeCloseTo(1.4 * RUN);
    expect(people.speed(true)).toBeLessThanOrEqual(BODY.run);
  });

  it('start in placed rooms, inside them, apart from each other', () => {
    for (const id of WHO) {
      const { room, x, z } = START[id];
      const r = ROOMS[room];
      expect(Math.abs(x)).toBeLessThan(r.size[0] / 2);
      expect(Math.abs(z - r.off)).toBeLessThan(r.size[2] / 2);
    }
    expect(Math.hypot(START.vader.x - START.piett.x, START.vader.z - START.piett.z)).toBeGreaterThan(3);
  });

  it('switch freely: each is found where he was left', () => {
    const people = createPeople();
    const left = { room: 'corridor', x: 0.4, z: 12, yaw: 1.2, pitch: -0.1 };
    const piett = people.swap(left);
    expect(piett).toEqual({ who: 'piett', ...START.piett });
    expect(people.at('vader')).toEqual(left);
    const hangar = { room: 'hangar', x: -3, z: 20, yaw: 0, pitch: 0 };
    const vader = people.swap(hangar);
    expect(vader).toEqual({ who: 'vader', ...left });
    expect(people.at('piett')).toEqual(hangar);
    expect(people.other).toBe('piett');
  });

  it('keeps the Force to Vader', () => {
    const people = createPeople();
    expect(people.has('push')).toBe(true);
    people.swap();
    expect(people.has('push')).toBe(false);
  });
});

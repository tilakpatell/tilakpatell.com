import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../lib/rooms/layout';
import { INSIDE } from '../insideOf';
import { WALKS, walkOf } from './walks';

describe('the ships walked on foot', () => {
  it('has a row for every ship V walks, and none it does not', () => {
    const walked = Object.entries(INSIDE).filter(([, how]) => how === 'walk').map(([k]) => k);
    expect(Object.keys(WALKS).sort()).toEqual(walked.sort());
  });
  it('gives each a plan you can stand up in, a name, a build and a reach', () => {
    for (const [kind, w] of Object.entries(WALKS)) {
      expect(w.name, kind).toBeTruthy();
      const seat = w.plan.spots.seat;
      expect(buildLayout(w.plan).rooms.get(seat.room), kind).toBeTruthy();
      expect(typeof w.load).toBe('function');
      expect(w.reach(seat.x, 0, seat.z, seat.room)?.id ?? null).not.toBeUndefined();
      expect(typeof w.ladder).toBe('function');
    }
  });
  it('finds a row by kind only', () => {
    expect(walkOf('falcon')).toBe(WALKS.falcon);
    expect(walkOf('xwing')).toBeNull();
    expect(walkOf('constructor')).toBeNull();
  });
});

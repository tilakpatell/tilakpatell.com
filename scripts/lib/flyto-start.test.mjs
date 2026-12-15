import { afterEach, describe, expect, it, vi } from 'vitest';
import { placeForFlyTo } from './flyto-start.mjs';

const visitor = (pose) => {
  const state = { ship: { x: 800, y: -1, z: 0, speed: 5, vy: 7, name: 'Alpha' }, auto: { id: 'resume' } };
  vi.stubGlobal('window', { map: { state, pilots: { pose } } });
  return state;
};
const anchor = { x: 30, y: 1, z: 40 };
const args = ['map', 'bravo-id', anchor];

describe('the two visitors at the start of Fly to', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('places Alpha from the accepted pose even when a second read would lose it', () => {
    const pose = vi.fn().mockReturnValueOnce({ ...anchor, x: 31, heading: 0 }).mockReturnValue(null);
    const state = visitor(pose);
    expect(placeForFlyTo(args)).toEqual({ off: 1 });
    expect(pose).toHaveBeenCalledExactlyOnceWith('bravo-id');
    expect(state.ship).toEqual({ x: 31, y: 1, z: 80, heading: Math.PI / 2, speed: 0, vy: 0, name: 'Alpha' });
    expect(state.auto).toBeNull();
  });

  it('waits for a usable, current pose before moving either ship or clearing the route', () => {
    const pose = vi.fn().mockReturnValueOnce(null).mockReturnValueOnce({ ...anchor, x: 50, heading: 0 })
      .mockReturnValueOnce({ ...anchor, heading: NaN }).mockReturnValue({ ...anchor, heading: Math.PI / 2 });
    const state = visitor(pose);
    const before = structuredClone(state);
    for (let i = 0; i < 3; i++) {
      expect(placeForFlyTo(args)).toBeNull();
      expect(state).toEqual(before);
    }
    expect(placeForFlyTo(args)).toEqual({ off: 0 });
    expect(state.ship.x).toBeCloseTo(70);
    expect(state.ship.z).toBeCloseTo(40);
    expect(state.ship.heading).toBeCloseTo(Math.PI);
  });
});

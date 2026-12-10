import { describe, expect, it } from 'vitest';
import { offAt, passengerSeat, seatAt } from './seats';
import { RIDES } from './rides';

describe('a ride’s other seats', () => {
  it('are none on any of the galaxy’s rides, so the mate waits where you got on as before', () => {
    for (const [kind, spec] of Object.entries(RIDES)) expect(passengerSeat(spec), kind).toBeNull();
    expect(passengerSeat(null)).toBeNull();
    expect(passengerSeat({ seats: [] })).toBeNull();
  });

  it('are the first a ride lists', () => {
    expect(passengerSeat({ seats: [[0.3, 0.5, -0.6], [1, 1, 1]] })).toEqual([0.3, 0.5, -0.6]);
  });

  it('put a seat in the world as the driver’s is put: turned with the ride', () => {
    expect(seatAt({ x: 10, y: 2, z: 5, yaw: 0 }, [0.3, 0.5, -0.6])).toEqual([10.3, 2.5, 4.4]);
    const [x, y, z] = seatAt({ x: 0, y: 0, z: 0, yaw: Math.PI / 2 }, [1, 0.5, 0]);
    expect(x).toBeCloseTo(0, 9);
    expect(y).toBe(0.5);
    expect(z).toBeCloseTo(-1, 9);
  });

  it('get you off on the driver’s side and the mate off on the other', () => {
    const at = { x: 0, y: 0, z: 0, yaw: 0 };
    const [ax, az] = offAt(at, 1.5, 1);
    const [bx, bz] = offAt(at, 1.5, -1);
    expect(ax).toBeCloseTo(2.4, 9);
    expect(bx).toBeCloseTo(-2.4, 9);
    expect(Math.abs(az) + Math.abs(bz)).toBeCloseTo(0, 9);
  });
});

import { describe, expect, it } from 'vitest';
import { FLIGHT, PIECES, PLAN, RISE, crossesDoors, groundAt, inHall, pieceAt } from './plan';
import { LEAF_TURN, doorDistance, doorStep, leafAngle, passable } from './doors';

describe('the Citadel’s plan', () => {
  it('is the design’s: a shelf of 40 by 25, a causeway 30 up in three flights, a hall 60 by 24 by 30', () => {
    expect(PLAN.shelf.x[1] - PLAN.shelf.x[0]).toBe(40);
    expect(PLAN.shelf.z[1] - PLAN.shelf.z[0]).toBe(25);
    expect(PLAN.flights).toHaveLength(3);
    expect(PLAN.flights.at(-1).y[1]).toBe(RISE);
    expect(RISE).toBe(30);
    const hall = PLAN.hall;
    expect([hall.x[1] - hall.x[0], hall.z[1] - hall.z[0], hall.height]).toEqual([24, 60, 30]);
    expect(PLAN.dial.radius * 2).toBe(20);
    // the doors about 180 metres north of the shelf
    expect(Math.abs(PLAN.doors.z)).toBeGreaterThanOrEqual(170);
    expect(PLAN.doors.height).toBe(14);
  });

  it('can be walked from the shelf to the dial without a gap, climbing only on the flights', () => {
    let last = groundAt(0, PLAN.spawn.z);
    expect(last).toBe(0);
    for (let z = PLAN.spawn.z; z >= PLAN.dial.z; z -= 0.25) {
      const y = groundAt(0, z);
      expect(y, `z ${z}`).not.toBeNull();
      // no step taller than a stair's in a quarter metre
      expect(y - last, `z ${z}`).toBeLessThanOrEqual((FLIGHT.rise / (FLIGHT.climb[1] - FLIGHT.climb[0])) * 0.25 + 1e-9);
      expect(y).toBeGreaterThanOrEqual(last - 1e-9);
      last = y;
    }
    expect(last).toBe(RISE);
  });

  it('climbs each flight where its treads do, and runs level at its foot and its head', () => {
    const f = PLAN.flights[0];
    const foot = f.z[1] - FLIGHT.climb[0];
    const head = f.z[1] - FLIGHT.climb[1];
    expect(groundAt(0, foot + 0.5)).toBe(f.y[0]);
    expect(groundAt(0, (foot + head) / 2)).toBeCloseTo((f.y[0] + f.y[1]) / 2, 9);
    expect(groundAt(0, head - 0.5)).toBe(f.y[1]);
    expect(groundAt(0, f.z[0] + 0.5)).toBe(f.y[1]);
  });

  it('drops away off the shelf’s edges and beside the flights', () => {
    expect(groundAt(25, 0)).toBeNull();
    expect(groundAt(0, 14)).toBeNull();
    expect(groundAt(FLIGHT.width, -30)).toBeNull();
  });

  it('knows the hall, the pieces and the doors’ line', () => {
    expect(inHall(0, PLAN.dial.z)).toBe(true);
    expect(inHall(0, PLAN.doors.z + 5)).toBe(false);
    expect(pieceAt(0, PLAN.doors.z + 5).id).toBe('terrace');
    expect(new Set(PIECES.map((p) => p.id)).size).toBe(PIECES.length);
    expect(crossesDoors(PLAN.doors.z + 1, PLAN.doors.z - 1)).toBe(true);
    expect(crossesDoors(PLAN.doors.z + 2, PLAN.doors.z + 1)).toBe(false);
  });
});

describe('the doors', () => {
  it('open when you are within twelve metres and close when you are not', () => {
    let open = 0;
    for (let i = 0; i < 100; i++) open = doorStep(open, 11, 0.05);
    expect(open).toBe(1);
    expect(passable(open)).toBe(true);
    for (let i = 0; i < 100; i++) open = doorStep(open, 13, 0.05);
    expect(open).toBe(0);
    expect(passable(open)).toBe(false);
  });

  it('take their time, and with less motion are simply open', () => {
    expect(doorStep(0, 5, 0.1)).toBeLessThan(0.1);
    expect(doorStep(0, 5, 0.1, { reduced: true })).toBe(1);
  });

  it('turn their leaves wide, easing in and out', () => {
    expect(leafAngle(0)).toBe(0);
    expect(leafAngle(1)).toBeCloseTo(LEAF_TURN);
    expect(leafAngle(0.5)).toBeCloseTo(LEAF_TURN / 2);
    expect(leafAngle(0.1)).toBeLessThan(LEAF_TURN * 0.1);
    expect(doorDistance({ x: 0, z: PLAN.doors.z - 3 })).toBeCloseTo(3);
  });
});

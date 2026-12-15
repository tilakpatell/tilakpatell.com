import { describe, expect, it } from 'vitest';
import { REST_PITCH, SIT, seatControls, seatToe } from './seatControls';

// (the universe's ship, universe/ship.js's SHIP: the parts read here)
const SHIP = { cruise: 3.3, boost: 12, turn: 2.0, pitch: 2.1, roll: 3.4 };

describe('the cockpit’s controls, from how the ship is flying (seatControls)', () => {
  it('stand at rest in a ship standing still, and with no ship at all', () => {
    const rest = { turn: 0, climb: 0, roll: 0, throttle: 0, boost: 0 };
    for (const [k, v] of Object.entries(seatControls({ speed: 0, rate: 0, tipRate: 0, rollRate: 0 }, SHIP))) expect(v).toBeCloseTo(rest[k]);
    for (const [k, v] of Object.entries(seatControls(null, SHIP))) expect(v).toBeCloseTo(rest[k]);
  });

  it('go over to the right as the nose swings right (the heading grows turning left: ship.js)', () => {
    expect(seatControls({ rate: -SHIP.turn }, SHIP).turn).toBe(1);
    expect(seatControls({ rate: SHIP.turn }, SHIP).turn).toBe(-1);
    expect(seatControls({ rate: -SHIP.turn / 2 }, SHIP).turn).toBeCloseTo(0.5);
  });

  it('come back as the nose comes up, and roll with the roll', () => {
    expect(seatControls({ tipRate: SHIP.pitch }, SHIP).climb).toBe(1);
    expect(seatControls({ tipRate: -SHIP.pitch / 2 }, SHIP).climb).toBeCloseTo(-0.5);
    expect(seatControls({ rollRate: SHIP.roll }, SHIP).roll).toBe(1);
    expect(seatControls({ rollRate: -SHIP.roll }, SHIP).roll).toBe(-1);
  });

  it('never read past their stops, whatever the ship is doing', () => {
    const c = seatControls({ rate: 99, tipRate: -99, rollRate: 99, speed: 1e6 }, SHIP);
    expect(c).toEqual({ turn: -1, climb: -1, roll: 1, throttle: 1, boost: 1 });
    expect(seatControls({ speed: -1e6 }, SHIP).throttle).toBe(-0.5);
  });

  it('read the throttle up to the cruise and the boost past it', () => {
    expect(seatControls({ speed: SHIP.cruise / 2 }, SHIP)).toMatchObject({ throttle: 0.5, boost: 0 });
    expect(seatControls({ speed: SHIP.cruise }, SHIP)).toMatchObject({ throttle: 1, boost: 0 });
    expect(seatControls({ speed: (SHIP.cruise + SHIP.boost) / 2 }, SHIP).boost).toBeCloseTo(0.5);
    expect(seatControls({ speed: SHIP.boost }, SHIP).boost).toBe(1);
  });

  it('fills the object it is given: nothing made a frame', () => {
    const out = {};
    expect(seatControls({ speed: 1 }, SHIP, out)).toBe(out);
  });

  it('keeps a share of the cockpit’s resting look, and sits you down from a little off it', () => {
    expect(REST_PITCH).toBeGreaterThan(0.3);
    expect(REST_PITCH).toBeLessThan(1); // (the view ahead is still the view: not all the way down to the controls)
    expect(SIT.up).toBeGreaterThan(0);
    expect(SIT.up).toBeLessThanOrEqual(0.05);
    expect(SIT.back).toBeLessThanOrEqual(0.08); // (short of the seat's back)
  });
});

describe('the cabin turned so its sight is on the nose (seatToe)', () => {
  it('is nothing with no sight, or one dead ahead of the eye', () => {
    expect(seatToe([0, 1, 0], null)).toEqual([0, 0]);
    expect(seatToe([-0.4, 1.2, 0.3], [-0.4, 1.2, -2]).map((v) => v + 0)).toEqual([0, 0]);
  });
  it('turns the look to a sight off to the right and above (a turn to the right is a negative yaw, three’s)', () => {
    const [yaw, pitch] = seatToe([-0.42, 1.16, 0.3], [0, 1.24, -1.86]);
    expect(yaw).toBeCloseTo(-Math.atan2(0.42, 2.16), 9);
    expect(pitch).toBeCloseTo(Math.atan2(0.08, Math.hypot(0.42, 2.16)), 9);
    // (a camera turned so, YXZ, looks straight at the sight)
    const f = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
    const to = [0.42, 0.08, -2.16];
    const len = Math.hypot(...to);
    f.forEach((v, i) => expect(v).toBeCloseTo(to[i] / len, 9));
  });
});

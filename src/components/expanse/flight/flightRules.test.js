import { describe, expect, it } from 'vitest';
import { SHIP, burning, crashed, driveOf, forwardOf, hoverOf, settles, stepShip } from './flightRules';
import { HULLS } from '../../../data/hulls';

const at = (o = {}) => ({ x: 0, y: 200, z: 0, pitch: 0, yaw: 0, roll: 0, speed: 100, ...o });
const none = { pitch: 0, yaw: 0, roll: 0, throttle: 0 };
const run = (ship, input, seconds, dt = 1 / 60) => {
  let s = ship;
  for (let t = 0; t < seconds - 1e-9; t += dt) s = stepShip(s, input, dt);
  return s;
};

describe('the ship', () => {
  it('keeps the spec’s numbers', () => {
    expect(SHIP).toEqual({ speedMin: 40, speedMax: 320, accel: 60, pitchRate: 1.2, yawRate: 0.9, rollRate: 2.4, clearance: 3, hover: 40, burn: 560, burnAccel: 110, climb: 45, strafe: 35 });
  });

  it('speeds up by accel a second to speedMax, and slows to a standstill', () => {
    expect(run(at(), { ...none, throttle: 1 }, 1).speed).toBeCloseTo(160, 6);
    expect(run(at({ speed: 300 }), { ...none, throttle: 1 }, 0.3).speed).toBeCloseTo(318, 6);
    expect(run(at({ speed: 60 }), { ...none, throttle: -1 }, 2).speed).toBe(0);
  });

  it('flies straight ahead, down −z, with no input', () => {
    const s = run(at(), none, 1);
    expect(s.z).toBeCloseTo(-100, 6);
    expect(s.x).toBeCloseTo(0, 6);
    expect(s.y).toBeCloseTo(200, 6);
  });

  it('loses height with the nose down (pitch −1)', () => {
    const s = run(at(), { ...none, pitch: -1 }, 1);
    expect(s.pitch).toBeLessThan(0);
    expect(s.y).toBeLessThan(200);
  });

  it('ramps heading smoothly toward yawRate without a one-frame snap', () => {
    const first = stepShip(at(), { ...none, yaw: 1 }, 0.1);
    expect(first.yaw).toBeGreaterThan(0);
    expect(first.yaw).toBeLessThan(SHIP.yawRate * 0.1);
    const settled = run(at(), { ...none, yaw: 1 }, 1.5);
    expect(settled.yawVel).toBeCloseTo(SHIP.yawRate, 4);
  });

  it('banks under roll, and the bank turns it', () => {
    const s = run(at(), { ...none, roll: 1 }, 0.5);
    expect(s.roll).not.toBe(0);
    expect(s.yaw).not.toBe(0);
  });

  it('levels its wings when let go and holds bank while pitching', () => {
    const banked = run(at(), { ...none, roll: 1 }, 0.4);
    const pitched = run(banked, { ...none, pitch: 0.5 }, 0.5);
    expect(Math.abs(pitched.roll)).toBeGreaterThan(Math.abs(banked.roll) * 0.9);
    expect(Math.abs(run(banked, none, 3).roll)).toBeLessThan(0.05);

    // No slope discontinuity as rollHold winds down through 0
    let s = banked;
    let prevRate = 0;
    let maxJump = 0;
    for (let i = 0; i < 120; i++) {
      const next = stepShip(s, none, 1 / 60);
      const rate = (next.roll - s.roll) * 60;
      if (i > 15) maxJump = Math.max(maxJump, Math.abs(rate - prevRate));
      prevRate = rate;
      s = next;
    }
    expect(maxJump).toBeLessThan(0.45);
  });

  it('never loops: the pitch is held short of straight up or down', () => {
    expect(run(at(), { ...none, pitch: 1 }, 5).pitch).toBeLessThan(Math.PI / 2);
    expect(run(at(), { ...none, pitch: -1 }, 5).pitch).toBeGreaterThan(-Math.PI / 2);
  });

  it('does not change the ship it was given', () => {
    const a = at();
    stepShip(a, { ...none, throttle: 1, pitch: 1 }, 1);
    expect(a).toEqual(at());
  });

  it('points forward as it flies', () => {
    const f = forwardOf({ pitch: 0, yaw: Math.PI / 2 });
    expect(f[0]).toBeCloseTo(-1, 9);
    expect(f[2]).toBeCloseTo(0, 9);
  });
});

describe('the Star Destroyer in the air', () => {
  const hull = HULLS.destroyer;

  it('keeps the normal controls for the other ships and the wedge', () => {
    for (const kind of ['cruiser', 'xwing', 'falcon', 'rv', null]) expect(driveOf(kind)).toBe(SHIP);
  });

  it('uses the capital ship’s acceleration, top speed and brakes above and below cruise', () => {
    const drive = driveOf('destroyer');
    const push = (speed, throttle) => stepShip(at({ speed }), { throttle }, 1, drive);
    expect(push(0, 1).speed).toBe(hull.accel);
    expect(push(hull.cruise, 1).speed).toBe(hull.cruise + hull.accel);
    expect(push(hull.boost - 1, 1).speed).toBe(hull.boost);
    expect(push(hull.boost, -1).speed).toBe(hull.boost - hull.brake);
    expect(push(hull.cruise, -1).speed).toBe(hull.cruise - hull.brake);
    expect(push(1, -1).speed).toBe(0);
    expect(push(hull.cruise + 1, 0).speed).toBe(hull.cruise);
    expect(burning(push(hull.cruise, 1), drive)).toBe(true);
    expect(burning(push(hull.cruise, 0), drive)).toBe(false);
  });

  it('turns at the hull’s rate even banking hard or turning on the spot', () => {
    const drive = driveOf('destroyer');
    const turn = stepShip(at({ speed: hull.cruise }), { pitch: 1, yaw: 1, roll: -1 }, 1, drive);
    expect(turn.pitch).toBeCloseTo(hull.turn);
    expect(turn.roll).toBeCloseTo(-hull.roll);
    expect(turn.yaw).toBeCloseTo(hull.turn);
    expect(stepShip(at({ speed: 0 }), { yaw: -1 }, 1, drive).yaw).toBeCloseTo(-hull.turn);
  });
});

describe('the afterburner', () => {
  it('burns past speedMax while the throttle is held at the top, to SHIP.burn', () => {
    const s = run(at({ speed: SHIP.speedMax }), { ...none, throttle: 1 }, 1);
    expect(s.speed).toBeCloseTo(SHIP.speedMax + SHIP.burnAccel, 6);
    expect(burning(s)).toBe(true);
    expect(run(s, { ...none, throttle: 1 }, 10).speed).toBe(SHIP.burn);
  });

  it('eases back down to speedMax once let go, never under it', () => {
    const s = run(at({ speed: SHIP.burn }), none, 20);
    expect(s.speed).toBe(SHIP.speedMax);
    expect(burning(s)).toBe(false);
  });
});

describe('hovering', () => {
  it('flies a ship at the old slowest, speedMin, exactly as a plane', () => {
    expect(SHIP.hover).toBe(SHIP.speedMin);
    expect(hoverOf(SHIP.speedMin)).toBe(0);
    const nose = run(at({ speed: SHIP.speedMin, pitch: -0.4 }), none, 1);
    expect(nose.pitch).toBeCloseTo(-0.4, 9);
  });

  it('holds from a standstill and lets go by SHIP.hover', () => {
    expect(hoverOf(0)).toBe(1);
    expect(hoverOf(SHIP.hover)).toBe(0);
    expect(hoverOf(SHIP.hover / 2)).toBeCloseTo(0.5, 6);
  });

  it('stays where it is at a standstill with no input', () => {
    const s = run(at({ speed: 0 }), none, 2);
    expect(s.x).toBeCloseTo(0, 9);
    expect(s.y).toBeCloseTo(200, 9);
    expect(s.z).toBeCloseTo(0, 9);
  });

  it('sinks under W and rises under S, its nose kept level', () => {
    const down = run(at({ speed: 0 }), { ...none, pitch: -1 }, 1);
    expect(down.y).toBeCloseTo(200 - SHIP.climb, 6);
    expect(down.pitch).toBe(0);
    expect(down.vy).toBeCloseTo(-SHIP.climb, 6);
    expect(run(at({ speed: 0 }), { ...none, pitch: 1 }, 1).y).toBeCloseTo(200 + SHIP.climb, 6);
  });

  it('brings a pitched nose level as it slows into a hover', () => {
    expect(Math.abs(run(at({ speed: 0, pitch: 0.8 }), none, 3).pitch)).toBeLessThan(0.01);
  });

  it('slides sideways under a bank rather than turning', () => {
    const s = run(at({ speed: 0 }), { ...none, roll: 1 }, 1);
    expect(s.yaw).toBeCloseTo(0, 9);
    expect(s.x).toBeGreaterThan(20);
    expect(Math.abs(s.roll)).toBeLessThanOrEqual(0.3 + 1e-9);
  });

  it('turns on the spot twice as fast as it does flying once ramped up', () => {
    const flyYaw = run(at(), { ...none, yaw: 1 }, 1.5).yawVel;
    const hoverYaw = run(at({ speed: 0 }), { ...none, yaw: 1 }, 1.5).yawVel;
    expect(hoverYaw).toBeCloseTo(flyYaw * 2, 4);
  });
});

describe('settles', () => {
  it('is slow, level and gentle enough to touch down', () => {
    expect(settles({ speed: 0, pitch: 0, vy: -10 })).toBe(true);
    expect(settles({ speed: 200, pitch: 0, vy: 0 })).toBe(false);
    expect(settles({ speed: 20, pitch: -0.6, vy: 0 })).toBe(false);
    expect(settles({ speed: 20, pitch: 0, vy: -30 })).toBe(false);
  });

  it('is never a ship found buried in the ground', () => {
    expect(settles({ y: 41, speed: 0, pitch: 0, vy: 0 }, 40)).toBe(true);
    expect(settles({ y: 30, speed: 0, pitch: 0, vy: 0 }, 40)).toBe(false);
  });
});

describe('crashed', () => {
  it('is under the ground plus the clearance', () => {
    expect(crashed({ y: 10 }, 6)).toBe(false);
    expect(crashed({ y: 10 }, 7.5)).toBe(true);
    expect(crashed({ y: 10 }, 8)).toBe(true);
  });

  it('is never over ground not yet in', () => {
    expect(crashed({ y: -50 }, NaN)).toBe(false);
  });
});

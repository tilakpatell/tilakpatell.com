import { describe, expect, it } from 'vitest';
import { helmFor } from '../../../lib/capital/helm';
import { CAPITAL_HELM, capitalHelm, stepTurns } from './capitalHelm';

const deg = (r) => (r * 180) / Math.PI;
const run = (helm, input, seconds, opts, dt = 1 / 30) => {
  let s = { yawRate: 0, pitchRate: 0 };
  for (let t = 0; t < seconds; t += dt) s = stepTurns(s, input, helm, dt, opts);
  return s;
};

describe('a capital ship’s helm on the map', () => {
  it('is the flown one when asked (the Destroyer, the one ship), and the true one by default', () => {
    expect(capitalHelm('destroyer').turnMax).toBe(helmFor({ length: 1600 }).turnMax);
    const fast = capitalHelm('destroyer', { flown: true });
    expect(fast.turnMax).toBe(helmFor({ length: 1600, flown: true }).turnMax);
    expect(fast.timeToTurn).toBeCloseTo(8 / 3, 12);
  });

  it('is the Star Destroyer’s alone among the hulls flown: a fighter keeps its own turns', () => {
    expect(capitalHelm('destroyer')).not.toBeNull();
    for (const kind of ['xwing', 'falcon', 'rv', 'cruiser', 'nonsense']) expect(capitalHelm(kind), kind).toBeNull();
  });

  it('true to scale: a few degrees a second at most, for 1,600 m', () => {
    const helm = capitalHelm('destroyer', { scale: 'true' });
    expect(helm.turnMax).toBe(helmFor({ length: 1600 }).turnMax);
    expect(deg(helm.turnMax)).toBeCloseTo(3, 6);
  });

  it('at the map’s rate: the map’s own turn, built up over the true time', () => {
    const helm = capitalHelm('destroyer', { scale: 'map', mapTurn: 0.024 });
    expect(helm.turnMax).toBe(0.024);
    expect(helm.turnAccel).toBeCloseTo(0.024 / helmFor({ length: 1600 }).timeToTurn, 12);
    // (no map rate given: the true one)
    expect(capitalHelm('destroyer', { scale: 'map' }).scale).toBe('true');
  });

  it('is one choice, in one place', () => {
    expect(['true', 'map']).toContain(CAPITAL_HELM.scale);
    expect(capitalHelm('destroyer').scale).toBe(CAPITAL_HELM.scale);
  });

  it('builds a turn over its time, and never past its top', () => {
    const helm = capitalHelm('destroyer', { scale: 'true' });
    const half = run(helm, { yaw: 1 }, helm.timeToTurn / 2);
    expect(half.yawRate / helm.turnMax).toBeCloseTo(0.5, 1);
    const full = run(helm, { yaw: 1, pitch: -1 }, helm.timeToTurn * 2);
    expect(full.yawRate).toBeCloseTo(helm.turnMax, 9);
    expect(full.pitchRate).toBeCloseTo(-helm.turnMax, 9);
  });

  it('winds a turn down as slowly when let go, even with its engines gone', () => {
    const helm = capitalHelm('destroyer', { scale: 'true' });
    const turning = { yawRate: helm.turnMax, pitchRate: 0 };
    const after = stepTurns(turning, { yaw: 0 }, helm, 1);
    expect(after.yawRate).toBeCloseTo(helm.turnMax - helm.turnAccel, 9);
    const dead = stepTurns(turning, { yaw: 0 }, helm, 1, { engines: 0 });
    expect(dead.yawRate).toBeLessThan(turning.yawRate);
  });

  it('turns harder with the crew’s agility tiers, as a share of tier 1’s', () => {
    const helm = capitalHelm('destroyer', { scale: 'true' });
    const better = run(helm, { yaw: 1 }, helm.timeToTurn * 2, { agility: 1.5 });
    expect(better.yawRate).toBeCloseTo(helm.turnMax * 1.5, 9);
  });

  it('takes a held ship’s rates as they are: one inertia, the ship’s own', () => {
    const helm = capitalHelm('destroyer', { scale: 'true' });
    const motion = { yawRate: 0.01, pitchRate: -0.02, speed: 3 };
    expect(stepTurns({ yawRate: 0, pitchRate: 0 }, { yaw: 1, pitch: 1 }, helm, 1, { motion, agility: 2 })).toEqual({ yawRate: 0.01, pitchRate: -0.02 });
  });
});

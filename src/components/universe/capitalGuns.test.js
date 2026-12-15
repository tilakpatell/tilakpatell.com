import { describe, expect, it } from 'vitest';
import { KINDS } from '../../lib/capital/batteries';
import { fromAngles } from '../../lib/flight/orient';
import { GUNS, createCapitalGuns } from './capitalGuns';

const METRE = 0.027;
const LENGTH = 1600;
const level = fromAngles(0, 0, 0); // (the nose down −z, starboard +x)
const foe = (id, at, { size = 0.36, vel = [0, 0, 0], side = 'foe' } = {}) => ({ id, at: { x: at[0], y: at[1], z: at[2] }, vel, size, side });
// (a few seconds of a fight: crewed in turn, every battery cooling)
const fight = (guns, targets, seconds, { dt = 1 / 30, q = level, at = [0, 0, 0] } = {}) => {
  const shots = [];
  for (let t = 0; t < seconds; t += dt) shots.push(...guns.step(t, dt, { at, q, targets }));
  return shots;
};

describe('a capital ship’s guns on the map', () => {
  it('fires a broadside to starboard at a foe off the starboard beam, and none to port', () => {
    const guns = createCapitalGuns({ length: LENGTH, metre: METRE });
    const shots = fight(guns, [foe('a', [20, 0, 0], { size: 5 })], 2);
    expect(shots.length).toBeGreaterThan(0);
    for (const s of shots) {
      expect(s.id).toBe('a');
      expect(s.from[0]).toBeGreaterThan(0); // (from the starboard batteries)
      expect(s.aim[0]).toBeGreaterThan(0.5); // (to starboard, from mounts along the whole hull)
    }
  });

  it('turns point-defence on fighters only, and heavy guns on anything in reach', () => {
    const guns = createCapitalGuns({ length: LENGTH, metre: METRE });
    const big = fight(guns, [foe('cruiser', [0, 10, 0], { size: 5 })], 2);
    expect(big.some((s) => s.kind === 'defence')).toBe(false);
    const guns2 = createCapitalGuns({ length: LENGTH, metre: METRE });
    const small = fight(guns2, [foe('tie', [0, 10, 0])], 2);
    expect(small.some((s) => s.kind === 'defence')).toBe(true);
  });

  it('holds fire on what is not a foe, and what is out of a bolt’s reach', () => {
    const guns = createCapitalGuns({ length: LENGTH, metre: METRE });
    expect(fight(guns, [foe('n', [20, 0, 0], { side: 'neutral' })], 2)).toEqual([]);
    const far = KINDS.heavy.speed * METRE * GUNS.reach * 1.5;
    expect(fight(guns, [foe('far', [far, 0, 0], { size: 5 })], 2)).toEqual([]);
  });

  it('crews a share of its batteries a frame, in turn, and cools every one', () => {
    const guns = createCapitalGuns({ length: LENGTH, metre: METRE });
    const n = guns.batteries.length;
    // (the first turn crews the beam guns: a foe off the beam)
    const once = guns.step(0, 1 / 30, { at: [0, 0, 0], q: level, targets: [foe('t', [20, 2, 0], { size: 5 })] });
    expect(once.length).toBeLessThanOrEqual(Math.ceil(n * GUNS.share));
    expect(once.length).toBeGreaterThan(0);
  });

  it('locks a battery that runs hot and lets it fire again once it has cooled', () => {
    const guns = createCapitalGuns({ length: LENGTH, metre: METRE });
    fight(guns, [foe('t', [0, 10, 0])], 3, { dt: 1 / 60 });
    const pd = guns.batteries.filter((b) => b.kind === 'defence');
    expect(pd.some((b) => b.heat > 0)).toBe(true);
    // (left to cool with nothing to shoot, every one is cool and unlocked)
    for (let t = 3; t < 30; t += 1 / 30) guns.step(t, 1 / 30, { at: [0, 0, 0], q: level, targets: [] });
    for (const b of guns.batteries) expect(b.locked).toBe(false);
  });

  it('leads a crossing target: aims where it will be, not where it is', () => {
    const guns = createCapitalGuns({ length: LENGTH, metre: METRE });
    const shots = fight(guns, [foe('x', [20, 0, 0], { size: 5, vel: [0, 0, -6] })], 1);
    const heavy = shots.find((s) => s.kind === 'heavy');
    expect(heavy.at[2]).toBeLessThan(-0.5); // (ahead of it along its way)
  });

  it('keeps each bolt in flight as a glow till it gets there', () => {
    const guns = createCapitalGuns({ length: LENGTH, metre: METRE });
    const shots = guns.step(0, 1 / 30, { at: [0, 0, 0], q: level, targets: [foe('t', [20, 0, 0], { size: 5 })] });
    expect(shots.length).toBeGreaterThan(0);
    const t = Math.max(...shots.map((s) => s.t));
    expect(guns.glows(Math.min(...shots.map((s) => s.t)) / 2).length).toBe(shots.length);
    guns.step(t + 0.1, 1 / 30, { at: [0, 0, 0], q: level, targets: [] });
    expect(guns.glows(t + 0.1)).toEqual([]);
  });
});

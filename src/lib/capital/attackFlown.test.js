import { describe, expect, it } from 'vitest';
import { ATTACK, capitalAttack, standOffAt } from './attackFlown';

const still = () => 0.5; // (no scatter: rand at the middle)
const flown = (over = {}) => ({ at: [0, 0, 0], velocity: [0, 0, 0], radius: 50, side: [1, 0, 0], ...over });

describe('capital ships coming for a flown capital ship', () => {
  it('fires on the flown ship from within range, and not from beyond it', () => {
    const near = { id: 'a', at: [3000, 0, 0] };
    const far = { id: 'b', at: [ATTACK.range + 500, 0, 0] };
    const shots = capitalAttack([near, far], flown(), 0.1, { rand: still });
    expect(shots.map((s) => s.by)).toEqual(['a']);
    // straight at it, the shot's way back toward the flown ship
    expect(shots[0].dir[0]).toBeCloseTo(-1, 6);
    expect(shots[0].speed).toBe(ATTACK.speed);
  });

  it('fires once a reload, not every frame', () => {
    const foe = { id: 'a', at: [3000, 0, 0] };
    let n = 0;
    for (let t = 0; t < ATTACK.reload * 3 - 0.05; t += 0.1) n += capitalAttack([foe], flown(), 0.1, { rand: still }).length;
    expect(n).toBe(3);
  });

  it('fires from its gun nearest the flown ship', () => {
    const foe = { id: 'a', at: [3000, 0, 0], guns: [[3200, 0, 0], [2900, 10, 0], [3000, 0, 400]] };
    const [shot] = capitalAttack([foe], flown(), 0.1, { rand: still });
    expect(shot.from).toEqual([2900, 10, 0]);
  });

  it('leads a moving flown ship: the shot is laid ahead of where it is', () => {
    const foe = { id: 'a', at: [3000, 0, 0] };
    const [shot] = capitalAttack([foe], flown({ velocity: [0, 0, -100] }), 0.1, { rand: still });
    expect(shot.dir[2]).toBeLessThan(-0.05);
  });

  it('scatters its shots within the flown ship’s size, a near miss now and then', () => {
    const foe = { id: 'a', at: [3000, 0, 0] };
    const offs = [0, 1].map((r) => {
      foe.wait = 0;
      const [s] = capitalAttack([foe], flown(), 0.1, { rand: () => r });
      // where the shot passes the flown ship's plane (x = 0)
      const t = -3000 / s.dir[0];
      return Math.hypot(s.dir[1] * t, s.dir[2] * t);
    });
    for (const o of offs) expect(o).toBeLessThanOrEqual(50 * ATTACK.spread * Math.sqrt(2) * 1.02); // (the scatter is a cube: along the line too, so a little wider where it crosses)
    expect(offs.some((o) => o > 1)).toBe(true);
  });

  it('holds on the flown ship’s beam, on the side it is already on, at its stand-off', () => {
    const d = ATTACK.standOff * ATTACK.range;
    expect(standOffAt({ at: [500, 0, 900] }, flown())).toEqual([d, 0, 0]);
    expect(standOffAt({ at: [-500, 0, -900] }, flown())).toEqual([-d, 0, 0]);
  });
});

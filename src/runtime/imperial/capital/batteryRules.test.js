import { describe, expect, it } from 'vitest';
import { KINDS, fire } from '../../../lib/capital/batteries';
import { createShip, damage } from '../../../lib/capital/orders';
import { addFoe, createBattle } from './battle';
import { gaugeOf, lookOf, markedFoe, nextBattery, turnOf } from './batteryRules';

describe('the gunner’s seat', () => {
  it('reads the eye’s turn as a way in the ship’s frame, and back', () => {
    lookOf(0, 0).forEach((v, i) => expect(v).toBeCloseTo([0, 0, -1][i], 9));
    // three turns a camera to port as its yaw grows: a starboard gun's eye is at −π/2
    lookOf(-Math.PI / 2, 0).forEach((v, i) => expect(v).toBeCloseTo([1, 0, 0][i], 9));
    const t = turnOf(lookOf(0.7, -0.2));
    expect(t.yaw).toBeCloseTo(0.7, 9);
    expect(t.pitch).toBeCloseTo(-0.2, 9);
  });

  it('moves on to the next battery that still works', () => {
    let ship = createShip({ length: 1600 });
    const ids = Object.keys(ship.batteries);
    expect(nextBattery(ship, ids[0])).toBe(ids[1]);
    expect(nextBattery(ship, ids[0], -1)).toBe(ids.at(-1));
    ship = damage(ship, `battery:${ids[1]}`, 1000);
    expect(nextBattery(ship, ids[0])).toBe(ids[2]);
  });

  it('reads the gun’s heat and how much of its reload is left', () => {
    const b = fire(createShip({ length: 1600 }).batteries['heavy-s1'], 10);
    expect(gaugeOf(b, 10)).toEqual({ heat: KINDS.heavy.heat / KINDS.heavy.heatMax, locked: false, reload: 1 });
    expect(gaugeOf(b, 12).reload).toBeCloseTo(0.5, 9);
    expect(gaugeOf(b, 99).reload).toBe(0);
  });

  it('marks the foe the gunner looks nearest at, of the kind the gun is for', () => {
    const battle = createBattle();
    addFoe(battle, { id: 'ship', kind: 'moncal', at: [3000, 0, 0], radius: 300, hull: 1 });
    addFoe(battle, { id: 'ship2', kind: 'corvette', at: [3000, 0, -900], radius: 50, hull: 1 });
    addFoe(battle, { id: 'fighter', kind: 'xwing', small: true, at: [2900, 50, 0], radius: 8, hull: 1 });
    expect(markedFoe(battle, [0, 0, 0], [1, 0, 0]).id).toBe('ship');
    expect(markedFoe(battle, [0, 0, 0], [1, 0, 0], { small: true }).id).toBe('fighter');
    expect(markedFoe(battle, [0, 0, 0], [0.96, 0, -0.28]).id).toBe('ship2');
    expect(markedFoe(battle, [0, 0, 0], [-1, 0, 0])).toBeNull();
  });
});

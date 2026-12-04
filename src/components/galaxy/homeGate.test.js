import { describe, expect, it } from 'vitest';
import { HOME_GATE, gateSolid, gateSpot, homeNoteDue, intoGate, throughGate } from './homeGate';
import { SYSTEMS, reachOf } from './systems';
import { placesOf, spaceGoals } from './places';
import { EDGE, atGoal, makeSpace } from './space';

// a system's solids as far as pure numbers know them: its planet, its places and its space level's
const solidsOf = (sys) => [{ id: 'planet', at: [0, 0, 0], r: sys.body?.r ?? 0.01, reach: reachOf(sys), goal: true, planet: true }, ...placesOf(sys), ...spaceGoals(sys.id)];

describe('gateSpot', () => {
  it('hangs the gate in every system, clear of the planet, its places and its edge', () => {
    for (const sys of SYSTEMS) {
      const solids = solidsOf(sys);
      const at = gateSpot(sys, solids);
      const out = Math.hypot(at[0], at[2]);
      expect(out, sys.id).toBeGreaterThan(519.99); // (520, to the rounding)
      expect(out, sys.id).toBeLessThan(EDGE - 400);
      for (const o of solids) expect(Math.hypot(at[0] - o.at[0], at[1] - o.at[1], at[2] - o.at[2]) - (o.reach ?? o.r) - HOME_GATE.reach, `${sys.id} ${o.id}`).toBeGreaterThanOrEqual(70);
    }
  });
  it('is the same every visit, and its own in each system', () => {
    const [a, b] = SYSTEMS;
    expect(gateSpot(a, solidsOf(a))).toEqual(gateSpot(a, solidsOf(a)));
    expect(gateSpot(a, solidsOf(a))).not.toEqual(gateSpot(b, solidsOf(b)));
  });
  it('goes round or further out when something is in the way, and takes the roomiest spot when nothing is clear', () => {
    const sys = SYSTEMS[0];
    const open = gateSpot(sys, solidsOf(sys));
    const blocked = gateSpot(sys, [...solidsOf(sys), { id: 'hulk', at: open, r: 60, reach: 90 }]);
    expect(Math.hypot(blocked[0] - open[0], blocked[1] - open[1], blocked[2] - open[2])).toBeGreaterThan(90 + HOME_GATE.reach + 70 - 1);
    const walled = gateSpot(sys, [{ id: 'wall', at: [0, 0, 0], r: 5000, reach: 5000 }]);
    expect(walled.every(Number.isFinite)).toBe(true);
  });
  it('never counts itself as in the way', () => {
    const sys = SYSTEMS[1];
    const solids = solidsOf(sys);
    const at = gateSpot(sys, solids);
    expect(gateSpot(sys, [...solids, gateSolid(at)])).toEqual(at);
  });
});

describe('the gate in the system', () => {
  const sys = SYSTEMS[0];
  const gate = gateSolid(gateSpot(sys, solidsOf(sys)));
  it('is a goal the autopilot knows, not solid, flown into', () => {
    const space = makeSpace([...solidsOf(sys), gate]);
    expect(space.goals[HOME_GATE.id]).toBe(gate);
    expect(gate.r).toBeLessThan(0.1);
    expect(gate.into).toBe(true);
    expect(atGoal({ x: gate.at[0] + HOME_GATE.reach, y: gate.at[1], z: gate.at[2] }, space.goals)).toBe(HOME_GATE.id);
    expect(atGoal({ x: gate.at[0] + 200, y: gate.at[1], z: gate.at[2] }, space.goals)).toBeNull();
  });
  it('takes the autopilot to its middle, nose on it', () => {
    const ship = { x: gate.at[0] + 100, y: 0, z: gate.at[2] - 40 };
    const to = intoGate(gate, ship);
    expect([to.x, to.y, to.z]).toEqual(gate.at);
    // (a ship's nose is (-sin, -cos) of its heading, universe/ship.js's forward: along the way to the gate)
    const d = Math.hypot(gate.at[0] - ship.x, gate.at[2] - ship.z);
    expect(-Math.sin(to.heading)).toBeCloseTo((gate.at[0] - ship.x) / d, 10);
    expect(-Math.cos(to.heading)).toBeCloseTo((gate.at[2] - ship.z) / d, 10);
  });
});

describe('throughGate', () => {
  const gate = gateSolid([100, 20, -300]);
  const p = (x, y, z) => ({ x, y, z });
  it('is through when the step passes its mouth, from any side', () => {
    expect(throughGate(p(100, 20, -260), p(100, 20, -340), gate)).toBe(true); // (a fast step, clean through)
    expect(throughGate(p(60, 20, -300), p(96, 22, -300), gate)).toBe(true);
    expect(throughGate(p(100, 60, -300), p(100, 25, -300), gate)).toBe(true);
  });
  it('is not for a pass wide of the ring, a step short of it, or one going away', () => {
    expect(throughGate(p(100 + HOME_GATE.r, 20, -260), p(100 + HOME_GATE.r, 20, -340), gate)).toBe(false); // (on the ring itself: outside the mouth)
    expect(throughGate(p(100, 20, -200), p(100, 20, -320 + 2 * HOME_GATE.r + 40), gate)).toBe(false);
    expect(throughGate(p(100, 20, -340), p(100, 20, -400), gate)).toBe(false);
  });
  it('is not without a step or a gate', () => {
    expect(throughGate(null, p(100, 20, -300), gate)).toBe(false);
    expect(throughGate(p(100, 20, -300), p(100, 20, -300), null)).toBe(false);
    expect(throughGate(p(100, 20, -300), p(100, 20, -300), gate)).toBe(true); // (stood in it: through)
  });
});

describe('the note on the way home', () => {
  it('is due once a visit', () => {
    expect(homeNoteDue(null)).toBe(true);
    expect(homeNoteDue('1')).toBe(false);
  });
  it('names the gate with the map’s word for where it goes', () => {
    expect(HOME_GATE.line).toMatch(/the universe$/);
    expect(HOME_GATE.to).toBe('/universe/starwars');
  });
});

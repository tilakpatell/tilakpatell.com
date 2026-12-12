import { describe, expect, it } from 'vitest';
import { GATE_BEHIND, HOME_GATE, gateBehind, gateSolid, gateSpot, homeNoteDue, intoGate, throughGate } from './homeGate';
import { SYSTEMS, arrival, reachOf } from './systems';
import { placesOf, spaceGoals } from './places';
import { EDGE, atGoal, makeSpace } from './space';
import { noseOf } from '../universe/ship';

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

describe('gateSpot, in view of where you come out', () => {
  const DEG = Math.PI / 180;
  // where the gate is from `seen`, as the pilot sees it: across from the nose (on the planet), and up from the level
  const seenAs = (a, at) => {
    const [dx, dy, dz] = [at[0] - a.x, at[1] - a.y, at[2] - a.z];
    const l = Math.hypot(a.x, a.z);
    const [fx, fz] = [-a.x / l, -a.z / l];
    return { yaw: Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz), pitch: Math.atan2(dy, Math.hypot(dx, dz)), off: Math.hypot(dx, dy, dz) };
  };
  const hang = (sys, aspect, extra = []) => {
    const a = arrival(sys, null, () => 0.5, aspect);
    const solids = [...solidsOf(sys), ...extra];
    return { a, solids, at: gateSpot(sys, solids, { at: [a.x, a.y, a.z], aspect, fov: 34 }) };
  };
  // (the chase camera looks 12° under the level, its lens 34° high: planetArrival.js)
  const onScreen = ({ yaw, pitch }, aspect, edge = 0) => {
    const h = Math.atan(Math.tan(17 * DEG) * aspect);
    return Math.abs(yaw) < h - edge && pitch > -12 * DEG - 17 * DEG + edge && pitch < -12 * DEG + 17 * DEG - edge;
  };

  it('hangs it on a wide screen beside the planet as you come out, right of it, out past its moment and clear of everything', () => {
    for (const sys of SYSTEMS) {
      const { a, solids, at } = hang(sys, 16 / 9);
      const seen = seenAs(a, at);
      const planet = Math.asin(Math.min(1, (sys.body?.r ?? 0) / Math.hypot(a.x, a.y, a.z)));
      expect(onScreen(seen, 16 / 9, 2 * DEG), sys.id).toBe(true);
      expect(seen.yaw, sys.id).toBeGreaterThan(planet + 3 * DEG); // (off its limb, to the right)
      expect(Math.hypot(...at), sys.id).toBeGreaterThan(519.99);
      expect(Math.hypot(...at), sys.id).toBeLessThan(EDGE - 400);
      for (const o of solids) expect(Math.hypot(at[0] - o.at[0], at[1] - o.at[1], at[2] - o.at[2]) - (o.reach ?? o.r) - HOME_GATE.reach, `${sys.id} ${o.id}`).toBeGreaterThanOrEqual(70);
    }
  });
  it('hangs it on a phone’s screen too, where there’s much less room beside the planet', () => {
    for (const sys of SYSTEMS) {
      const { a, at } = hang(sys, 0.46);
      expect(onScreen(seenAs(a, at), 0.46, 0.5 * DEG), sys.id).toBe(true);
    }
  });
  it('is the same from the same place, and comes nearer than a big planet’s far side when you come out far off it', () => {
    const endor = SYSTEMS.find((s) => s.id === 'endor');
    expect(hang(endor, 16 / 9).at).toEqual(hang(endor, 16 / 9).at);
    const { a, at } = hang(endor, 16 / 9);
    expect(seenAs(a, at).off).toBeLessThan(Math.hypot(a.x, a.y, a.z));
  });
  it('keeps out from in front of or behind something big, a Death Star say, and goes to the other side', () => {
    const sys = SYSTEMS[0];
    const open = hang(sys, 16 / 9);
    // (a Death Star half-way along the line of sight, a long way clear of the spot itself)
    const mid = [(open.a.x + open.at[0]) / 2, (open.a.y + open.at[1]) / 2, (open.a.z + open.at[2]) / 2];
    const blocked = hang(sys, 16 / 9, [{ id: 'deathstar', at: mid, r: 30, reach: 40 }]);
    expect(seenAs(blocked.a, blocked.at).yaw).toBeLessThan(0);
    expect(onScreen(seenAs(blocked.a, blocked.at), 16 / 9)).toBe(true);
    // (and a pebble in the way is no matter)
    expect(hang(sys, 16 / 9, [{ id: 'rock', at: mid, r: 4, reach: 4 }]).at).toEqual(open.at);
  });
  it('goes back to the system’s own bearing when there’s no room in view', () => {
    const sys = SYSTEMS[0];
    const a = arrival(sys, null, () => 0.5, 16 / 9);
    const wall = [...solidsOf(sys), { id: 'shell', at: [a.x, a.y, a.z], r: 4, reach: 1600 }];
    expect(gateSpot(sys, wall, { at: [a.x, a.y, a.z], aspect: 16 / 9 })).toEqual(gateSpot(sys, wall));
  });
});

describe('gateBehind, come out of the gate itself', () => {
  const room = (at, solids) => Math.min(...solids.map((o) => Math.hypot(at[0] - o.at[0], at[1] - o.at[1], at[2] - o.at[2]) - (o.reach ?? o.r) - HOME_GATE.reach));
  it('hangs it straight behind the ship in every system, its mouth just clear of the ship, and clear of everything solid', () => {
    for (const sys of SYSTEMS) {
      const a = arrival(sys, null, () => 0.5, 16 / 9);
      const solids = solidsOf(sys);
      const at = gateBehind(a, solids);
      expect(at, sys.id).not.toBeNull();
      const n = noseOf(a);
      const off = [at[0] - a.x, at[1] - a.y, at[2] - a.z];
      expect(Math.hypot(...off), sys.id).toBeCloseTo(GATE_BEHIND.dist, 9);
      expect((off[0] * n[0] + off[1] * n[1] + off[2] * n[2]) / GATE_BEHIND.dist, sys.id).toBeCloseTo(-1, 9); // (along −nose)
      expect(room(at, solids), sys.id).toBeGreaterThanOrEqual(GATE_BEHIND.clear);
    }
  });
  it('stands the ship just outside its mouth, so flying on takes it away and not home, and backing into it does', () => {
    const a = { x: 300, y: 40, z: -200, heading: 0.9, pitch: 0 };
    const gate = gateSolid(gateBehind(a, []));
    const n = noseOf(a);
    const on = (k) => ({ x: a.x + n[0] * k, y: a.y + n[1] * k, z: a.z + n[2] * k });
    expect(GATE_BEHIND.dist).toBeGreaterThan(HOME_GATE.r * HOME_GATE.mouth);
    expect(GATE_BEHIND.dist).toBeLessThan(HOME_GATE.r * 1.2); // (by the rim: the chase camera starts right at the mouth)
    expect(throughGate(a, on(46 / 60), gate)).toBe(false);
    expect(throughGate(a, on(-4), gate)).toBe(true);
  });
  it('follows the nose up or down too', () => {
    const a = { x: 0, y: 0, z: 400, heading: 0, pitch: 0.4 };
    const at = gateBehind(a, []);
    expect(at[1]).toBeCloseTo(-Math.sin(0.4) * GATE_BEHIND.dist, 9);
  });
  it('is none where something solid is in the way, so the scene hangs it in view instead; never in its own way', () => {
    const a = { x: 300, y: 40, z: -200, heading: 0.9, pitch: 0 };
    const at = gateBehind(a, []);
    expect(gateBehind(a, [{ id: 'hulk', at, r: 30, reach: 40 }])).toBeNull();
    expect(gateBehind(a, [gateSolid(at)])).toEqual(at);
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

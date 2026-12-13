import { describe, expect, it } from 'vitest';
import { PLAN, RISE, crossesDoors, groundAt } from './plan';
import { createPress } from '../../../../lib/press';
import { WALK, look, startWalk, stepWalk } from './walk';

const world = (open = true) => ({ groundAt, blocked: (x0, z0, x1, z1) => !open && crossesDoors(z0, z1) });
const run = (s, input, seconds, w = world()) => {
  for (let t = 0; t < seconds; t += 1 / 60) s = stepWalk(s, input, 1 / 60, w);
  return s;
};

describe('the walk at the Citadel', () => {
  it('climbs the causeway from the shelf to the doors, the ground under every step', () => {
    let s = startWalk(PLAN.spawn, 0);
    s = run(s, { forward: 1, run: true }, 40);
    expect(s.z).toBeLessThan(PLAN.doors.z);
    expect(s.y).toBe(RISE);
  });

  it('will not walk off the shelf’s edge', () => {
    let s = startWalk({ x: 0, z: 0 }, Math.PI / 2); // facing west
    s = run(s, { forward: 1, run: true }, 10);
    expect(s.x).toBeGreaterThanOrEqual(PLAN.shelf.x[0]);
    expect(groundAt(s.x, s.z)).toBe(0);
  });

  it('is held at the doors while they are shut', () => {
    let s = startWalk({ x: 0, z: PLAN.doors.z + 6, y: RISE }, 0);
    s = run(s, { forward: 1 }, 6, world(false));
    expect(s.z).toBeGreaterThan(PLAN.doors.z);
  });

  it('jumps and comes down where it stood', () => {
    let s = startWalk({ x: 0, z: 0 }, 0);
    s = stepWalk(s, { jump: true }, 1 / 60, world());
    expect(s.air).toBe(true);
    let top = 0;
    for (let i = 0; i < 120; i++) {
      s = stepWalk(s, {}, 1 / 60, world());
      top = Math.max(top, s.y);
    }
    expect(top).toBeCloseTo((WALK.jump * WALK.jump) / (2 * WALK.gravity), 0);
    expect(s.air).toBe(false);
    expect(s.y).toBe(0);
  });

  it('jumps a moment after running off a ledge, as the module drives the press, and never twice', () => {
    const ledge = { groundAt: (x) => (x < 0 ? 0 : -50) };
    const hop = createPress();
    const step = (s, press = false) => {
      if (press) hop.press();
      hop.ground(!s.air, 1 / 60);
      return stepWalk(s, { forward: 1, run: true, jump: hop.take(), coyote: true }, 1 / 60, ledge);
    };
    let s = startWalk({ x: -3, z: 0 }, -Math.PI / 2); // facing east, toward the edge
    while (!s.air) s = step(s);
    expect(s.vy).toBeLessThanOrEqual(0); // off the edge, falling
    s = step(s, true); // pressed just after: the coyote time takes it
    expect(s.vy).toBeGreaterThan(0);
    const up = s.vy;
    s = step(s, true); // a second press in the air does nothing
    expect(s.vy).toBeLessThan(up);
    // and without the press's say, no jump from the air
    const fall = stepWalk({ ...s, vy: -1 }, { jump: true }, 1 / 60, ledge);
    expect(fall.vy).toBeLessThan(0);
  });

  it('turns by a drag and keeps its look within limits', () => {
    const s = look(startWalk({ x: 0, z: 0 }, 0), 100, 10000);
    expect(s.yaw).toBeCloseTo(-100 * WALK.turn);
    expect(s.pitch).toBe(WALK.pitch[0]);
  });
});

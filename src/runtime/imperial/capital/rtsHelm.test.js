import { afterEach, describe, expect, it } from 'vitest';
import { release } from '../../../lib/capital/flown';
import { THINK } from './officer';
import { POSE, fleet, shipState, run, given } from './fixtures/rts';
import { courseFor, createRtsState, issueOrder, MANEUVERS, stepRts } from './rtsRules';
import { createWatch } from './watch';

afterEach(() => release('destroyer'));

describe('the ship’s orders the plot asks for', () => {
  it('lay her batteries on the focused ship, once', () => {
    const rts = createRtsState();
    const battle = fleet();
    const ship = shipState();
    issueOrder(rts, { type: 'focus', foeId: 'moncal-1' }, { battle });
    const { orders } = run(rts, battle, 2, { ship, battleToo: false, each: given(ship) });
    expect(orders.filter((o) => o.type === 'target')).toEqual([{ type: 'target', id: 'moncal-1' }]);
    issueOrder(rts, { type: 'focus', foeId: null });
    expect(run(rts, battle, 1, { ship, battleToo: false }).orders.filter((o) => o.type === 'target')[0]).toEqual({ type: 'target', id: null });
  });

  it('take her guns apart one after another when the turrets are named', () => {
    const rts = createRtsState();
    const battle = fleet();
    const ship = shipState();
    const go = () => run(rts, battle, THINK + 0.1, { ship, battleToo: false, each: given(ship) });
    issueOrder(rts, { type: 'focus', foeId: 'moncal-1', subsystem: 'turrets' }, { battle });
    go();
    expect(ship).toMatchObject({ target: 'moncal-1', targetPart: 'gun:0' });
    battle.foes[0].gunHealth[0] = 0;
    go();
    expect(ship.targetPart).toBe('gun:1');
    battle.foes[0].gunHealth[1] = 0;
    go();
    // (none left: the whole ship, and the plot says so)
    expect(ship).toMatchObject({ target: 'moncal-1', targetPart: null });
    expect(rts.focus).toEqual({ foeId: 'moncal-1', subsystem: 'hull' });
  });

  it('take up a target the command station gave by its own keys', () => {
    const rts = createRtsState();
    const battle = fleet();
    const ship = shipState({ target: 'corvette-2' });
    const go = () => run(rts, battle, THINK + 0.1, { ship, battleToo: false }).orders.filter((o) => o.type === 'target');
    expect(go()).toEqual([]);
    expect(rts.focus).toEqual({ foeId: 'corvette-2', subsystem: 'hull' });
    Object.assign(ship, { target: 'moncal-1', targetPart: 'gun:1' });
    expect(go()).toEqual([]);
    expect(rts.focus).toEqual({ foeId: 'moncal-1', subsystem: 'turrets' });
    ship.target = null;
    go();
    expect(rts.focus).toBe(null);
  });

  it('steer her as the manoeuvre asks, a few times a second and only when the course changes', () => {
    const rts = createRtsState();
    const battle = fleet();
    const ship = shipState({ course: { yaw: 0.5, pitch: 0, throttle: 0.6 } });
    const all = run(rts, battle, 3, { ship, battleToo: false, each: given(ship) });
    expect(all.orders).toEqual([{ type: 'course', yaw: 0, pitch: 0, throttle: 0 }]);
    issueOrder(rts, { type: 'focus', foeId: 'moncal-1' }, { battle });
    issueOrder(rts, { type: 'maneuver', mode: 'advance' });
    // (the new manoeuvre is steered at once, not at the next thought)
    const first = stepRts(rts, { battle, ship, shipPose: POSE, dt: 0.05 });
    expect(first.orders).toContainEqual({ type: 'course', yaw: 1, pitch: 0, throttle: MANEUVERS.advance.throttle });
  });

  it('are taken by the ship from her command station', () => {
    const w = createWatch();
    w.spawn('command');
    const rts = createRtsState();
    const battle = fleet();
    issueOrder(rts, { type: 'focus', foeId: 'moncal-1', subsystem: 'turrets' }, { battle });
    issueOrder(rts, { type: 'maneuver', mode: 'advance' });
    for (let i = 0; i < 24; i++) {
      w.step(0.05);
      for (const o of stepRts(rts, { battle, ship: w, dt: 0.05 }).orders) expect(w.give(o)).toEqual({ ok: true, why: null });
    }
    expect(w.ship()).toMatchObject({ target: 'moncal-1', targetPart: 'gun:0', course: { yaw: 1, throttle: 1 } });
  });
});

describe('the helm’s course for a manoeuvre', () => {
  const ahead = { at: [0, 0, 0], yaw: Math.PI / 2, pitch: 0 };
  const moncal = [5000, 0, 0];

  it('holds: all stop, and a ship nose up brought level', () => {
    expect(courseFor('hold', { pose: POSE, target: moncal })).toEqual({ yaw: 0, pitch: 0, throttle: 0 });
    expect(courseFor('hold', { pose: { at: [0, 0, 0], yaw: 0, pitch: 0.3 } }).pitch).toBe(-1);
    expect(courseFor('hold', { pose: { at: [0, 0, 0], yaw: 0, pitch: -0.05 } }).pitch).toBe(0.25);
  });

  it('advances: the bow onto her, full ahead, and stopped once close', () => {
    expect(courseFor('advance', { pose: POSE, target: moncal })).toEqual({ yaw: 1, pitch: 0, throttle: MANEUVERS.advance.throttle });
    expect(courseFor('advance', { pose: ahead, target: moncal })).toEqual({ yaw: 0, pitch: 0, throttle: MANEUVERS.advance.throttle });
    expect(courseFor('advance', { pose: ahead, target: [5000, 0, 520] }).yaw).toBe(0.25);
    expect(courseFor('advance', { pose: ahead, target: [5000, 0, -520] }).yaw).toBe(-0.25);
    expect(courseFor('advance', { pose: { ...ahead, at: [5000 - MANEUVERS.advance.close + 200, 0, 0] }, target: moncal })).toMatchObject({ yaw: 0, throttle: 0 });
    // (nobody to close on: steady as she goes)
    expect(courseFor('advance', { pose: POSE })).toEqual({ yaw: 0, pitch: 0, throttle: MANEUVERS.advance.throttle });
  });

  it('brings a beam onto her for a broadside', () => {
    // (dead ahead she is brought round to starboard: the helm goes to port)
    expect(courseFor('broadside', { pose: ahead, target: moncal })).toEqual({ yaw: -1, pitch: 0, throttle: MANEUVERS.broadside.throttle });
    expect(courseFor('broadside', { pose: POSE, target: moncal }).yaw).toBe(0);
    expect(courseFor('broadside', { pose: POSE, target: [-5000, 0, 0] }).yaw).toBe(0);
    // (on the port quarter: the helm to port brings her forward onto the port beam)
    expect(courseFor('broadside', { pose: POSE, target: [-3000, 0, 3000] }).yaw).toBe(-1);
    expect(courseFor('broadside', { pose: POSE }).throttle).toBe(0);
  });

  it('weaves when evasive: the helm over and back, each tack its time', () => {
    const tack = MANEUVERS.evasive.weave;
    expect(courseFor('evasive', { pose: POSE, t: 0 })).toEqual({ yaw: 1, pitch: 0, throttle: MANEUVERS.evasive.throttle });
    expect(courseFor('evasive', { pose: POSE, t: tack - 0.01 }).yaw).toBe(1);
    expect(courseFor('evasive', { pose: POSE, t: tack + 0.01 }).yaw).toBe(-1);
    expect(courseFor('evasive', { pose: POSE, t: 2 * tack + 0.01 }).yaw).toBe(1);
    expect(courseFor('ram', { pose: POSE })).toBe(null);
  });
});

import { describe, expect, it } from 'vitest';
import { DEFAULTS, steerInput, throttleMem } from './controls';

// The pilot's hands, every map's alike (flightRig.js): what steerInput makes of them
const hands = (o = {}) => ({ keys: {}, ease: { turn: 0, climb: 0 }, pointOut: { turn: 0, climb: 0 }, throttle: throttleMem(), c: DEFAULTS, dt: 1 / 60, ...o });

describe('steerInput', () => {
  it('flies the keys as the settings have them, the arrows eased in', () => {
    const held = steerInput(hands({ keys: { up: true, right: true, d: true } }));
    expect(held.throttle).toBe(1);
    expect(held.roll).toBe(1); // (A and D roll, as they come)
    expect(held.turn).toBeGreaterThan(0);
    expect(held.turn).toBeLessThan(1); // (a tap nudges the nose: easeKeys)
    expect(held).toMatchObject({ boost: false, turnRate: 1, pitchRate: 1, rollRate: 1, level: DEFAULTS.level, assist: DEFAULTS.flightAssist });
  });

  it('adds a controller, the climb button and the touch stick, each held to its throw', () => {
    const pad = { throttle: 0.5, turn: 0.75, climb: 0, roll: 0, strafe: 0 };
    const out = steerInput(hands({ keys: { up: true }, pad, climb: 1, stick: { on: true, dx: 999, dy: 0, pointer: 'touch' } }));
    expect(out.throttle).toBe(1); // (W and the stick's half: held to all of it)
    expect(out.turn).toBe(1);
    expect(out.climb).toBe(1);
  });

  it('lets an arrow key have its way back from a mouse drag at once', () => {
    const point = { yaw: 0.4, pitch: 0.2, held: true, left: 0 };
    steerInput(hands({ keys: { right: true }, point }));
    expect(point.yaw).toBe(0);
    expect(point.pitch).toBe(0.2);
  });

  it('takes a power’s hand on the turns, and the boost as it’s held', () => {
    const out = steerInput(hands({ keys: { left: true }, boost: true, mods: { turn: 0.5, agility: 2 } }));
    expect(out.boost).toBe(true);
    expect(out.turn).toBeLessThan(0);
    expect(out.turn).toBeGreaterThanOrEqual(-0.5);
    expect(out.turnRate).toBe(2);
  });

  it('holds a set throttle when the settings say, and lets it go when they don’t', () => {
    const mem = throttleMem();
    const c = { ...DEFAULTS, throttle: 'set' };
    const once = steerInput(hands({ keys: { up: true }, throttle: mem, c }));
    expect(once.throttle).toBe(0.25); // (a press: a step up)
    const after = steerInput(hands({ keys: {}, throttle: mem, c }));
    expect(after.throttle).toBe(0.25); // (let go of W: it holds)
    steerInput(hands({ keys: {}, throttle: mem }));
    expect(mem.set).toBe(0); // (the settings back to hold: the set speed let go)
  });
});

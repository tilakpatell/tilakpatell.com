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

  it('clears a mouse drag aim only when an arrow key opposes that axis, and banks gently into pointer turns', () => {
    const point = { yaw: 0.4, pitch: 0.2, held: true, left: 0 };
    const same = steerInput(hands({ keys: { right: true }, point }));
    expect(point.yaw).toBe(0.4);
    expect(point.pitch).toBe(0.2);
    expect(same.roll).toBeGreaterThan(0);
    steerInput(hands({ keys: { left: true }, point }));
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

  it('slides with the touch screen’s slide rocker, as A and D do at Strafe', () => {
    expect(steerInput(hands({ strafe: 1 })).strafe).toBe(1);
    expect(steerInput(hands({ strafe: -1, keys: { a: true }, c: { ...DEFAULTS, ad: 'strafe' } })).strafe).toBe(-1); // (held to its throw)
    expect(steerInput(hands({})).strafe).toBe(0);
  });

  it('at Set it, the touch stick’s up nudges the set speed rather than adding its own throttle', () => {
    const mem = throttleMem();
    const c = { ...DEFAULTS, throttle: 'set' };
    const up = { on: true, dx: 0, dy: -999, pointer: 'touch' };
    let out;
    for (let i = 0; i < 60; i++) out = steerInput(hands({ stick: up, throttle: mem, c }));
    expect(out.throttle).toBeCloseTo(0.6, 5); // (a second all the way up: THROTTLE_SET.pad, not all of it at once)
    expect(mem.nudging).toBe(true);
    const lifted = steerInput(hands({ stick: null, throttle: mem, c }));
    expect(lifted.throttle).toBeCloseTo(0.6, 5); // (the thumb lifted: held)
    expect(mem.nudging).toBe(false);
  });

  it('at Hold W, the touch stick is the throttle while it’s held, as it always was', () => {
    const up = { on: true, dx: 0, dy: -999, pointer: 'touch' };
    expect(steerInput(hands({ stick: up })).throttle).toBe(1);
    expect(steerInput(hands({ stick: null })).throttle).toBe(0);
  });

  it('with Drag up and down at Pitch, the stick sets no speed: it tips the nose', () => {
    const mem = throttleMem();
    const c = { ...DEFAULTS, throttle: 'set', dragUp: 'pitch' };
    const out = steerInput(hands({ stick: { on: true, dx: 0, dy: -999, pointer: 'touch' }, throttle: mem, c }));
    expect(out.throttle).toBe(0);
    expect(out.climb).toBe(1);
    expect(mem.set).toBe(0);
  });
});

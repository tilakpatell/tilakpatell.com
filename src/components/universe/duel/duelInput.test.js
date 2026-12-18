import { describe, expect, it } from 'vitest';
import { createDuelInput, readPad } from './duelInput';

const pad = (buttons = {}, axes = [0, 0, 0, 0]) => ({ connected: true, axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: Boolean(buttons[i]), value: buttons[i] ? 1 : 0 })) });

describe('the duel read from a pad', () => {
  it('walks on the left stick past its dead zone, forward up', () => {
    expect(readPad(pad({}, [0.1, -0.1, 0, 0])).move).toBe(0);
    const r = readPad(pad({}, [1, -1, 0.5, 0]));
    expect(r.move).toBeCloseTo(1);
    expect(r.strafe).toBeCloseTo(1);
    expect(r.turn).toBeGreaterThan(0);
  });

  it('counts a press once: a dodge held is one dodge, a strike is its down and its up', () => {
    const was = {};
    expect(readPad(pad({ 1: 1 }), was).dodge).toBe(true);
    expect(readPad(pad({ 1: 1 }), was).dodge).toBe(false);
    expect(readPad(pad({ 2: 1 }), was).strike).toBe('down');
    expect(readPad(pad({ 2: 1 }), was).strike).toBe(null);
    expect(readPad(pad({}), was).strike).toBe('up');
    expect(readPad(pad({ 6: 1 }), was).block).toBe(true);
    expect(readPad(pad({ 15: 1 }), was).form).toBe(1);
  });

  it('is nothing without a pad', () => {
    expect(readPad(null)).toBe(null);
  });
});

describe('the duel read from keys', () => {
  const keys = (held) => (code) => Number(held.includes(code));
  // (a window of its own: an event target and key events with a code)
  const window = new EventTarget();
  const key = (type, code) => Object.assign(new Event(type, { cancelable: true }), { code });
  const press = (code, type = 'keydown') => window.dispatchEvent(key(type, code));

  it('takes the fight keys before anything else, and Esc stops', () => {
    let stopped = 0;
    const input = createDuelInput({ target: window, onStop: () => stopped++ });
    const e = key('keydown', 'KeyE');
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    expect(input.read({ key: keys([]) }).push).toBe(true);
    expect(input.read({ key: keys([]) }).push).toBe(false);
    press('Escape');
    expect(stopped).toBe(1);
    input.dispose();
  });

  it('dodges the way you strafe, else back: in the rules’ frame your right is dx −1, back dz +1', () => {
    const input = createDuelInput({ target: window });
    press('Space');
    const back = input.read({ key: keys([]) });
    expect([back.dodge, back.dx, back.dz]).toEqual([true, 0, 1]);
    press('Space', 'keyup');
    press('Space');
    const right = input.read({ key: keys(['KeyD']) });
    expect([right.dx, right.dz]).toEqual([-1, 0]);
    press('Space', 'keyup');
    press('Space');
    const left = input.read({ key: keys(['KeyA']) });
    expect([left.dx, left.dz]).toEqual([1, 0]);
    input.dispose();
  });

  it('turns by the arrows held', () => {
    const input = createDuelInput({ target: window });
    press('ArrowRight');
    expect(input.turn(0.5)).toBeCloseTo(0.9);
    press('ArrowRight', 'keyup');
    expect(input.turn(0.5)).toBe(0);
    input.dispose();
  });
});

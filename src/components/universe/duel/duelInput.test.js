import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDuelInput, mouseButtons, readPad } from './duelInput';
import { HOLD_HEAVY } from './duelControls';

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
    expect(readPad(pad({ 12: 1 }), was).pull).toBe(true);
    expect(readPad(pad({ 12: 1 }), was).pull).toBe(false);
    expect(readPad(pad({ 13: 1 }), was).slow).toBe(true);
  });

  it('is nothing without a pad', () => {
    expect(readPad(null)).toBe(null);
  });
});

describe('the mouse’s buttons', () => {
  it('reads what was pressed and let go between two masks, a second button under a held one too', () => {
    expect(mouseButtons(0, 1)).toEqual({ pressed: 1, released: 0 });
    expect(mouseButtons(2, 3)).toEqual({ pressed: 1, released: 0 }); // a strike out of the guard
    expect(mouseButtons(3, 1)).toEqual({ pressed: 0, released: 2 }); // the guard let go under a held strike
    expect(mouseButtons(1, 4)).toEqual({ pressed: 4, released: 1 });
  });
});

describe('the duel read from keys', () => {
  afterEach(() => vi.restoreAllMocks());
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

  it('strikes the moment a key goes down, light on F and heavy on G, and a heavy press is never lost to a light one', () => {
    const input = createDuelInput({ target: window });
    press('KeyF');
    expect(input.read({ key: keys([]) })).toMatchObject({ light: true, heavy: false });
    expect(input.read({ key: keys([]) })).toMatchObject({ light: false, heavy: false });
    press('KeyF', 'keyup');
    press('KeyG');
    press('KeyF');
    expect(input.read({ key: keys([]) })).toMatchObject({ light: false, heavy: true });
    input.dispose();
  });

  it('pulls on C, slows on X, holds on Z, finishes on V, asks for the remote on B, each once', () => {
    const input = createDuelInput({ target: window });
    for (const code of ['KeyC', 'KeyX', 'KeyZ', 'KeyV', 'KeyB']) press(code);
    expect(input.read({ key: keys([]) })).toMatchObject({ pull: true, slow: true, hold: true, finish: true, drill: true });
    expect(input.read({ key: keys([]) })).toMatchObject({ pull: false, slow: false, hold: false, finish: false, drill: false });
    for (const code of ['KeyC', 'KeyX', 'KeyZ', 'KeyV', 'KeyB']) press(code, 'keyup');
    input.dispose();
  });

  it('finishes on E when the one you fight is open to it, and pushes otherwise', () => {
    const input = createDuelInput({ target: window });
    press('KeyE');
    expect(input.read({ key: keys([]), canFinish: true })).toMatchObject({ finish: true, push: false });
    press('KeyE', 'keyup');
    press('KeyE');
    expect(input.read({ key: keys([]), canFinish: false })).toMatchObject({ finish: false, push: true });
    press('KeyE', 'keyup');
    input.dispose();
  });

  it('reads the touch strike as a tap for a light blow and a hold for a heavy one, given as the hold reaches it', () => {
    let t = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => t * 1000);
    const input = createDuelInput({ target: window });
    const down = keys(['DuelStrike']);
    expect(input.read({ key: down })).toMatchObject({ light: false, heavy: false });
    t = HOLD_HEAVY + 0.01;
    expect(input.read({ key: down })).toMatchObject({ heavy: true });
    t += 0.2;
    expect(input.read({ key: keys([]) })).toMatchObject({ light: false, heavy: false });
    t += 1;
    input.read({ key: down });
    t += 0.05;
    expect(input.read({ key: keys([]) })).toMatchObject({ light: true, heavy: false });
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

import { describe, expect, it, vi } from 'vitest';
import { clearSocialInput, createSocialInputGate, socialAttack } from './socialInput';

describe('conversation and combat input have one owner', () => {
  it('detects each held and queued attack, including timestamps at zero', () => {
    for (const field of ['fire', 'block', 'power', 'second', 'throw', 'swing', 'powerHeld']) {
      for (const source of ['keys', 'buttons', 'pad']) expect(socialAttack({ [source]: { [field]: true } }), `${source}.${field}`).toBe(true);
    }
    for (const field of ['fireQueued', 'blockQueued', 'powerQueued', 'secondQueued', 'throwQueued', 'swingQueued', 'ads', 'touchPress']) {
      expect(socialAttack({ [field]: true }), field).toBe(true);
    }
    for (const field of ['pressAt', 'blockAt']) expect(socialAttack({ [field]: 0 }), field).toBe(true);
    expect(socialAttack({ shot: { from: [] } })).toBe(true);
    expect(socialAttack({ burst: { left: 2 } })).toBe(true);
    expect(socialAttack({ pad: { ads: true } })).toBe(true);
    expect(socialAttack({ pad: { aim: true } })).toBe(true);
  });

  it('does not turn harmless navigation or empty input into an attack', () => {
    for (const input of [undefined, null, {}, { keys: { up: true, act: true }, buttons: { run: true }, socialQueued: 'work' }, { pressAt: null, blockAt: null, burst: null, shot: null, pad: { fire: false } }]) {
      expect(socialAttack(input)).toBe(false);
    }
    expect(socialAttack({ t: 12, blockAt: 0 })).toBe(false);
    expect(socialAttack({ t: 0.05, blockAt: 0 })).toBe(true);
    expect(socialAttack({ t: 12, blockAt: 0, keys: { block: true } })).toBe(true);
  });

  it('clears the controller’s sampled held flags and release edges', () => {
    const pad = { jumpHeld: true, emoteHeld: true, fireDown: true, fireUp: true, blockDown: true, emoteDown: true, emoteUp: true };
    expect(socialAttack({ pad })).toBe(true);
    clearSocialInput({ pad });
    expect(Object.values(pad)).toEqual([false, false, false, false, false, false, false]);
    expect(socialAttack({ pad })).toBe(false);
  });

  it('clears queued and held input in place without changing gameplay or device metadata', () => {
    const reset = vi.fn();
    const keys = { up: true, fire: true };
    const buttons = { run: true, power: true };
    const stick = { x: 0.8, y: -1 };
    const pad = { x: 1, y: -1, lookX: 0.2, lookY: -0.4, axes: [0.5, -0.2], fire: true, powerHeld: true, throw: true, connected: true, id: 'controller' };
    const state = { keys, buttons, stick, pad, jumpPress: { reset }, actQueued: true, socialQueued: 'work', fireQueued: true, dodgeQueued: true,
      powerQueued: true, secondQueued: true, throwQueued: true, swingQueued: 'heavy', pressAt: 0, blockAt: 0, touchPress: true, ads: true,
      shot: { from: [] }, burst: { left: 1 }, quest: { id: 'errand' }, health: 80 };
    const shape = Object.keys(pad);
    clearSocialInput(state);
    expect(state.keys).toBe(keys);
    expect(state.buttons).toBe(buttons);
    expect(state.stick).toBe(stick);
    expect(state.pad).toBe(pad);
    expect(Object.keys(pad)).toEqual(shape);
    expect(keys).toEqual({ up: false, fire: false });
    expect(buttons).toEqual({ run: false, power: false });
    expect(stick).toEqual({ x: 0, y: 0 });
    expect(pad).toEqual({ x: 0, y: 0, lookX: 0, lookY: 0, axes: [0, 0], fire: false, powerHeld: false, throw: false, connected: true, id: 'controller' });
    expect(reset).toHaveBeenCalledOnce();
    expect(socialAttack(state)).toBe(false);
    expect(state.socialQueued).toBeNull();
    expect(state.swingQueued).toBeNull();
    expect(state.actQueued).toBe(false);
    expect(state.quest).toEqual({ id: 'errand' });
    expect(state.health).toBe(80);
    const sparse = {};
    clearSocialInput(sparse);
    expect(sparse).toEqual({});
  });
});

describe('physical input release after a conversation', () => {
  it('does not replay held movement or attack on close, even with repeated keydown events', () => {
    const gate = createSocialInputGate();
    expect(gate.press('key:KeyW')).toBe(true);
    expect(gate.press('key:KeyF')).toBe(true);
    gate.block(true);
    gate.block(false);
    expect(gate.press('key:KeyW', { repeat: true })).toBe(false);
    expect(gate.press('key:KeyW')).toBe(false);
    expect(gate.press('key:KeyF')).toBe(false);
    expect(gate.release('key:KeyF')).toBe(false); // no released heavy stroke
    expect(gate.release('key:KeyW')).toBe(false);
    expect(gate.press('key:KeyW')).toBe(true);
    expect(gate.release('key:KeyW')).toBe(true);
    expect(gate.press('key:KeyF')).toBe(true);
  });

  it('quarantines presses made inside the dialog until they are physically released', () => {
    const gate = createSocialInputGate();
    gate.block(true);
    expect(gate.press('touch:fire')).toBe(false);
    gate.block(false);
    expect(gate.press('touch:fire')).toBe(false);
    expect(gate.release('touch:fire')).toBe(false);
    expect(gate.press('touch:fire')).toBe(true);
    expect(gate.press('touch:fire')).toBe(false);
    expect(gate.release('touch:fire')).toBe(true);
  });

  it('releases inside the dialog rearm a later new press and repeats never become fresh edges', () => {
    const gate = createSocialInputGate();
    expect(gate.press('key:KeyW', { repeat: true })).toBe(false);
    expect(gate.press('key:KeyW')).toBe(false);
    gate.release('key:KeyW');
    expect(gate.press('key:KeyW')).toBe(true);
    gate.block(true);
    expect(gate.release('key:KeyW')).toBe(false);
    gate.block(false);
    expect(gate.press('key:KeyW')).toBe(true);
    expect(gate.release('key:KeyW')).toBe(true);
    expect(gate.release('key:KeyW')).toBe(false);
  });

  it('keeps a held touch stick neutral until a real neutral sample arrives', () => {
    const gate = createSocialInputGate();
    expect(gate.stick(0.5, 1)).toEqual({ x: 0.5, y: 1 });
    gate.block(true);
    expect(gate.stick(-1, 0.5)).toEqual({ x: 0, y: 0 });
    gate.block(false);
    expect(gate.stick(-1, 0.5)).toEqual({ x: 0, y: 0 });
    expect(gate.stick(NaN, 0)).toEqual({ x: 0, y: 0 });
    expect(gate.stick(-1, 0.5)).toEqual({ x: 0, y: 0 });
    expect(gate.stick(0, 0)).toEqual({ x: 0, y: 0 });
    expect(gate.stick(-1, 0.5)).toEqual({ x: -1, y: 0.5 });
  });

  it('does not require an extra neutral sample when the stick was already released during the dialog', () => {
    const gate = createSocialInputGate();
    gate.stick(1, 0);
    gate.block(true);
    gate.stick(0, 0);
    gate.block(false);
    expect(gate.stick(0, -1)).toEqual({ x: 0, y: -1 });
  });

  it('recovers a lost keyup across blur without replaying a still-held keyboard repeat', () => {
    const gate = createSocialInputGate();
    gate.press('key:KeyW');
    gate.press('key:KeyF');
    gate.reset(); // focus left; either physical release may have been lost
    expect(gate.press('key:KeyW')).toBe(true); // fresh press after returning
    expect(gate.press('key:KeyF', { repeat: true })).toBe(false);
    expect(gate.press('key:KeyF')).toBe(false);
    expect(gate.release('key:KeyF')).toBe(false);
    expect(gate.press('key:KeyF')).toBe(true);
  });

  it('reset keeps an open dialog blocked while forgetting lost touch and stick holds', () => {
    const gate = createSocialInputGate();
    gate.press('touch:fire');
    gate.stick(1, 0);
    gate.block(true);
    gate.reset();
    expect(gate.press('key:KeyW')).toBe(false);
    expect(gate.stick(1, 0)).toEqual({ x: 0, y: 0 });
    gate.stick(0, 0);
    gate.block(false);
    expect(gate.press('touch:fire')).toBe(true);
    expect(gate.stick(1, 0)).toEqual({ x: 1, y: 0 });
  });
});

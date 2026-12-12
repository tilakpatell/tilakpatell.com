import { expect, it, vi } from 'vitest';
import { walkPad } from './walkPad';

it('returns the camera and movement sticks to walking after the emote wheel releases', () => {
  const wheel = { open: false, down: vi.fn(), aim: vi.fn(), up: () => 'wave', cancel: vi.fn() };
  const s = { wheel, t: 3, yaw: 0, near: 'factory' };
  const actions = { enter: vi.fn(), list: vi.fn(), view: vi.fn(), wardrobe: vi.fn(), emote: vi.fn() };
  const on = { b: true, rx: 0.7, ry: 0 };
  expect(walkPad(s, on, {}, 0.1, actions)).toBeNull();
  wheel.open = true;
  walkPad(s, on, on, 0.1, actions);
  expect(wheel.aim).toHaveBeenCalledWith(0.7, 0);
  expect(s.yaw).toBe(0);
  walkPad(s, { ...on, b: false }, on, 0.1, actions);
  expect(actions.emote).toHaveBeenCalledWith('wave');
  const enter = { a: true, rx: 0.7 };
  expect(walkPad(s, enter, {}, 0.1, actions)).toBe(enter);
  walkPad(s, enter, enter, 0.1, actions);
  expect(actions.enter).toHaveBeenCalledExactlyOnceWith('factory');
  expect(s.yaw).toBeLessThan(0);
});

it('drops a controller-owned wheel if the controller disappears', () => {
  const s = { padWheel: true, wheel: { cancel: vi.fn() } };
  expect(walkPad(s, null, {}, 0.1, {})).toBeNull();
  expect(s.wheel.cancel).toHaveBeenCalledOnce();
  expect(s.padWheel).toBe(false);
});

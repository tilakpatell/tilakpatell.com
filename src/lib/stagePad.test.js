import { expect, it } from 'vitest';
import { createStagePad } from './stagePad';

it('preserves holds and alternate bindings, and drains input after ownership changes', () => {
  const events = [];
  const input = createStagePad((...args) => events.push(args));
  const stage = {}, next = {}, keys = { a: ' ', rt: ' ', left: 'ArrowLeft' };
  const tick = (pad, owner = stage, t = 0) => input({ index: 0, ...pad }, owner, keys, t);
  tick({ a: true }); tick({}); tick({ a: true }); tick({ a: true, rt: true }); tick({ rt: true });
  expect(events).toEqual([[stage, 'keydown', ' ', false, false, false]]);
  tick({ rt: true }, next);
  expect(events.at(-1)).toEqual([stage, 'keyup', ' ', false, true, false]);
  tick({}, next); tick({ lx: -1 }, next); tick({ lx: -1 }, next, 450); tick({}, next, 500);
  expect(events.slice(-3).map(e => [e[1], e[2], e[3]])).toEqual([['keydown','ArrowLeft',false], ['keydown','ArrowLeft',true], ['keyup','ArrowLeft',false]]);
});

it('cancels a charge on a desktop handoff and accepts the next fresh press', () => {
  const events = [];
  const stage = {};
  const input = createStagePad((...args) => events.push(args));
  const tick = a => input({ index: 1, a }, stage, { a: ' ' }, 0);
  tick(false);
  input.interrupt();
  tick(true);
  expect(events.at(-1)[1]).toBe('keydown');
  input.interrupt();
  expect(events.at(-1).slice(1, 5)).toEqual(['keyup', ' ', false, true]);
  tick(true);
  expect(events).toHaveLength(2);
  tick(false); tick(true);
  expect(events.at(-1)[1]).toBe('keydown');
});

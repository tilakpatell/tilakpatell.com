import { expect, it } from 'vitest';
import { createSocialFocus } from '../../../lib/ai/socialFocus';
import { createConversation } from '../../../lib/ai/conversation';
import { residentFocus, residentPad } from './residentFocus';

const morty = { x: 0, z: 0, y: 0, face: 0 };

it('supplies the rendered resident to a desktop conversation with no connected gamepad', () => {
  let candidate;
  const scene = { act: () => [{ id: 'resident', name: 'Test resident', x: 1, z: 0 }], canSeeResident: () => true };
  residentPad({ worldPad: null, available: true, scene, s: { m: morty, area: 'garage', t: 1 }, done: [],
    conversation: { sample: (_raw, id) => { candidate = id; return {}; } } });
  expect(candidate).toBe('resident');
});


it('lets a street walker decline conversation at their current position, without activating a nearby prop', () => {
  const s = { m: morty, area: 'street', near: { kind: 'spot', id: 'pond' }, talkN: 0, t: 10 };
  const scene = { act: (_area, name) => name === 'npcs' ? [{ id: 'jessica-walk', visible: true, x: 0.9, z: 0 }] : undefined, canSeeResident: () => true };
  const focus = createSocialFocus();
  const conversation = { sample: (...args) => focus.step(...args), respond: createConversation() };
  const lines = [];
  const step = (worldPad) => residentPad({ worldPad, available: true, scene, s, done: [], conversation,
    act: () => { throw Error('Activated the pond while addressing Jessica'); }, say: line => lines.push(line.text) });
  step({});
  step({ lt: true });
  step({ lt: true, y: true });
  step({ lt: true });
  step({ lt: true, a: true });
  expect(lines).toEqual(['Give me some space.', 'I need a minute.']);
  expect(s.talk).toMatchObject({ id: 'jessica-walk', x: 0.9, z: 0, n: 2 });
});

it('uses the moving resident’s current position, never their empty spawn or a hidden or fighting actor', () => {
  const walker = { id: 'walker', x: 1, z: 0, roams: true };
  expect(residentFocus(morty, [walker], [])).toBeNull();
  const live = { id: 'walker', x: 2, z: 0, visible: true };
  expect(residentFocus(morty, [walker], [live])).toMatchObject({ id: 'walker', x: 2 });
  for (const changed of [{ x: -2 }, { y: 7 }, { dead: true }, { visible: false }, { hunting: true }]) {
    expect(residentFocus(morty, [walker], [{ ...live, ...changed }])).toBeNull();
  }
});

it('respects the named person at a desk when they are in speaking range', () => {
  const nearby = { id: 'bystander', x: 1, z: 0 };
  const teacher = { id: 'teacher', x: 2.5, z: 0 };
  expect(residentFocus(morty, [nearby, teacher], [], 'teacher').id).toBe('teacher');
  expect(residentFocus(morty, [nearby, teacher], [], 'teacher', (_from, to) => to === nearby)?.id).toBe('bystander');
  expect(residentFocus(morty, [nearby, { ...teacher, x: 8 }], [], 'teacher').id).toBe('bystander');
});

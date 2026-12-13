import { expect, it } from 'vitest';
import { createToadFocus } from './toadSocial';
import { tryTalk } from './actors/index';

it('Toad withholds the next hint after a challenge, including on ordinary B, then shares it after reconciliation', () => {
  const pos = { x: 0, y: 0, z: 0 };
  const toad = { id: 9, type: 'toad', alive: true, pos: { ...pos, z: 50 }, line: 0, def: { lines: ['The painting is upstairs.'] } };
  const g = { t: 0, mario: { pos, yaw: 0 }, actors: [toad], out: [] };
  const read = createToadFocus(), frame = (pad) => read(g, { pad }, true);
  frame({});
  frame({ lt: true, y: true });
  tryTalk(g);
  expect(g.out.at(-1).text).toBe('I need a minute.');
  expect(toad.line).toBe(0);
  g.t += 150;
  frame({});
  frame({ lt: true, x: true });
  tryTalk(g);
  expect(g.out.at(-1).text).toBe('The painting is upstairs.');
});

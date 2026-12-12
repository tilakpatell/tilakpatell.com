import { expect, it } from 'vitest';
import { createBrains } from '../npcRules';
import { NPCS } from './index';
import { radioContact, createPilotRadio } from './radio';
import { createFlightSocial } from '../../../lib/ai/flightSocial';

const ship = { x: 0, y: 0, z: 0, heading: 0 };
const spawn = (brains, npc, z) => brains.add(npc, { x: 0, y: 0, z });
const world = { you: ship, solids: [], hunters: [], stations: [] };

it('keeps a valid contact until release, excludes occluded, behind and delegated ships', () => {
  const brains = createBrains();
  spawn(brains, NPCS.saul, -15);
  spawn(brains, NPCS.mike, -10);
  spawn(brains, NPCS.hank, 2);
  const [saul, mike] = brains.live;
  expect(radioContact(brains.live, ship, [])).toBe(mike);
  expect(radioContact(brains.live, ship, [], saul.n)).toBe(saul);
  expect(radioContact(brains.live, ship, [{ at: [0, 0, -5], r: 1 }])).toBeNull();
  mike.delegated = true;
  saul.leaving = true;
  expect(radioContact(brains.live, ship, [])).toBeNull();
});

it('a challenge costs the merchant offer on the next encounter as well', () => {
  const brains = createBrains();
  const id = spawn(brains, NPCS.saul, -10);
  const radio = createPilotRadio();
  const step = (pad) => radio.step(pad, brains.live, ship, [], true);
  step({});
  step({ lt: true });
  expect(step({ lt: true, y: true }).message).toMatch(/breaks off/i);
  brains.update(0.1, world);
  expect(brains.live[0].leaving).toBe(true);
  brains.remove(id);
  spawn(brains, NPCS.saul, -10);
  const { events } = brains.update(0.1, world);
  expect(brains.live[0].leaving).toBe(true);
  expect(events.some(e => e.type === 'offer')).toBe(false);
});

it('a friendly pilot holds position on request and a hostile pilot refuses', () => {
  for (const [npc, agrees] of [[NPCS.mike, true], [NPCS.vader, false]]) {
    const brains = createBrains();
    spawn(brains, npc, -9);
    const radio = createPilotRadio();
    const step = (pad) => radio.step(pad, brains.live, ship, [], true);
    step({});
    step({ lt: true, x: true });
    step({ lt: true });
    const reply = step({ lt: true, a: true });
    expect(reply.message).toContain(agrees ? 'holding position' : 'refuses');
    if (agrees) {
      const pos = { ...brains.live[0].pos };
      brains.update(0.5, world);
      expect(brains.live[0].pos).toEqual(pos);
      brains.update(5, world);
      expect(brains.live[0].pos).not.toEqual(pos);
    }
  }
});

it('keeps one pilot’s decisions when switching from a controller to keyboard and then mouse', () => {
  const win = new EventTarget();
  win.document = Object.assign(new EventTarget(), { hasFocus: () => true });
  const focus = createFlightSocial(), detach = focus.attach(win);
  const radio = createPilotRadio(focus);
  const brains = createBrains();
  spawn(brains, NPCS.mike, -10);
  const sample = (pad = null) => radio.step(pad, brains.live, ship, [], true);
  const send = (type, values) => win.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), values));
  sample({});
  expect(sample({ lt: true, x: true }).message).toMatch(/greeting/);
  // The already held controller owns this contact exclusively.
  send('keydown', { code: 'AltLeft' });
  send('keydown', { code: 'Digit3' });
  expect(sample({ lt: true }).message).toBeNull();
  send('keyup', { code: 'AltLeft' });
  sample({});
  send('keydown', { code: 'AltLeft' });
  send('keydown', { code: 'Digit1' });
  send('keyup', { code: 'AltLeft' });
  // A quick desktop action already queued between frames also owns its
  // delivery when the other controller is picked up on that frame.
  expect(sample({ lt: true, y: true }).message).toMatch(/holding position/);
  sample();
  send('pointerdown', { button: 2 });
  send('wheel', { deltaY: 100 });
  expect(sample().message).toMatch(/breaks off/);
  send('pointerup', { button: 2 });
  brains.update(0.2, world);
  expect(brains.live[0].leaving).toBe(true);
  detach();
});

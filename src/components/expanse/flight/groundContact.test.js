import { describe, expect, it } from 'vitest';
import { contactIntent, nearestContact, speak } from './groundContact';

const origin = [0, 5, 0];
const resident = (id, role, x, y = 5, body = 'person') => ({ id, kind: id, role, row: { body }, b: { x, y, z: 0 } });

describe('a walker speaking to streamed residents', () => {
  it('checks height, range, role and body before choosing the closest person', () => {
    const actors = [resident('herd', 'herd', 0), resident('tank', 'patrol', 0, 5, 'walker'), resident('upstairs', 'settler', 0, 12), resident('near', 'settler', 2)];
    expect(nearestContact(actors, origin)?.id).toBe('near');
    expect(nearestContact(actors, [50, 5, 0])).toBeNull();
  });
  it('greeting interrupts a routine to face you, challenging leads to retreat and refusal, then the routine resumes', () => {
    const actor = resident('pilot', 'settler', 1);
    speak(actor, 'greet', origin, 0);
    expect(contactIntent(actor, 1)).toMatchObject({ mode: 'listen', speed: 0 });
    speak(actor, 'challenge', origin, 2);
    expect(contactIntent(actor, 3)).toMatchObject({ mode: 'withdraw', dir: { x: 1, z: 0 } });
    expect(speak(actor, 'talk', origin, 4)).toMatch(/declines/);
    expect(contactIntent(actor, 20)).toBeNull();
  });
  it('keeps a focused resident when another walks closer and never redirects a reply', () => {
    const people = [resident('neighbour', 'settler', 1), resident('speaker', 'settler', 3)];
    expect(nearestContact(people, origin, 'speaker')?.id).toBe('speaker');
    people[1].b.x = 7;
    expect(nearestContact(people, origin, 'speaker')).toBeNull();
  });
  it('a hostile can answer but keeps fighting', () => {
    const actor = resident('trooper', 'hostile', 1);
    expect(speak(actor, 'talk', origin, 1)).toMatch(/refuses/);
    expect(contactIntent(actor, 2)).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { attentionAt, beginAttention, contextLine, reachable, socialChoices } from './actorSocial';

const person = { x: 0, y: 0, z: 2, eye: 1.7, available: true, zone: null };
const you = { x: 0, y: 0, z: 0 };
const clear = () => true;

describe('a deliberate conversation', () => {
  it('requires a present person, the same floor and zone, reach and a clear eye ray', () => {
    expect(reachable(person, you, { clear })).toBe(true);
    for (const change of [{ available: false }, { zone: 'room' }, { y: 3.1 }, { z: 3.3 }, { x: NaN }]) {
      expect(reachable({ ...person, ...change }, you, { clear })).toBe(false);
    }
    expect(reachable(person, { ...you, y: NaN }, { clear })).toBe(false);
    expect(reachable(person, you, { clear: () => false })).toBe(false);
    expect(reachable(person, you)).toBe(false);
    expect(reachable({ ...person, z: 5, reach: 6 }, you, { clear })).toBe(true);
    expect(reachable({ ...person, z: 3.2 }, you, { clear })).toBe(true);
    let segment;
    reachable(person, you, { clear: (a, b) => (segment = [a, b], true) });
    expect(segment).toEqual([{ x: 0, y: 1.7, z: 2 }, { x: 0, y: 1.6, z: 0 }]);
  });

  it('never extends an attention lease through repeated requests and gives walking time between leases', () => {
    const lease = beginAttention(null, 10);
    for (let t = 10; t < 18; t += 0.1) expect(beginAttention(lease, t)).toBe(lease);
    expect(attentionAt(lease, 13.9, true)).toBe(true);
    expect(attentionAt(lease, 14, true)).toBe(false);
    expect(attentionAt(lease, 11, false)).toBe(false);
    expect(beginAttention(lease, 18)).toEqual({ until: 22, ready: 26 });
    expect(beginAttention(null, NaN)).toBeNull();
  });

  it('only offers currently meaningful choices, using stable semantic intents', () => {
    expect(socialChoices({ canGreet: true, canApologise: false }).map((x) => x.intent)).toEqual(['greet', 'work']);
    expect(socialChoices({ canGreet: false, canApologise: true }).map((x) => x.intent)).toEqual(['work', 'apologise']);
    expect(socialChoices({}, false)).toEqual([]);
  });

  it('describes current use or travel, rather than inventing a schedule', () => {
    expect(contextLine('work', {}, { use: { want: { kind: 'work' } } })).toMatch(/working/);
    expect(contextLine('work', {}, { use: { want: { kind: 'rest' } } })).toMatch(/rest/);
    expect(contextLine('work', {}, { use: { want: { kind: 'food', clip: 'drink' } } })).toMatch(/drink/);
    expect(contextLine('work', {}, { want: { kind: 'food' }, to: [4, 0] })).toMatch(/get something to eat/);
    expect(contextLine('work', { path: [[0, 0], [3, 0]] }, {})).toMatch(/rounds/);
    expect(contextLine('work', {}, {})).toBe('Just taking a moment.');
    expect(contextLine('greet', {}, {}, { mood: 'wary', helped: 1 })).toMatch(/help.*careful/);
    expect(contextLine('greet', {}, {}, { helped: 1 })).toMatch(/help/);
    expect(contextLine('apologise', {}, {}, { mood: 'wary' })).toMatch(/forget/);
    expect(contextLine('work', {}, {}, { stress: 0.5 })).toMatch(/shaken/);
    expect(contextLine('unknown', {}, {})).toBeNull();
  });
});

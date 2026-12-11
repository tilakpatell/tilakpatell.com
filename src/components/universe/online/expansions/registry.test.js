import { describe, expect, it } from 'vitest';
import { EXPANSIONS, byId } from './registry';
import { SCOPES, defineExpansion } from './define';
import { RATES } from '../protocol';

const fine = { id: 'demo', name: 'Demo', blurb: 'A demo.', scope: 'room', rate: [1, 2], actions: ['go'], init: () => ({}), read: () => null, step: (state) => ({ state }), view: () => ({}), panel: () => Promise.resolve({}) };

describe('defining an expansion', () => {
  it('takes a whole one, and freezes it', () => {
    const x = defineExpansion(fine);
    expect(Object.isFrozen(x)).toBe(true);
    expect(Object.isFrozen(x.actions)).toBe(true);
    expect(x.id).toBe('demo');
  });

  it.each([
    ['an id with a digit', { id: 'demo2' }],
    ['an id too long', { id: 'abcdefghi' }],
    ['an id in capitals', { id: 'Demo' }],
    ['no name', { name: ' ' }],
    ['no blurb', { blurb: '' }],
    ['a scope there isn’t', { scope: 'world' }],
    ['a rate of one number', { rate: [1] }],
    ['a rate that never fills', { rate: [0, 2] }],
    ['a burst under one', { rate: [1, 0.5] }],
    ['no actions', { actions: [] }],
    ['no rules', { step: null }],
    ['no reader', { read: undefined }],
    ['no panel', { panel: 'Panel.jsx' }],
  ])('turns away %s', (_, over) => {
    expect(() => defineExpansion({ ...fine, ...over })).toThrow(/expansion/);
  });

  it('turns away what isn’t one at all', () => {
    expect(() => defineExpansion(null)).toThrow();
  });
});

describe('the registry', () => {
  it('lists the registered packs, each once', () => {
    expect(EXPANSIONS.map((x) => x.id)).toEqual(['hunt', 'tag', 'grid', 'ready', 'ping', 'duel', 'crew']);
    expect(new Set(EXPANSIONS.map((x) => x.name)).size).toBe(EXPANSIONS.length);
    for (const x of EXPANSIONS) expect(byId(x.id)).toBe(x);
    expect(byId('nope')).toBeNull();
  });

  it('holds every pack to the shape, in a scope there is', () => {
    for (const x of EXPANSIONS) {
      expect(() => defineExpansion({ ...x })).not.toThrow();
      expect(SCOPES).toContain(x.scope);
      expect(x.blurb.endsWith('.')).toBe(true);
    }
  });

  it('keeps every pack’s rate within what the room allows of them all', () => {
    for (const x of EXPANSIONS) {
      expect(x.rate[0]).toBeLessThanOrEqual(RATES.x[0]);
      expect(x.rate[1]).toBeLessThanOrEqual(RATES.x[1]);
    }
  });

  it('every pack reads junk as nothing, and never throws on it', () => {
    const junk = [undefined, null, 0, 1, '', 'x', [], [1, 2], {}, { t: 'it' }, { t: 'go' }, { k: 'x' }, { n: 1 }, { t: 'ask', n: 1 }, { t: 'tag', n: 1, to: {} }, { t: 'st', p: 'p', n: 1, w: null, f: null }, { t: 'end', p: 'p', r: [[]] }];
    for (const x of EXPANSIONS) for (const data of junk) expect(x.read(data)).toBeNull();
  });

  it('every pack starts idle, with nothing to show', () => {
    const ctx = { now: 0, me: { id: 'me', name: 'Me', where: '/universe' }, peers: [], party: null, rand: () => 0, near: () => null, sensed: false };
    for (const x of EXPANSIONS) {
      const view = x.view(x.init(), ctx);
      expect(view.active).toBe(false);
      expect(view.chip ?? null).toBeNull();
      expect(view.call ?? null).toBeNull();
      expect(typeof view.need).toBe('string'); // (alone and offline of a party, each says what it wants)
      expect(x.step(x.init(), { type: 'tick' }, ctx).state).toEqual(x.init());
    }
  });
});

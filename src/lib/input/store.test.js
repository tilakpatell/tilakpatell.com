import { describe, expect, it } from 'vitest';
import { HANDS_KEY, loadHands, saveHands } from './store';
import { STORE_VERSION, rebind } from './remap';

const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
};

describe('the hands kept between visits', () => {
  it('are nothing changed when nothing is kept, or the store cannot be read', () => {
    expect(loadHands(memory())).toEqual({});
    expect(loadHands(memory({ [HANDS_KEY]: '{not json' }))).toEqual({});
    expect(loadHands(null)).toEqual({});
    const throws = { getItem: () => { throw new Error('blocked'); } };
    expect(loadHands(throws)).toEqual({});
  });

  it('read back what was kept, in remap.js’s stored form', () => {
    const s = memory();
    const changes = rebind({}, 'flight', 'boost', 'toggle', true);
    expect(saveHands(s, changes)).toBe(true);
    expect(JSON.parse(s.m.get(HANDS_KEY)).v).toBe(STORE_VERSION);
    expect(loadHands(s)).toEqual(changes);
  });

  it('say so when they cannot be kept', () => {
    expect(saveHands({ setItem: () => { throw new Error('full'); } }, {})).toBe(false);
    expect(saveHands(null, {})).toBe(false);
  });
});

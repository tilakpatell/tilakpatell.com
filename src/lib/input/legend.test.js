import { afterEach, describe, expect, it } from 'vitest';
import { createLegends } from './legend';
import { HANDS_KEY } from './store';
import { STORE_VERSION } from './remap';

const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
afterEach(() => {});

describe('a key’s cap where it is drawn', () => {
  it('is the default’s letter with nothing kept or learnt', () => {
    const l = createLegends({ storage: memory() });
    expect(l.keyCap('flight', 'throttleUp')).toBe('W');
    expect(l.keyCap('flight', 'jump')).toBe('J');
    expect(l.keyCap('gunner', 'swap')).toBe('R');
  });

  it('follows a key the visitor changed', () => {
    const stored = { v: STORE_VERSION, fights: { flight: { jump: { keys: ['KeyH'] } } } };
    const l = createLegends({ storage: memory({ [HANDS_KEY]: JSON.stringify(stored) }) });
    expect(l.keyCap('flight', 'jump')).toBe('H');
  });

  it('wears the legend learnt from a press, and the layout’s once the browser gives it', async () => {
    let give;
    const keyboard = { getLayoutMap: () => new Promise((r) => (give = r)) };
    const l = createLegends({ storage: memory(), keyboard });
    l.learn({ code: 'KeyW', key: 'z' });
    expect(l.keyCap('flight', 'throttleUp')).toBe('Z');
    give(new Map([['KeyW', 'w']]));
    await l.ready;
    expect(l.keyCap('flight', 'throttleUp')).toBe('W');
  });

  it('never throws when the browser has no layout map or refuses it', async () => {
    const l = createLegends({ storage: memory(), keyboard: { getLayoutMap: () => Promise.reject(new Error('no')) } });
    await l.ready;
    expect(l.keyCap('flight', 'fire')).toBe('F');
    const none = createLegends({ storage: null, keyboard: null });
    expect(none.keyCap('flight', 'fire')).toBe('F');
    none.learn(null);
  });
});

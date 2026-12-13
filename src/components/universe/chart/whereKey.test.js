import { describe, expect, it } from 'vitest';
import { whereKey } from './whereKey';

const where = (over = {}) => ({
  ship: { x: 1200.04, y: 0, z: -300.01, heading: 0.5, speed: 0 },
  at: null,
  going: null,
  foot: false,
  hyper: { ready: false, wait: 3.2, why: 'charging' },
  pilots: [{ id: 'p1', name: 'Ann', x: 10, y: 0, z: 20 }],
  traffic: [],
  generated: [],
  t: 1000,
  ...over,
});

describe('whereKey', () => {
  it('is the same for two where()s the map draws the same', () => {
    expect(whereKey(where())).toBe(whereKey(where()));
    // (the shared clock isn't on the map)
    expect(whereKey(where({ t: 1003.5 }))).toBe(whereKey(where()));
    // (a hundredth of a unit is finer than the chart draws)
    expect(whereKey(where({ ship: { x: 1200.01, y: 0, z: -300.04, heading: 0.5, speed: 0 } }))).toBe(whereKey(where()));
    // (the wait by the whole second the panel says it in)
    expect(whereKey(where({ hyper: { ready: false, wait: 3.9, why: 'charging' } }))).toBe(whereKey(where()));
  });
  it('changes for anything the map shows', () => {
    const k = whereKey(where());
    expect(whereKey(where({ ship: { x: 1201, y: 0, z: -300, heading: 0.5, speed: 0 } }))).not.toBe(k);
    expect(whereKey(where({ hyper: { ready: false, wait: 2.9, why: 'charging' } }))).not.toBe(k);
    expect(whereKey(where({ hyper: { ready: true, wait: 0, why: null } }))).not.toBe(k);
    expect(whereKey(where({ pilots: [{ id: 'p1', name: 'Ann', x: 40, y: 0, z: 20 }] }))).not.toBe(k);
    expect(whereKey(where({ going: { id: 'home', drive: 'hyper' } }))).not.toBe(k);
    expect(whereKey(where({ foot: true }))).not.toBe(k);
    expect(whereKey(where({ at: 'home' }))).not.toBe(k);
  });
  it('is empty for no where()', () => {
    expect(whereKey(null)).toBe('');
    expect(whereKey(undefined)).toBe('');
  });
});

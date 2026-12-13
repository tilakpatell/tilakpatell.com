import { beforeEach, describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { createSaves } from '../../../runtime/saves';
import { CURIOS, CURIOS_KEY, createCurios, curioById } from './curios';

const memoryStore = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
let saves;
beforeEach(() => {
  saves = createSaves({ local: memoryStore(), session: memoryStore() });
});

describe('the curios', () => {
  it('are thirty, ten in C-137, twelve through the portal and eight at the Citadel', () => {
    expect(CURIOS).toHaveLength(30);
    const by = (w) => CURIOS.filter((c) => c.world === w).length;
    expect([by('c137'), by('portal'), by('citadel')]).toEqual([10, 12, 8]);
    expect(new Set(CURIOS.map((c) => c.id)).size).toBe(30);
  });
  it('each have a name, a line of their own and a model on disk', () => {
    for (const c of CURIOS) {
      expect(c.name.length).toBeGreaterThan(3);
      expect(c.says).toMatch(/[.!?”]$/);
      expect(c.says).not.toMatch(/'/);
      expect(existsSync(`public${c.model}`)).toBe(true);
    }
  });
  it('are found by id', () => {
    expect(curioById('owl').name).toMatch(/owl/i);
    expect(curioById('nope')).toBe(null);
  });
});

describe('createCurios', () => {
  it('keeps what is found, once each, through a reload', () => {
    const c = createCurios({ saves });
    expect(c.find('owl')).toBe(true);
    expect(c.find('owl')).toBe(false);
    expect(c.find('nope')).toBe(false);
    expect(c.has('owl')).toBe(true);
    expect(createCurios({ saves }).found).toEqual(['owl']);
    expect(saves.get(CURIOS_KEY, null)).toEqual(['owl']);
  });
  it('drops what it does not know from a save', () => {
    saves.register({ key: CURIOS_KEY, version: 1 });
    saves.set(CURIOS_KEY, ['owl', 'ghost', 4]);
    expect(createCurios({ saves }).found).toEqual(['owl']);
  });
  it('tells its listeners', () => {
    const c = createCurios({ saves });
    let n = 0;
    const off = c.on(() => (n += 1));
    c.find('key');
    off();
    c.find('bell');
    expect(n).toBe(1);
  });
});

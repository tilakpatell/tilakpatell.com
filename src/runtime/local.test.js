import { describe, expect, it } from 'vitest';
import { universeStore, worldStore } from './local';

describe('the universe’s own store', () => {
  it('is one store, made once, apart from the world store, holding the known places and no saves', async () => {
    const s = universeStore();
    expect(universeStore()).toBe(s);
    expect(s).not.toBe(worldStore());
    expect(await s.ready).toBe('memory'); // (no window under Node)
    expect(await s.set('universe-known', 'E:1,0:3', { how: 'named', t: 1 })).toBe(true);
    expect(await s.set('saves', 'minecraft:7', { seed: 7 })).toBe(false);
  });
});

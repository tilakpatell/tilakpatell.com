import { describe, expect, it } from 'vitest';
import SETTLED from './binsettle.json';
import { D, H, LOOKS, W, WALL, settles, sigOf } from './binlooks';

// the pans whose pieces are dropped in by the bake (scripts/tiffin-bins-bake.mjs)
const baked = Object.keys(LOOKS).filter((id) => LOOKS[id].parts.some(([m]) => settles(m)));

describe('the pans, settled by physics', () => {
  it('has every pan that settles baked, and none it has no look for', () => {
    expect(Object.keys(SETTLED.bins).sort()).toEqual([...baked].sort());
  });

  it('was baked from the looks as they are now (else: node scripts/tiffin-bins-bake.mjs)', () => {
    const stale = baked.filter((id) => SETTLED.bins[id]?.sig !== sigOf(id));
    expect(stale).toEqual([]);
  });

  it('keeps every piece inside its pan, none sunk through its floor or stood far over its rim', () => {
    for (const id of baked) {
      for (const list of SETTLED.bins[id].parts) {
        if (!list) continue;
        expect(list.length % 8).toBe(0);
        for (let i = 0; i < list.length; i += 8) {
          const [x, y, z] = [list[i] * 1e-5, list[i + 1] * 1e-5, list[i + 2] * 1e-5];
          expect(Math.abs(x)).toBeLessThan(W / 2 - WALL);
          expect(Math.abs(z)).toBeLessThan(D / 2 - WALL);
          expect(y).toBeGreaterThan(-0.002);
          expect(y).toBeLessThan(H + 0.06);
        }
      }
    }
  });

  it('fills a pan of one thing with plenty of it', () => {
    for (const id of baked.filter((k) => LOOKS[k].pile)) {
      const pi = LOOKS[id].parts.findIndex(([m]) => m === LOOKS[id].pile);
      expect(SETTLED.bins[id].parts[pi].length / 8, id).toBeGreaterThanOrEqual(6);
    }
  });
});

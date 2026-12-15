import { describe, expect, it } from 'vitest';
import { createSaves } from '../../runtime/saves';
import { itemFor } from './catalog';
import { EARN, createEconomy } from './economy';
import { ownsItem, pillOf } from './shop';

const memory = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const wallet = (opts = {}) => createEconomy({ saves: createSaves({ local: memory(), session: memory() }), later: () => 0, cancel: () => {}, ...opts });

describe('the hangar’s price pill', () => {
  it('says nothing on stock, and Owned on what’s yours', () => {
    const econ = wallet();
    expect(pillOf(econ, itemFor('paint', 'paint', 'stock'))).toBeNull();
    econ.grant([itemFor('paint', 'paint', 'rebel').key]);
    expect(pillOf(econ, itemFor('paint', 'paint', 'rebel'))).toEqual({ kind: 'owned', text: 'Owned' });
  });

  it('offers what you can afford, and says how short you are of the rest', () => {
    const econ = wallet();
    const aws = itemFor('paint', 'paint', 'aws');
    const open = { ...aws, needs: {} }; // (a paint with no lock, as the yard sells it)
    expect(pillOf(econ, open)).toEqual({ kind: 'short', text: `short ${open.price} ¢`, price: `${open.price} ¢` });
    econ.earn('killCapital');
    expect(pillOf(econ, open)).toEqual({ kind: 'buy', text: `Buy · ${open.price} ¢` });
    const left = EARN.killCapital.credits;
    const dear = { ...itemFor('paint', 'paint', 'huttgold'), needs: {}, price: left + 300 };
    expect(pillOf(econ, dear)).toEqual({ kind: 'short', text: `short ${dear.price - left} ¢`, price: `${dear.price} ¢` });
  });

  it('shows a lock as its sentence', () => {
    const econ = wallet();
    expect(pillOf(econ, itemFor('paint', 'paint', 'huttgold'))).toEqual({ kind: 'locked', text: 'Reach level 8' });
    expect(pillOf(econ, itemFor('paint', 'paint', 'citadel'))).toEqual({ kind: 'locked', text: 'Be trusted by the Federation' });
  });

  it('is nothing for nothing', () => {
    expect(pillOf(wallet(), null)).toBeNull();
    expect(pillOf(null, itemFor('paint', 'paint', 'huttgold'))).toBeNull();
  });
});

describe('what’s yours to fly', () => {
  it('stock always, the rest when the wallet has it', () => {
    const econ = wallet();
    expect(ownsItem(econ, itemFor('paint', 'paint', 'stock'))).toBe(true);
    expect(ownsItem(null, itemFor('paint', 'paint', 'stock'))).toBe(true);
    expect(ownsItem(econ, itemFor('paint', 'paint', 'rebel'))).toBe(false);
    expect(ownsItem(null, itemFor('paint', 'paint', 'rebel'))).toBe(false);
    econ.grant([itemFor('paint', 'paint', 'rebel').key]);
    expect(ownsItem(econ, itemFor('paint', 'paint', 'rebel'))).toBe(true);
    expect(ownsItem(econ, null)).toBe(false);
  });
});

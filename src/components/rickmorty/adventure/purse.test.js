import { describe, expect, it, vi } from 'vitest';
import { createPurse, isRmItem, schmeckles } from './purse';

// a wallet with economy.js's own shape for what the purse uses
const fakeWallet = (credits = 0) => {
  const owned = new Set();
  const fns = new Set();
  const tell = () => [...fns].forEach((fn) => fn());
  const w = {
    credits,
    log: [],
    credit: vi.fn((n, why) => {
      w.credits += n;
      w.log.push({ kind: 'credit', what: why, n });
      tell();
      return true;
    }),
    spend: vi.fn((n) => {
      if (n > w.credits) return false;
      w.credits -= n;
      tell();
      return true;
    }),
    canBuy: (item) => (owned.has(item.key) ? { ok: false, why: 'owned' } : item.price > w.credits ? { ok: false, why: 'credits' } : { ok: true, why: null }),
    buy: vi.fn((item) => {
      if (!w.canBuy(item).ok) return false;
      w.credits -= item.price;
      owned.add(item.key);
      tell();
      return true;
    }),
    owns: (key) => owned.has(key),
    on(fn) {
      fns.add(fn);
      return () => fns.delete(fn);
    },
  };
  return w;
};

const heart = { key: 'rm:perk:heart1', id: 'heart1', price: 250 };

describe('schmeckles', () => {
  it('names a sum, one and many', () => {
    expect(schmeckles(1)).toBe('1 Schmeckle');
    expect(schmeckles(300)).toBe('300 Schmeckles');
    expect(schmeckles(1250)).toBe('1,250 Schmeckles');
  });
});

describe('isRmItem', () => {
  it('takes only the Rick and Morty worlds’ own items', () => {
    expect(isRmItem(heart)).toBe(true);
    expect(isRmItem({ key: 'paint:paint:portal', id: 'portal', price: 10 })).toBe(false);
    expect(isRmItem({ key: 'rm:perk:x', id: 'x', price: -1 })).toBe(false);
    expect(isRmItem(null)).toBe(false);
  });
});

describe('createPurse', () => {
  it('shows the wallet’s credits as its balance', () => {
    const w = fakeWallet(420);
    const purse = createPurse();
    expect(purse.balance()).toBe(null);
    purse.attach(w);
    expect(purse.balance()).toBe(420);
  });
  it('credits the wallet what it is paid, marked as the worlds’', () => {
    const w = fakeWallet();
    const purse = createPurse({ wallet: w });
    expect(purse.pay(300, 'episode')).toBe(300);
    expect(w.credit).toHaveBeenCalledWith(300, 'rickmorty:episode');
    expect(purse.balance()).toBe(300);
    expect(purse.last).toMatchObject({ n: 300, why: 'episode', k: 1 });
  });
  it('keeps what is paid before the wallet loads, and pays it on arrival', () => {
    const purse = createPurse();
    purse.pay(100, 'win');
    purse.pay(10, 'win');
    const w = fakeWallet(5);
    expect(purse.attach(w)).toBe(110);
    expect(w.credits).toBe(115);
    expect(purse.attach(w)).toBe(0);
  });
  it('turns away a sum that is not whole and more than nothing', () => {
    const w = fakeWallet();
    const purse = createPurse({ wallet: w });
    for (const n of [0, -5, 2.5, NaN, '9']) expect(purse.pay(n, 'x')).toBe(0);
    expect(w.credit).not.toHaveBeenCalled();
  });
  it('buys only its own items, through the wallet', () => {
    const w = fakeWallet(300);
    const purse = createPurse({ wallet: w });
    expect(purse.canBuy({ key: 'paint:paint:portal', id: 'portal', price: 1 })).toEqual({ ok: false, why: 'invalid' });
    expect(purse.buy({ key: 'paint:paint:portal', id: 'portal', price: 1 })).toBe(false);
    expect(purse.canBuy(heart)).toEqual({ ok: true, why: null });
    expect(purse.buy(heart)).toBe(true);
    expect(purse.owns('rm:perk:heart1')).toBe(true);
    expect(purse.balance()).toBe(50);
    expect(purse.canBuy(heart).why).toBe('owned');
  });
  it('says the wallet is loading before it can buy', () => {
    const purse = createPurse();
    expect(purse.canBuy(heart)).toEqual({ ok: false, why: 'loading' });
    expect(purse.buy(heart)).toBe(false);
    expect(purse.owns('rm:perk:heart1')).toBe(false);
  });
  it('answers owns only for its own keys', () => {
    const w = fakeWallet();
    w.owns = () => true;
    const purse = createPurse({ wallet: w });
    expect(purse.owns('paint:paint:portal')).toBe(false);
    expect(purse.owns('rm:tint:x')).toBe(true);
  });
  it('tells its listeners when the wallet changes and when it arrives', () => {
    const purse = createPurse();
    const fn = vi.fn();
    const off = purse.on(fn);
    const w = fakeWallet();
    purse.attach(w);
    expect(fn).toHaveBeenCalledTimes(1);
    w.credit(5, 'elsewhere');
    expect(fn).toHaveBeenCalledTimes(2);
    off();
    w.credit(5, 'elsewhere');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

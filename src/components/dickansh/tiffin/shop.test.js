import { describe, expect, it } from 'vitest';
import { BASE, UPGRADES, buy, effectsOf, freshShop, readShop, walletOf } from './shop';

const save = (tips) => ({ v: 1, day: 3, points: 200, tips, best: 4, served: 9 });

describe('the shop’s save', () => {
  it('reads nothing, rubbish or an old save as nothing bought', () => {
    for (const raw of [null, undefined, '', 'x', 42, [], { v: 1, day: 3, tips: 900 }, { shop: 'no' }, { shop: [] }]) expect(readShop(raw)).toEqual(freshShop());
  });

  it('keeps what was bought once each, drops what isn’t sold, and its spend', () => {
    const raw = { tips: 900, shop: { owned: ['tray', 'tray', 'rocket', 'bell'], spent: 800.7 } };
    expect(readShop(raw)).toEqual({ v: 1, owned: ['tray', 'bell'], spent: 800 });
    expect(readShop(JSON.stringify(raw))).toEqual(readShop(raw));
  });
});

describe('buying with the tips', () => {
  it('spends from the jar’s all-time tips, what’s left is the wallet', () => {
    expect(walletOf(save(500), freshShop())).toBe(500);
    const s = buy(save(500), freshShop(), 'tray');
    expect(s).toEqual({ v: 1, owned: ['tray'], spent: UPGRADES.tray.price });
    expect(walletOf(save(500), s)).toBe(500 - UPGRADES.tray.price);
  });

  it('won’t sell what you can’t afford, what you have, or what isn’t sold', () => {
    expect(buy(save(UPGRADES.bell.price - 1), freshShop(), 'bell')).toBe(null);
    const s = buy(save(2000), freshShop(), 'bell');
    expect(buy(save(2000), s, 'bell')).toBe(null);
    expect(buy(save(2000), s, 'rocket')).toBe(null);
  });

  it('never spends more than was tipped, whatever is bought in whatever order', () => {
    for (const tips of [0, 250, 700, 1200, 5000]) {
      let s = freshShop();
      for (const id of [...Object.keys(UPGRADES), ...Object.keys(UPGRADES).reverse()]) s = buy(save(tips), s, id) ?? s;
      expect(s.spent).toBeLessThanOrEqual(tips);
      expect(walletOf(save(tips), s)).toBeGreaterThanOrEqual(0);
      expect(s.spent).toBe(s.owned.reduce((a, id) => a + UPGRADES[id].price, 0));
    }
    // (an old save whose tips somehow fell under its spend shows an empty wallet, never less)
    expect(walletOf(save(100), { v: 1, owned: ['tray'], spent: 300 })).toBe(0);
  });
});

describe('what each changes', () => {
  it('is the house as it was with nothing bought', () => {
    expect(effectsOf(freshShop())).toEqual(BASE);
    expect(BASE).toEqual({ hands: 4, patience: 1, ladle: [0.85, 1.15], bellTip: 0 });
  });

  it('a bigger tray, a bench, a better ladle and a brass bell', () => {
    const all = effectsOf({ v: 1, owned: Object.keys(UPGRADES), spent: 0 });
    expect(all.hands).toBe(5);
    expect(all.patience).toBeCloseTo(1.15);
    expect(all.ladle[0]).toBeLessThan(BASE.ladle[0]);
    expect(all.ladle[1]).toBeGreaterThan(BASE.ladle[1]);
    expect(all.bellTip).toBe(5);
    expect(effectsOf({ v: 1, owned: ['tray'], spent: 0 })).toEqual({ ...BASE, hands: 5 });
  });

  it('every upgrade has a name, a price and a line saying what it does', () => {
    for (const [id, u] of Object.entries(UPGRADES)) {
      expect(u.id).toBe(id);
      expect(u.price).toBeGreaterThan(0);
      expect(u.price % 50).toBe(0);
      expect(u.name.length).toBeGreaterThan(3);
      expect(u.does.length).toBeGreaterThan(3);
    }
  });
});

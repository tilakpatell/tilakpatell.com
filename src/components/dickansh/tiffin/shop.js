// What the tips buy: a shelf of things for the kitchen, each bought once
// with the rupees the jar has taken over every day (./day.js's save `tips`),
// and each changing how a day plays. The rules only: ./job.js reads what's
// bought, the HUD shows the shelf (./hud/Shop.jsx), and
// proofs/Proofs/TiffinShop.lean proves the wallet never goes below nought.
//
// Kept in the day's save (./day.js SAVE_KEY) as its `shop`: { v: 1, owned
//   (upgrade ids, each once), spent (₹, all told) }. readShop(raw) reads it
//   from the stored save; an old save has none, nothing bought.
// walletOf(save, shop) → ₹ to spend: the tips taken less what's spent, never
//   below nought.
// buy(save, shop, id) → the shop with it bought, or null (not sold, had
//   already, or more than the wallet).
// effectsOf(shop) → { hands (what the tray holds), patience (a guest's
//   patience is this times theirs), ladle (a side's right amount, in
//   ladles: [low, high]), bellTip (₹ on each tip at four stars or more) }.

export const UPGRADES = {
  ladle: { id: 'ladle', name: 'A better ladle', price: 250, does: 'Each side’s right amount is easier to hit' },
  tray: { id: 'tray', name: 'A bigger tray', price: 300, does: 'Carry five, not four' },
  bench: { id: 'bench', name: 'A bench by the window', price: 400, does: 'Guests wait longer before they walk out' },
  bell: { id: 'bell', name: 'A brass bell', price: 500, does: '₹5 more on every tip at four stars' },
};

export const BASE = { hands: 4, patience: 1, ladle: [0.85, 1.15], bellTip: 0 };

export const freshShop = () => ({ v: 1, owned: [], spent: 0 });

export function readShop(raw) {
  let s = raw;
  if (typeof raw === 'string') {
    try {
      s = JSON.parse(raw);
    } catch {
      return freshShop();
    }
  }
  const sh = s && typeof s === 'object' && !Array.isArray(s) ? s.shop : null;
  if (!sh || typeof sh !== 'object' || Array.isArray(sh)) return freshShop();
  const owned = [...new Set(Array.isArray(sh.owned) ? sh.owned : [])].filter((id) => UPGRADES[id]);
  const spent = Number.isFinite(Number(sh.spent)) ? Math.max(0, Math.floor(Number(sh.spent))) : 0;
  return { v: 1, owned, spent };
}

export const walletOf = (save, shop) => Math.max(0, Math.floor(Number(save?.tips) || 0) - (shop?.spent ?? 0));

export function buy(save, shop, id) {
  const u = UPGRADES[id];
  const s = readShop({ shop });
  if (!u || s.owned.includes(id) || u.price > walletOf(save, s)) return null;
  return { v: 1, owned: [...s.owned, id], spent: s.spent + u.price };
}

export function effectsOf(shop) {
  const has = (id) => Boolean(shop?.owned?.includes(id));
  return {
    hands: has('tray') ? 5 : BASE.hands,
    patience: has('bench') ? 1.15 : BASE.patience,
    ladle: has('ladle') ? [0.8, 1.2] : [...BASE.ladle],
    bellTip: has('bell') ? 5 : BASE.bellTip,
  };
}

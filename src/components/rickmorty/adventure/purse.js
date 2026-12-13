// The purse: Schmeckles, the Rick and Morty worlds' face for the site's one
// wallet (universe/economy.js, through its shared face). This is the only file
// in these worlds that reads or writes the wallet (the owner's choice,
// docs/decisions/2026-12-09-schmeckles-on-the-sites-wallet.md): a Schmeckle
// is a credit, shown by its name here, not a second balance, so what C-137
// pays can be spent at Rick's bench or in the hangar. When the owner's own
// currency lands, this file moves onto it and nothing else changes.
//
// What it pays (./pay.js decides the sums) goes in through the wallet's
// credit(n, why), marked 'rickmorty:<why>' on its log, so economy.js keeps no
// key of these worlds'. What it sells is an item of the wallet's shape whose
// key starts 'rm:' ('rm:perk:heart1', 'rm:tint:…'); it buys nothing else, and
// answers owns() for nothing else. The wallet loads in its own chunk, after
// the page: what's paid before it's there is kept and credited on arrival.
//
// createPurse({ wallet }) → { attach(wallet) → credited now, balance() →
//   whole Schmeckles or null (no wallet yet), pay(n, why) → n paid,
//   canBuy(item) → { ok, why }, buy(item) → boolean, owns(key) → boolean,
//   last ({ n, why, k } | null: the newest pay, k counting them), on(fn) → off }
// usePurse() → { balance, last, pay, canBuy, buy, owns, win(place), won(place), fed(event, out) }:
//   the visit's one purse and its one pay (./pay.js), on the wallet's context;
//   win(place) pays a place's game won (a first win, or a tenth again),
//   won(place) a place's game won again (that, and today's Encore contract
//   if it's one: ./useEncore.js), and
//   fed(event, out) what the adventure's feed brings (./pay.js's payFeed: an
//   episode ended; ./useAdventure.js calls it). Each is the same function
//   every render.
// schmeckles(n) → '300 Schmeckles'; isRmItem(item) → boolean

import { useEffect, useSyncExternalStore } from 'react';
import { localSaves } from '../../../runtime/local';
import { useWallet } from '../../universe/shared/wallet';
import { placeOfTask } from './adventure';
import { createPay, payFeed } from './pay';
import { encoreStore } from './useEncore';

export const RM_PREFIX = 'rm:';
const whole = (n) => Number.isInteger(n) && n > 0;
const isKey = (k) => typeof k === 'string' && k.startsWith(RM_PREFIX) && k.length > RM_PREFIX.length;

export const isRmItem = (item) => Boolean(item) && typeof item === 'object' && isKey(item.key) && Number.isInteger(item.price) && item.price >= 0;
export const schmeckles = (n) => `${Number(n).toLocaleString('en-GB')} Schmeckle${n === 1 ? '' : 's'}`;

export function createPurse({ wallet = null } = {}) {
  let w = null;
  let off = null;
  let owed = []; // [n, why] paid before the wallet came
  let last = null;
  const fns = new Set();
  const tell = () => [...fns].forEach((fn) => fn());

  const purse = {
    attach(next) {
      if (!next || next === w) return 0;
      off?.();
      w = next;
      off = w.on(tell);
      let paid = 0;
      for (const [n, why] of owed) if (w.credit(n, `rickmorty:${why}`)) paid += n;
      owed = [];
      tell();
      return paid;
    },
    balance: () => (w ? w.credits : null),
    pay(n, why = 'pay') {
      if (!whole(n)) return 0;
      const said = typeof why === 'string' && why ? why : 'pay';
      last = { n, why: said, k: (last?.k ?? 0) + 1 };
      if (w) w.credit(n, `rickmorty:${said}`);
      else {
        owed.push([n, said]);
        tell();
      }
      return n;
    },
    canBuy(item) {
      if (!isRmItem(item)) return { ok: false, why: 'invalid' };
      if (!w) return { ok: false, why: 'loading' };
      return w.canBuy(item);
    },
    buy: (item) => Boolean(isRmItem(item) && w && w.buy(item)),
    owns: (key) => Boolean(isKey(key) && w && w.owns(key)),
    get last() {
      return last;
    },
    on(fn) {
      fns.add(fn);
      return () => fns.delete(fn);
    },
  };
  if (wallet) purse.attach(wallet);
  return purse;
}

// One purse and one pay a page visit, as the adventure's store is one
let visit = null;
const visitOf = () => {
  if (visit) return visit;
  const purse = createPurse();
  const pay = createPay({ saves: localSaves() });
  visit = {
    purse,
    win: (place) => purse.pay(pay.win(place), 'win'),
    // (a place's game won again: its repeat's pay, and today's contract if it's one)
    won: (place) => purse.pay(pay.win(place), 'win') + purse.pay(encoreStore().won(place), 'contract'),
    fed: (event, out) => purse.pay(payFeed(pay, event, out, placeOfTask), 'episode'),
    last: () => purse.last,
  };
  return visit;
};

export function usePurse() {
  const v = visitOf();
  const { purse } = v;
  const { economy } = useWallet();
  useEffect(() => {
    if (economy) purse.attach(economy);
  }, [economy, purse]);
  const balance = useSyncExternalStore(purse.on, purse.balance, purse.balance);
  const last = useSyncExternalStore(purse.on, v.last, v.last);
  return { balance, last, pay: purse.pay, canBuy: purse.canBuy, buy: purse.buy, owns: purse.owns, win: v.win, won: v.won, fed: v.fed };
}

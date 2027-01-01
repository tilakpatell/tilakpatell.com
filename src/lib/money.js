// The money of the ship you fly: how the site's one balance (universe/economy.js's
// credits) is shown while a ship is yours, a word over the one credit and never a
// second balance (the Rick and Morty worlds' Schmeckles are the same credit,
// rickmorty/adventure/purse.js; the decision:
// docs/decisions/2026-12-10-a-ships-money-is-a-word-over-the-one-credit.md). No
// rate: canon gives none, so a sum shown is the sum charged. The space
// cruiser's is Schmeckles, the site's Rick and Morty money; the X-wing's and the
// Falcon's Imperial credits, what a Rebel pilot and a smuggler carried between
// Rogue One and Return of the Jedi, and the Star Destroyer's, whose Empire
// mints them; the RV's Walt and Jesse's dollars; with no
// ship, the universe's own credits (¢).
//
// The ship is a value and its listeners, as lib/padInUse.js is: the universe map
// says which ship is yours (setMoneyShip) and lets go of it as it closes; a
// component reads moneyNow with useSyncExternalStore (onMoney), a line's words
// read it as they're said.
//
//   MONEY: { [id]: { id, one, many, mark, before? } }   SHIP_MONEY: { [ship]: money id }
//   moneyOf(ship) → a money (the universe's credits for no ship, or one without its own)
//   priced(n, money?) → '38 ¢', '1,200 Sch', '38 cr', '$38' (a whole sum, no sign: a caller puts + or − before it)
//   said(n, money?) → '1 Schmeckle', '1,200 Imperial credits', '$38'
//   moneyName(money?) → 'credits', 'Schmeckles', 'Imperial credits', 'dollars'
//   moneyNow() → the money shown now; setMoneyShip(ship | null); onMoney(fn) → off()

import { subscribeSet } from './storeBus';

export const MONEY = Object.freeze({
  credits: Object.freeze({ id: 'credits', one: 'credit', many: 'credits', mark: '¢' }),
  schmeckles: Object.freeze({ id: 'schmeckles', one: 'Schmeckle', many: 'Schmeckles', mark: 'Sch' }),
  imperial: Object.freeze({ id: 'imperial', one: 'Imperial credit', many: 'Imperial credits', mark: 'cr' }),
  dollars: Object.freeze({ id: 'dollars', one: 'dollar', many: 'dollars', mark: '$', before: true }),
});

export const SHIP_MONEY = Object.freeze({ cruiser: 'schmeckles', xwing: 'imperial', falcon: 'imperial', rv: 'dollars', destroyer: 'imperial' });

export const moneyOf = (ship) => MONEY[SHIP_MONEY[ship]] ?? MONEY.credits;

let ship = null;
const listeners = new Set();

export const moneyNow = () => moneyOf(ship);
export function setMoneyShip(next) {
  const v = typeof next === 'string' && next ? next : null;
  if (v === ship) return;
  const was = moneyNow();
  ship = v;
  if (moneyNow() !== was) for (const fn of listeners) fn(moneyNow());
}
export const onMoney = (fn) => subscribeSet(listeners, fn);

const whole = (n) => (Number.isFinite(n) ? Math.round(Math.abs(n)) : 0).toLocaleString('en-GB');

export const priced = (n, money = moneyNow()) => (money.before ? `${money.mark}${whole(n)}` : `${whole(n)} ${money.mark}`);
export const said = (n, money = moneyNow()) => (money.before ? priced(n, money) : `${whole(n)} ${Math.round(Math.abs(n)) === 1 ? money.one : money.many}`);
export const moneyName = (money = moneyNow()) => money.many;

// The coffee counter: filter coffee and Irani chai, made as you like. Out on
// its worktop: the decoction jug, the tea (when the chai's open), the pan of
// hot milk, the sugar and the davara. Hold the jug (or the tea) over the
// tumbler to pour it and let go at the mark; the first of the two poured is
// the drink, and the other won’t go in after it. Pour the milk the same way,
// a spoon of sugar each drop, and pull it, tumbler to davara and back: once
// there’s milk in, the pulls keep a beat, and a pull on it raises the froth,
// one off it hardly does. Take it off onto your tray whenever you like:
// before the froth stands up it’s flat, past it, spilt. Nothing is asked:
// what it is is judged when it’s served.
//
// create({ open }) → a station (./free.js's). `open`: the dish ids open.
// judge(facts, dish) → { total, parts, notes }.
// facts: { drink ('coffee' | 'tea' | null), decoction (0–1.3, the jug’s
//   measure poured, right [0.65, 0.8]), milk (the same), sugar (spoons),
//   froth (0–1, right [0.6, 0.8]), pulls }.
// view() → { drink (the dish id it’s drawn as), decoction, milk, sugar,
//   froth, poured (pulls made) }.
// gauge() → the froth once there’s milk in (the jug’s level till then), and
//   beat: where the pulls’ beat is (0–1, on it at 0; null till the milk’s in).

import { bandScore, clamp01 } from './kit';
import { dishesAt, foodOf, scored } from './free';

export const MARK = [0.65, 0.8];
export const FROTH = [0.6, 0.8];
export const FROTH_A_PULL = 0.25; // (a pull on the beat; one off it, a third of that)
export const BEAT = 0.9; // seconds between pulls
export const SLACK = 0.13; // (of a beat, either side of it, still on it)
export const SPOONS = { filter_coffee: 1, irani_chai: 2 };
const MAX_SPOONS = 5;
const MAX = 1.3; // (the jug or the pan run on past the mark, to the brim)
const RATE = { decoction: 0.35, milk: 0.4 }; // of the measure, a second
const DRINK = { filter_coffee: 'coffee', irani_chai: 'tea' };
const SIP = 0.02; // (less than this poured isn’t in)
// the jug (or the tea, or the pan) a pour is from: what it fills, and the drink it makes
const POURS = { 'pour:decoction': ['decoction', 'coffee'], 'pour:tea': ['decoction', 'tea'], 'pour:milk': ['milk', null] };

export function judge(f, dish) {
  const want = SPOONS[dish.id] ?? 1;
  return scored([
    { id: 'drink', weight: 25, v: f.drink === DRINK[dish.id] ? 1 : 0, note: 'Wrong drink' },
    { id: 'decoction', weight: 15, v: bandScore(f.decoction, MARK), note: f.decoction < MARK[0] ? 'Weak' : 'Too strong' },
    { id: 'milk', weight: 15, v: bandScore(f.milk, MARK), note: f.milk < MARK[0] ? 'Too little milk' : 'Too milky' },
    { id: 'sugar', weight: 15, v: 1 - 0.35 * Math.abs(f.sugar - want), note: f.sugar < want ? 'Not sweet enough' : 'Too sweet' },
    { id: 'froth', weight: 30, v: bandScore(f.froth, FROTH), note: f.froth < FROTH[0] ? 'Flat' : 'Spilt' },
  ]);
}

export function create({ open } = {}) {
  const chai = dishesAt('coffee', open).includes('irani_chai');
  let s;
  const reset = () => {
    s = { drink: null, decoction: 0, milk: 0, sugar: 0, froth: 0, pulls: 0, pouring: null, clock: 0 };
  };
  reset();
  const milky = () => s.milk > SIP;
  const on = () => s.decoction > SIP || milky() || s.sugar > 0;
  const facts = () => ({ drink: s.drink, decoction: s.decoction, milk: s.milk, sugar: s.sugar, froth: s.froth, pulls: s.pulls });
  // (the beat's clock runs from the milk going in; how far from the nearest beat, as a share of one)
  const beatAt = () => (s.clock / BEAT) % 1;
  const offBy = () => Math.min(beatAt(), 1 - beatAt());

  const api = {
    kind: 'coffee',
    get phase() {
      if (!on()) return 'empty';
      return s.froth > FROTH[1] ? 'burning' : s.froth >= FROTH[0] ? 'ready' : 'cooking';
    },
    get look() {
      return s.drink === 'tea' ? 'irani_chai' : 'filter_coffee';
    },
    tools() {
      const list = [{ id: 'pour:decoction', look: 'decoction', how: 'pour', to: 'work', name: 'Decoction' }];
      if (chai) list.push({ id: 'pour:tea', look: 'tea', how: 'pour', to: 'work', name: 'Tea' });
      list.push({ id: 'pour:milk', look: 'milk', how: 'pour', to: 'work', name: 'Hot milk' });
      list.push({ id: 'sugar', look: 'sugar', how: 'drop', to: 'work', name: 'A spoon of sugar' });
      list.push({ id: 'pull', look: 'davara', how: 'click', to: 'work', name: 'Pull it' });
      if (api.canTake) list.push({ id: 'take', look: 'take:coffee', how: 'take', to: 'tray', name: 'Take it off' });
      return list;
    },
    act(id, type) {
      const pour = POURS[id];
      if (pour) {
        const [into, drink] = pour;
        if (type === 'pour-end') {
          if (s.pouring?.id === id) s.pouring = null;
          return true;
        }
        // (one pour at a time, and the tea only when the chai's open)
        if (type !== 'pour-start' || s.pouring || (id === 'pour:tea' && !chai)) return false;
        // (the first of the decoction or the tea is the drink; the other won’t go in after it)
        if ((drink && s.drink && s.drink !== drink) || s[into] >= MAX) return false;
        if (drink) s.drink = drink;
        s.pouring = { id, into };
        return true;
      }
      if (id === 'sugar') {
        if (type !== 'drop' || s.sugar >= MAX_SPOONS) return false;
        s.sugar += 1;
        return true;
      }
      if (id === 'pull') {
        // (nothing to froth till the milk’s in, and not while it’s pouring)
        if (type !== 'click' || !milky() || s.pouring) return false;
        s.froth = Math.min(1, s.froth + (offBy() <= SLACK ? FROTH_A_PULL : FROTH_A_PULL / 3));
        s.pulls += 1;
        return true;
      }
      return false;
    },
    tick(dt) {
      if (!(dt > 0)) return;
      if (milky()) s.clock += dt;
      if (s.pouring) {
        const { into } = s.pouring;
        s[into] = Math.min(MAX, s[into] + RATE[into] * dt);
        if (s[into] >= MAX) s.pouring = null;
      }
    },
    view() {
      return { drink: api.look, decoction: s.decoction, milk: s.milk, sugar: s.sugar, froth: s.froth, poured: s.pulls };
    },
    gauge() {
      if (!on()) return null;
      const [value, target] = milky() ? [s.froth, FROTH] : [s.decoction, MARK];
      return { kind: 'level', value: clamp01(value), target, inBand: value >= target[0] && value <= target[1], beat: milky() ? beatAt() : null };
    },
    get canTake() {
      return on() && !s.pouring;
    },
    facts,
    take() {
      if (!api.canTake) return null;
      const food = foodOf('coffee', facts(), judge, open);
      reset();
      return food;
    },
  };
  return api;
}

import { describe, expect, it } from 'vitest';
import { EVENTS, EVENTS_FROM, INSPECTOR_POINTS, eventBonus, eventOf, withEvent } from './events';
import { planDay } from './day';
import { dressDay, freshBook } from './regulars';
import { DISHES, dishesFor } from './menu';

const SEEDS = Array.from({ length: 30 }, (_, i) => i * 7919 + 11);
const plan = (day, seed, points = 900) => dressDay(planDay({ v: 1, day, points, tips: 0, best: 0, served: 0 }, seed), freshBook(), seed);

describe('the day’s event', () => {
  it('none before day three, at most one a day after, the same for the day whatever the seed', () => {
    for (let day = 1; day < EVENTS_FROM; day++) expect(eventOf(day)).toBe(null);
    const seen = new Set();
    let none = 0;
    for (let day = EVENTS_FROM; day < 80; day++) {
      const e = eventOf(day);
      expect(e === null || EVENTS[e]).toBeTruthy();
      expect(eventOf(day)).toBe(e);
      if (e) seen.add(e);
      else none += 1;
    }
    expect(seen.size).toBe(Object.keys(EVENTS).length);
    expect(none).toBeGreaterThan(5);
    for (const e of Object.values(EVENTS)) expect(e.name.length && e.say.length).toBeTruthy();
  });

  it('leaves a day with no event as it was', () => {
    for (const seed of SEEDS) expect(withEvent(plan(4, seed), null, seed)).toEqual(plan(4, seed));
  });

  it('a rush brings three in together, still in the order they come', () => {
    for (const seed of SEEDS) {
      const p = withEvent(plan(6, seed), 'rush', seed);
      expect(p.event).toBe('rush');
      const a = p.guests.map((g) => g.arrive);
      for (let i = 1; i < a.length; i++) expect(a[i]).toBeGreaterThan(a[i - 1]);
      const together = a.some((x, i) => i + 2 < a.length && a[i + 2] - x <= 2.01);
      expect(together).toBe(true);
      expect(p.guests[0].arrive).toBe(plan(6, seed).guests[0].arrive);
    }
  });

  it('the party over the road orders big, from what’s open, and waits longer', () => {
    for (const seed of SEEDS) {
      const was = plan(6, seed);
      const p = withEvent(was, 'party', seed);
      const g = p.guests.filter((x) => x.order.big);
      expect(g).toHaveLength(1);
      const [big] = g;
      expect(big.vip).toBe(false);
      expect(big.who ?? null).toBe(null);
      expect(big.order.items.length).toBeGreaterThanOrEqual(3);
      expect(new Set(big.order.items.map((i) => i.dish)).size).toBe(big.order.items.length);
      for (const i of big.order.items) expect(dishesFor(p.rank)).toContain(i.dish);
      for (const i of big.order.items) expect(i.sides).toEqual(DISHES[i.dish].sides);
      const before = was.guests.find((x) => x.id === big.id);
      expect(big.patience).toBeGreaterThan(before.patience);
      expect(new Set(p.guests.map((x) => x.name)).size).toBe(p.guests.length);
    }
  });

  it('the health inspector is one guest, marked', () => {
    for (const seed of SEEDS) {
      const p = withEvent(plan(5, seed), 'inspector', seed);
      expect(p.guests.filter((x) => x.order.inspector)).toHaveLength(1);
      expect(p.guests.find((x) => x.order.inspector).vip).toBe(false);
    }
  });
});

describe('what an event’s guest adds', () => {
  const r = (stars, tip = 40, points = 60) => ({ stars, tip, points, walked: false });
  it('the party tips twice over', () => {
    expect(eventBonus({ r: r(4, 40), order: { big: true } })).toEqual({ tip: 40, points: 0, marks: ['party'] });
  });
  it('the inspector pays points for four stars, nothing for less', () => {
    expect(INSPECTOR_POINTS).toBe(50);
    expect(eventBonus({ r: r(4.5), order: { inspector: true } })).toEqual({ tip: 0, points: 50, marks: ['inspector'] });
    expect(eventBonus({ r: r(3.5), order: { inspector: true } })).toEqual({ tip: 0, points: 0, marks: [] });
  });
  it('nothing for anyone else or a walk-out', () => {
    expect(eventBonus({ r: r(5), order: {} })).toEqual({ tip: 0, points: 0, marks: [] });
    expect(eventBonus({ r: { stars: 0, tip: 0, points: 0, walked: true }, order: { big: true, inspector: true } })).toEqual({ tip: 0, points: 0, marks: [] });
    expect(eventBonus()).toEqual({ tip: 0, points: 0, marks: [] });
  });
});

import { describe, expect, it } from 'vitest';
import { KING, KING_FROM, SAVE_KEY, asOwner, endDay, load, planDay, rate } from './day';
import { DISHES, LAST_RANK, RANKS, SIDES, dishesFor, rankOf } from './menu';

const SEEDS = Array.from({ length: 30 }, (_, i) => i * 7919 + 11);
const saveAt = (day, points = 0) => ({ v: 1, day, points, tips: 0, best: 0, served: 0, learnt: [] });

describe('the save', () => {
  it('starts fresh from nothing or rubbish', () => {
    const fresh = { v: 1, day: 1, points: 0, tips: 0, best: 0, served: 0, learnt: [] };
    for (const raw of [null, undefined, '', 'not json', '[1,2]', 42, [], 'null', '{"day":"x"}']) expect(load(raw)).toEqual(fresh);
    expect(SAVE_KEY).toBe('tp-dickansh-tiffin');
  });

  it('keeps what it knows, clamped, from a string or an object', () => {
    const kept = { v: 1, day: 4, points: 512, tips: 230, best: 4.5, served: 17, learnt: ['tawa', 'coffee'] };
    expect(load(JSON.stringify(kept))).toEqual(kept);
    expect(load({ ...kept, extra: 'x' })).toEqual(kept);
    expect(load({ day: -3, points: -10, tips: 'lots', best: 9, served: 2.7 })).toEqual({ v: 1, day: 1, points: 0, tips: 0, best: 5, served: 2, learnt: [] });
    expect(load({ day: 2.9 }).day).toBe(2);
    // (the stations learnt: only real ones, each once, in the stations' order)
    expect(load({ learnt: ['coffee', 'oven', 'tawa', 'coffee', 7] }).learnt).toEqual(['tawa', 'coffee']);
    expect(load({ learnt: 'tawa' }).learnt).toEqual([]);
  });
});

describe('a day’s plan', () => {
  it('is the same day for the same seed, and another for another', () => {
    for (const seed of SEEDS) expect(planDay(saveAt(3), seed)).toEqual(planDay(saveAt(3), seed));
    expect(new Set(SEEDS.map((s) => JSON.stringify(planDay(saveAt(3), s)))).size).toBe(SEEDS.length);
  });

  it('brings more guests each day, ten at most, in the order they arrive', () => {
    for (const day of [1, 2, 4, 7, 12, 40]) {
      for (const seed of SEEDS.slice(0, 8)) {
        const p = planDay(saveAt(day), seed);
        expect(p.day).toBe(day);
        expect(p.guests).toHaveLength(Math.min(10, 3 + day));
        expect(p.guests[0].arrive).toBe(3);
        for (let i = 1; i < p.guests.length; i++) expect(p.guests[i].arrive).toBeGreaterThan(p.guests[i - 1].arrive);
        expect(new Set(p.guests.map((g) => g.id)).size).toBe(p.guests.length);
        expect(new Set(p.guests.map((g) => g.name)).size).toBe(p.guests.length);
        for (const g of p.guests) {
          expect(g.patience).toBeGreaterThanOrEqual(45);
          expect(p.close).toBeGreaterThanOrEqual(g.arrive + g.patience);
          expect(Number.isInteger(g.look)).toBe(true);
        }
      }
    }
  });

  it('brings them sooner and less patient as the days go on', () => {
    const spanOf = (day) =>
      SEEDS.reduce((a, s) => {
        const g = planDay(saveAt(day), s).guests;
        return a + (g.at(-1).arrive - g[0].arrive) / (g.length - 1);
      }, 0);
    expect(spanOf(8)).toBeLessThan(spanOf(1) * 0.8);
    const patienceOf = (day) => {
      const each = SEEDS.flatMap((s) =>
        planDay(saveAt(day), s)
          .guests.filter((g) => !g.vip)
          .map((g) => g.patience / (75 + 30 * (g.order.items.length + (g.order.drink ? 0.5 : 0)))),
      );
      return each.reduce((a, b) => a + b, 0) / each.length;
    };
    expect(patienceOf(10)).toBeLessThan(patienceOf(1) * 0.85);
  });

  it('only orders what is unlocked, from one item on the first rank to three later', () => {
    RANKS.forEach((rank, r) => {
      const open = new Set(dishesFor(r));
      let most = 0;
      for (const seed of SEEDS) {
        for (const g of planDay(saveAt(3, rank.points), seed).guests) {
          const { items, drink } = g.order;
          expect(items.length).toBeGreaterThanOrEqual(1);
          expect(items.length).toBeLessThanOrEqual(3);
          most = Math.max(most, items.length);
          expect(new Set(items.map((i) => i.dish)).size).toBe(items.length);
          for (const item of items) {
            expect(open.has(item.dish)).toBe(true);
            expect(DISHES[item.dish].kind).not.toBe('drink');
            for (const s of item.sides) expect(SIDES[s]).toBeTruthy();
          }
          if (drink) {
            expect(open.has(drink)).toBe(true);
            expect(DISHES[drink].kind).toBe('drink');
          }
        }
      }
      expect(most).toBe(r < 2 ? 1 : r < 4 ? 2 : 3);
    });
  });

  it('sometimes changes a side, and says so on the ticket', () => {
    const items = SEEDS.flatMap((s) => planDay(saveAt(6, 900), s).guests.flatMap((g) => g.order.items));
    const changed = items.filter((i) => i.note);
    expect(changed.length).toBeGreaterThan(0);
    expect(changed.length).toBeLessThan(items.length / 2);
    for (const i of changed) {
      expect(i.sides).not.toEqual(DISHES[i.dish].sides);
      expect(i.note).toMatch(/^(No|Extra) /);
    }
  });

  it('brings the King in now and then from day five, last, ordering a lot', () => {
    for (const seed of SEEDS) for (const day of [1, 2, 3, 4]) expect(planDay(saveAt(day), seed).guests.some((g) => g.vip || g.name === KING.name)).toBe(false);
    const kings = SEEDS.flatMap((s) => planDay(saveAt(KING_FROM + 2, 2000), s).guests.filter((g) => g.vip));
    expect(kings.length).toBeGreaterThan(0);
    expect(kings.length).toBeLessThan(SEEDS.length);
    for (const seed of SEEDS) {
      const g = planDay(saveAt(KING_FROM + 2, 2000), seed).guests;
      g.slice(0, -1).forEach((x) => expect(x.vip).toBe(false));
      if (g.at(-1).vip) {
        expect(g.at(-1).name).toBe(KING.name);
        expect(g.at(-1).order.items).toHaveLength(3);
        expect(g.at(-1).order.drink).toBeTruthy();
        expect(g.at(-1).order.vip).toBe(true);
      }
    }
  });
});

describe('a guest’s verdict', () => {
  const order = { items: [{ dish: 'masala_dosa', sides: ['coconut_chutney', 'sambar'] }], drink: 'filter_coffee', vip: false };

  it('gives five stars and a tip for perfect food served quickly', () => {
    const r = rate({ order, results: [100, 100, 100], waited: 20, patience: 100 });
    expect(r.stars).toBe(5);
    expect(r.tip).toBeGreaterThan(0);
    expect(r.points).toBeGreaterThan(0);
    expect(r.bill).toBe(120);
    expect(r.notes).toContain('Quick!');
    expect(r.walked).toBe(false);
  });

  it('keeps the stars between nothing and five, in halves', () => {
    for (let q = 0; q <= 100; q += 7) {
      for (const waited of [0, 50, 90, 130, 400]) {
        const r = rate({ order, results: [q, q], waited, patience: 100 });
        expect(r.stars).toBeGreaterThanOrEqual(0);
        expect(r.stars).toBeLessThanOrEqual(5);
        expect(Number.isInteger(r.stars * 2)).toBe(true);
        expect(r.tip).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('marks them down for waiting past their patience', () => {
    const on = rate({ order, results: [90, 90], waited: 60, patience: 100 });
    const late = rate({ order, results: [90, 90], waited: 140, patience: 100 });
    expect(late.stars).toBeLessThan(on.stars);
    expect(late.tip).toBeLessThanOrEqual(on.tip);
    expect(late.notes).toContain('Kept waiting');
  });

  it('marks worse food lower', () => {
    expect(rate({ order, results: [40, 50], waited: 30, patience: 100 }).stars).toBeLessThan(rate({ order, results: [95, 92], waited: 30, patience: 100 }).stars);
  });

  it('rates a walk-out at nothing', () => {
    expect(rate({ order, walked: true, waited: 200, patience: 100 })).toEqual({ stars: 0, tip: 0, points: 0, bill: 0, walked: true, notes: ['Walked out'] });
  });

  it('takes a station’s whole score and passes on its note', () => {
    const r = rate({ order, results: [{ total: 60, notes: ['Burnt'] }, 100, 100], waited: 70, patience: 100 });
    expect(r.notes).toContain('Burnt');
    expect(r.stars).toBeLessThan(5);
  });

  it('has the King tip three times over', () => {
    const plain = rate({ order, results: [100], waited: 10, patience: 100 });
    const king = rate({ order: { ...order, vip: true }, results: [100], waited: 10, patience: 100 });
    expect(king.tip).toBe(plain.tip * 3);
    expect(king.points).toBe(plain.points * 2);
  });
});

describe('the day’s end', () => {
  const great = { stars: 5, tip: 30, points: 60, bill: 120, walked: false, notes: [] };
  const walked = rate({ walked: true });

  it('moves the save on a day and adds up the points, tips and guests', () => {
    const r = endDay(saveAt(2, 10), [great, great, walked]);
    expect(r.save).toEqual({ v: 1, day: 3, points: 130, tips: 60, best: 3.3, served: 2, learnt: [] });
    expect(r.summary).toEqual({ guests: 3, served: 2, walked: 1, stars: 3.3, tips: 60, points: 120 });
  });

  it('grades the day by its stars, walk-outs counting nothing', () => {
    expect(endDay(saveAt(1), [great, great]).grade).toBe('S');
    expect(endDay(saveAt(1), [great, { ...great, stars: 3.5 }]).grade).toBe('A');
    expect(endDay(saveAt(1), [great, walked]).grade).toBe('C');
    expect(endDay(saveAt(1), [walked, walked]).grade).toBe('D');
    expect(endDay(saveAt(1), []).grade).toBe('D');
  });

  it('ranks up across a threshold and says what it opened', () => {
    const r = endDay(saveAt(2, RANKS[1].points - 20), [great]);
    expect(r.rankUp).toBe(true);
    expect(r.rank).toBe(1);
    expect(r.unlocked).toEqual({ dishes: RANKS[1].dishes, decor: RANKS[1].decor });
    const stay = endDay(saveAt(2, 0), [{ ...great, points: 10 }]);
    expect(stay.rankUp).toBe(false);
    expect(stay.unlocked).toEqual({ dishes: [], decor: [] });
    const leap = endDay(saveAt(9, RANKS[4].points - 1), [{ ...great, points: RANKS[6].points - RANKS[4].points + 1 }]);
    expect(leap.rank).toBe(6);
    expect(leap.unlocked.dishes).toEqual([...RANKS[4].dishes, ...RANKS[5].dishes, ...RANKS[6].dishes]);
  });

  it('keeps the best day’s stars', () => {
    expect(endDay({ ...saveAt(5), best: 4.8 }, [{ ...great, stars: 3 }]).save.best).toBe(4.8);
    expect(endDay({ ...saveAt(5), best: 2 }, [{ ...great, stars: 3 }]).save.best).toBe(3);
  });

  it('plays a whole first day through to a rank-up', () => {
    let save = load(null);
    for (let d = 0; d < 3; d++) {
      const plan = planDay(save, d + 1);
      const rated = plan.guests.map((g) => rate({ order: g.order, results: g.order.items.map(() => 92), waited: g.patience * 0.4, patience: g.patience }));
      save = endDay(save, rated).save;
    }
    expect(save.day).toBe(4);
    expect(save.points).toBeGreaterThanOrEqual(RANKS[1].points);
  });
});

describe('starting as the Owner', () => {
  it('lifts a save to the Owner’s points, keeping the rest, and never lowers one', () => {
    const s = asOwner({ v: 1, day: 3, points: 120, tips: 40, best: 4, served: 9 });
    expect(rankOf(s.points)).toBe(LAST_RANK);
    expect(s).toMatchObject({ day: 3, tips: 40, best: 4, served: 9 });
    expect(planDay(s, 5).rank).toBe(LAST_RANK);
    expect(asOwner({ v: 1, day: 30, points: 9000, tips: 0, best: 0, served: 0 }).points).toBe(9000);
    expect(rankOf(asOwner(null).points)).toBe(LAST_RANK);
  });
});

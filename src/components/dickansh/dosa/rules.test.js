import { describe, expect, it } from 'vitest';
import { DOSAS, FILLINGS, FOLDS, GUESTS, MENU, SIDES, band, cookStep, grade, hardness, keepBest, line, perfect, score, shift, spreadStep, stars } from './rules';

const SEEDS = Array.from({ length: 40 }, (_, i) => i * 7919 + 3);

describe('the menu', () => {
  it('names every dosa, filling, fold and side in Telugu and English', () => {
    for (const table of [DOSAS, FILLINGS, FOLDS, SIDES, MENU.batters]) {
      for (const item of Object.values(table)) {
        expect(item.te).toMatch(/[ఀ-౿]/);
        expect(item.en.length).toBeGreaterThan(2);
      }
    }
    expect(Object.keys(DOSAS)).toEqual(expect.arrayContaining(['masala', 'plain', 'pesarattu', 'mla', 'gheekaram', 'podi', 'onionrava', 'cheese', 'paneer']));
    expect(DOSAS.pesarattu.te).toBe('పెసరట్టు');
    expect(SIDES.gongura.te).toBe('గోంగూర');
    expect(DOSAS.mla.fillings).toContain('upma');
  });
});

describe('a shift', () => {
  it('is the same shift for the same seed, and six to eight guests with the King last', () => {
    for (const seed of SEEDS) {
      const a = shift(seed);
      expect(shift(seed)).toEqual(a);
      expect(a.guests.length).toBeGreaterThanOrEqual(6);
      expect(a.guests.length).toBeLessThanOrEqual(8);
      const last = a.guests.at(-1);
      expect(last.guest.id).toBe('king');
      expect(last.order.vip).toBe(true);
      expect(last.order.size).toBe('family');
      expect(a.guests.slice(0, -1).every((g) => !g.order.vip && g.guest.id !== 'king')).toBe(true);
      // (nobody comes twice)
      expect(new Set(a.guests.map((g) => g.guest.id)).size).toBe(a.guests.length);
    }
    expect(new Set(SEEDS.map((s) => JSON.stringify(shift(s)))).size).toBeGreaterThan(30);
  });

  it('only asks for what is on the menu', () => {
    for (const seed of SEEDS) {
      for (const { order } of shift(seed).guests) {
        expect(DOSAS[order.dish]).toBeTruthy();
        expect(MENU.batters[order.batter]).toBeTruthy();
        expect(FOLDS[order.fold]).toBeTruthy();
        for (const f of order.fillings) expect(FILLINGS[f]).toBeTruthy();
        for (const [s, n] of Object.entries(order.sides)) {
          expect(SIDES[s]).toBeTruthy();
          expect([1, 2, 3]).toContain(n);
        }
        expect(['pale', 'golden', 'crisp']).toContain(order.doneness);
        expect(order.patience).toBeGreaterThan(30);
      }
    }
  });

  it('gets harder through the shift, and the King’s order is the hardest', () => {
    let early = 0;
    let late = 0;
    for (const seed of SEEDS) {
      const g = shift(seed).guests;
      const h = g.map((x) => hardness(x.order));
      const half = Math.floor((g.length - 1) / 2);
      early += h.slice(0, half).reduce((a, b) => a + b, 0) / half;
      late += h.slice(half, -1).reduce((a, b) => a + b, 0) / (g.length - 1 - half);
      expect(h.at(-1)).toBe(Math.max(...h));
      expect(Object.keys(g[0].order.sides).length).toBeLessThanOrEqual(2);
      expect(Object.keys(g.at(-2).order.sides).length).toBeGreaterThanOrEqual(2);
      expect(g.at(-1).order.fillings.length).toBeGreaterThan(g[0].order.fillings.length);
    }
    expect(late).toBeGreaterThan(early * 1.5);
  });
});

describe('the tawa', () => {
  it('names the doneness bands in order', () => {
    expect([0, 0.2, 0.5, 0.7, 0.9].map(band)).toEqual(['raw', 'pale', 'golden', 'crisp', 'burnt']);
  });

  it('spreads wider while held and evener with a swirl', () => {
    const s0 = { size: 0, even: 0.5 };
    const held = spreadStep(s0, 1);
    expect(held.size).toBeGreaterThan(0.15);
    expect(held.even).toBe(0.5);
    expect(spreadStep(s0, 1, Math.PI * 2).even).toBeGreaterThan(0.6);
    expect(spreadStep(s0, 1, 0, true).even).toBeGreaterThan(0.6);
    expect(spreadStep({ size: 0.99, even: 0.99 }, 5, 50).size).toBe(1);
    expect(spreadStep({ size: 0.99, even: 0.99 }, 5, 50).even).toBe(1);
    expect(cookStep(0.3, 1)).toBeGreaterThan(0.3);
    expect(cookStep(0.3, 1, 'family')).toBeLessThan(cookStep(0.3, 1));
  });
});

describe('scoring a dosa', () => {
  const { order } = shift(42).guests[3];

  it('gives a perfect dosa, served quickly, five stars and a tip', () => {
    const r = score(order, perfect(order), 5);
    expect(r.stations).toEqual({ order: 100, tawa: 100, fill: 100, plate: 100 });
    expect(r.total).toBe(100);
    expect(r.stars).toBe(5);
    expect(r.tip).toBeGreaterThan(0);
  });

  it('marks a wrong fold down at the fill station only', () => {
    const made = perfect(order);
    made.fold = Object.keys(FOLDS).find((f) => f !== order.fold);
    const r = score(order, made, 5);
    expect(r.stations.fill).toBe(70);
    expect(r.stations.tawa).toBe(100);
    expect(r.stations.plate).toBe(100);
    expect(r.stars).toBeLessThan(5);
  });

  it('marks a missing side or a wrong amount down at the plate', () => {
    const made = perfect(order);
    const [first] = Object.keys(order.sides);
    delete made.sides[first];
    const r = score(order, made, 5);
    expect(r.stations.plate).toBeLessThan(100);
    expect(r.stations.fill).toBe(100);
    const off = perfect(order);
    off.sides[first] = order.sides[first] === 3 ? 2 : order.sides[first] + 1;
    expect(score(order, off, 5).stations.plate).toBeGreaterThan(r.stations.plate);
    const extra = perfect(order);
    const unasked = Object.keys(SIDES).find((s) => !(s in order.sides));
    extra.sides[unasked] = 2;
    expect(score(order, extra, 5).stations.plate).toBeLessThan(100);
  });

  it('marks a burnt dosa down hard at the tawa', () => {
    const made = perfect(order);
    made.cook = 0.95;
    const r = score(order, made, 5);
    expect(r.stations.tawa).toBeLessThanOrEqual(60);
    expect(r.stations.fill).toBe(100);
    expect(r.stars).toBeLessThan(5);
    const close = perfect(order);
    close.cook = order.doneness === 'crisp' ? 0.55 : 0.68;
    expect(score(order, close, 5).stations.tawa).toBeGreaterThan(r.stations.tawa);
  });

  it('marks missing fillings, the wrong batter and a lumpy spread down', () => {
    const made = perfect(order);
    made.fillings = [];
    expect(score(order, made, 5).stations.fill).toBeLessThan(100);
    const batter = perfect(order);
    batter.batter = Object.keys(MENU.batters).find((b) => b !== order.batter);
    expect(score(order, batter, 5).stations.tawa).toBe(80);
    const lumpy = perfect(order);
    lumpy.spread = { size: 0.3, even: 0.4 };
    expect(score(order, lumpy, 5).stations.tawa).toBeLessThan(80);
  });

  it('lowers the score the longer the guest waits', () => {
    const made = perfect(order);
    const quick = score(order, made, 10);
    const slow = score(order, made, order.patience);
    const gone = score(order, made, order.patience * 2);
    expect(quick.stations.order).toBe(100);
    expect(slow.stations.order).toBeLessThan(100);
    expect(gone.stations.order).toBe(0);
    expect(gone.total).toBeLessThan(slow.total);
    expect(slow.total).toBeLessThan(quick.total);
  });

  it('turns totals into stars, and the King tips best', () => {
    expect([100, 95, 94, 82, 65, 50, 30, 10].map(stars)).toEqual([5, 5, 4, 4, 3, 2, 1, 0]);
    const king = shift(42).guests.at(-1).order;
    expect(score(king, perfect(king), 5).tip).toBeGreaterThan(score(order, perfect(order), 5).tip);
  });

  it('gives each guest a line to say, by how it went', () => {
    for (const g of [...GUESTS, shift(1).guests.at(-1).guest]) {
      for (const s of [0, 3, 5]) expect(line(g, s, 1).length).toBeGreaterThan(5);
    }
  });
});

describe('grading the shift', () => {
  const at = (...totals) => totals.map((total, i) => ({ total, stars: stars(total), tip: 10 * i }));

  it('grades on the average, S to D', () => {
    expect(grade(at(100, 92, 92)).grade).toBe('S');
    expect(grade(at(92, 91, 91)).grade).toBe('A');
    expect(grade(at(80, 80)).grade).toBe('A');
    expect(grade(at(79, 80)).grade).toBe('B');
    expect(grade(at(65, 65)).grade).toBe('B');
    expect(grade(at(64, 64)).grade).toBe('C');
    expect(grade(at(50)).grade).toBe('C');
    expect(grade(at(49)).grade).toBe('D');
    expect(grade([]).grade).toBe('D');
  });

  it('adds up the stars and tips, and finds the best dosa', () => {
    const g = grade(at(70, 99, 85));
    expect(g.stars).toBe(3 + 5 + 4);
    expect(g.of).toBe(15);
    expect(g.tips).toBe(30);
    expect(g.best).toBe(1);
    expect(g.average).toBe(85);
  });

  it('keeps the best shift on this device', () => {
    expect(keepBest(null, { grade: 'B', stars: 20 })).toEqual({ best: 'B', stars: 20 });
    expect(keepBest({ best: 'A', stars: 30 }, { grade: 'B', stars: 35 })).toEqual({ best: 'A', stars: 30 });
    expect(keepBest({ best: 'A', stars: 30 }, { grade: 'S', stars: 25 })).toEqual({ best: 'S', stars: 25 });
    expect(keepBest({ best: 'A', stars: 30 }, { grade: 'A', stars: 33 })).toEqual({ best: 'A', stars: 33 });
    expect(keepBest({ best: 'nonsense' }, { grade: 'D', stars: 1 })).toEqual({ best: 'D', stars: 1 });
  });
});

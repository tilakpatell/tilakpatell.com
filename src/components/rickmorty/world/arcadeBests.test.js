import { describe, expect, it } from 'vitest';
import { ARCADE, BESTS, GHOST, arcadeBests, bestLine, keptSaid, medalOf, rankOf, sewerFloor, shownOf } from './arcadeBests';
import { TUNING as SEWER } from './sewer/rules';
import { TUNING as SKIP, skipsFor } from './town/skip';
import { QUIZ } from './rules';

// a store as lib/hooks.js's local is: get(key, fallback), set(key, value)
const store = (init = {}) => {
  const m = new Map(Object.entries(init).map(([k, v]) => [k, JSON.stringify(v)]));
  return { get: (k, f = null) => (m.has(k) ? JSON.parse(m.get(k)) : f), set: (k, v) => m.set(k, JSON.stringify(v)) };
};

describe('the arcade’s bests (tp-c137-arcade)', () => {
  it('keeps a first run, and after it only a better one: the least time, the most skips, the most right', () => {
    const s = store();
    const b = arcadeBests(s);
    expect(b.keep('chase', 41.26)).toEqual({ kept: true, best: 41.3, was: null });
    expect(b.keep('chase', 50)).toEqual({ kept: false, best: 41.3, was: 41.3 });
    expect(b.keep('chase', 38)).toEqual({ kept: true, best: 38, was: 41.3 });
    expect(b.keep('pond', 4)).toMatchObject({ kept: true, best: 4 });
    expect(b.keep('pond', 3)).toMatchObject({ kept: false, best: 4 });
    expect(b.keep('pond', 6)).toMatchObject({ kept: true, best: 6 });
    expect(b.keep('quiz', 8)).toMatchObject({ kept: true, best: 8 });
    expect(s.get(ARCADE)).toEqual({ chase: 38, pond: 6, quiz: 8 });
  });

  it('keeps over what another tab kept since, never over its own old copy', () => {
    const s = store({ [ARCADE]: { sewer: 44 } });
    const b = arcadeBests(s);
    s.set(ARCADE, { sewer: 40, quiz: 9 }); // (the other tab)
    expect(b.keep('sewer', 42)).toMatchObject({ kept: false, best: 40 });
    expect(b.keep('chase', 60)).toMatchObject({ kept: true });
    expect(s.get(ARCADE)).toEqual({ sewer: 40, quiz: 9, chase: 60 });
  });

  it('turns away what isn’t a run: an unknown game, a negative, not a number; and reads past junk', () => {
    const b = arcadeBests(store({ [ARCADE]: { chase: 'fast', sewer: -3, pond: 5, nope: 1 } }));
    expect(b.read()).toEqual({ pond: 5 });
    expect(b.keep('nope', 3).kept).toBe(false);
    expect(b.keep('chase', -1).kept).toBe(false);
    expect(b.keep('chase', NaN).kept).toBe(false);
    expect(arcadeBests(store({ [ARCADE]: [1, 2] })).read()).toEqual({});
    // (skips and marks are whole: a half is floored)
    expect(b.keep('quiz', 7.9)).toMatchObject({ kept: true, best: 7 });
  });

  it('gives bronze, silver and gold by each game’s marks, and nothing short of bronze', () => {
    expect(medalOf('pond', 4)).toBe(null);
    expect(medalOf('pond', SKIP.need)).toBe('bronze');
    expect(medalOf('pond', 7)).toBe('gold');
    expect(medalOf('quiz', 7)).toBe('bronze');
    expect(medalOf('quiz', 9)).toBe('silver');
    expect(medalOf('quiz', 10)).toBe('gold');
    expect(medalOf('chase', 1000)).toBe('bronze');
    expect(medalOf('chase', BESTS.chase.marks[2])).toBe('gold');
    expect(medalOf('sewer', BESTS.sewer.marks[1] + 0.1)).toBe('bronze');
    expect(medalOf('sewer', null)).toBe(null);
  });

  it('never gives a better run a lesser medal (marks in order, as proofs/Proofs/Bests.lean has it)', () => {
    // walked from the worst run to the best, the rank never falls between
    // neighbours, so it never falls between any two (the order's transitive):
    // a sweep, every mark, and either side of each, where a medal changes
    for (const [id, g] of Object.entries(BESTS)) {
      const marks = g.marks.filter(Number.isFinite);
      const top = Math.max(200, ...marks.map((m) => m * 1.5));
      const vs = [...Array.from({ length: 401 }, (_, i) => (i / 400) * top), ...marks.flatMap((m) => [m - 0.05, m, m + 0.05])].filter((v) => v >= 0);
      vs.sort((a, b) => (g.low ? b - a : a - b));
      const falls = vs.slice(1).filter((v, i) => rankOf(id, v) < rankOf(id, vs[i]));
      expect(falls, id).toEqual([]);
      // (and the sweep reaches gold, so a rank that never rose wouldn't pass)
      expect(rankOf(id, vs.at(-1)), id).toBe(3);
    }
  });

  it('puts every gold within reach: the pond’s best throw, the quiz’s ten, the sewer’s fastest run under its gold', () => {
    const top = Math.max(...Array.from({ length: 1001 }, (_, i) => skipsFor(i / 1000)));
    expect(top).toBeGreaterThanOrEqual(BESTS.pond.marks[2]);
    expect(QUIZ.length).toBe(BESTS.quiz.marks[2]);
    // (the drain's speed ramps from `speed` to `top` over `goal`, unbitten: goal / (top − speed) · ln(top / speed))
    expect(sewerFloor()).toBeCloseTo((SEWER.goal / (SEWER.top - SEWER.speed)) * Math.log(SEWER.top / SEWER.speed), 9);
    expect(sewerFloor()).toBeLessThan(BESTS.sewer.marks[2]);
  });

  it('says a run’s best on its end card: new, with its medal, or the one to beat', () => {
    expect(bestLine('sewer', { kept: true, best: 41.9 })).toBe('A new best, and gold on the arcade’s board.');
    expect(bestLine('quiz', { kept: false, best: 9 })).toBe('Your best: 9 of 10, silver.');
    expect(bestLine('pond', { kept: true, best: 3 })).toBe('A new best.');
    expect(bestLine('chase', { kept: false, best: null })).toBe('');
    expect(shownOf('chase', 30)).toBe('30.0 s');
    expect(shownOf('pond', 1)).toBe('1 skip');
  });

  it('keeps a run and says it in one line, the run’s number first', () => {
    const s = store();
    expect(keptSaid(s, 'chase', 29.94)).toEqual({ kept: true, line: '29.9 s. A new best, and gold on the arcade’s board.' });
    expect(keptSaid(s, 'chase', 52)).toEqual({ kept: false, line: '52.0 s. Your best: 29.9 s, gold.' });
    expect(keptSaid(s, 'nope', 1)).toEqual({ kept: false, line: '' });
  });

  it('keeps Plumbus Smash’s score, the most wins: bronze its win, silver and gold an endless run’s', () => {
    const s = store();
    expect(arcadeBests(s).keep('plumbus', 10000)).toMatchObject({ kept: true, best: 10000 });
    expect(medalOf('plumbus', 10000)).toBe('bronze');
    expect(medalOf('plumbus', 9999)).toBe(null);
    expect(medalOf('plumbus', 40000)).toBe('gold');
    expect(shownOf('plumbus', 23750)).toBe('23,750');
  });

  it('keeps the canvas cabinets’ wins by the lives left: gold for a run without a life lost', () => {
    const s = store();
    expect(keptSaid(s, 'mortyball', 2)).toEqual({ kept: true, line: '2 lives left. A new best, and silver on the arcade’s board.' });
    expect(keptSaid(s, 'mortyball', 1)).toEqual({ kept: false, line: '1 life left. Your best: 2 lives left, silver.' });
    expect(medalOf('crush', 3)).toBe('gold');
    expect(medalOf('crush', 0)).toBe(null);
  });

  it('keeps the chase’s path with its best as the ghost’s, and only the best’s', () => {
    const s = store();
    const b = arcadeBests(s);
    const path = [
      [0, 9, 0],
      [1, 9, 0],
    ];
    b.keep('chase', 40, path);
    expect(b.ghost()).toEqual({ t: 40, path });
    b.keep('chase', 45, [[5, 5, 5]]);
    expect(b.ghost().path).toEqual(path);
    // (a best kept with no path, or junk: no ghost)
    b.keep('chase', 30);
    expect(b.ghost()).toBe(null);
    s.set(GHOST, { t: 30, path: [[1, 'x', 2]] });
    expect(b.ghost()).toBe(null);
    // (another game's path is not kept)
    b.keep('sewer', 40, path);
    expect(s.get(GHOST).path).toEqual([[1, 'x', 2]]);
  });
});

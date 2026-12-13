import { describe, expect, it } from 'vitest';
import { PHASES, ROWS, SAGAS, along, branchRow, dayMonth, grouped, quietYears, sagaOf, tally, yearOf } from './saga.js';

describe('the saga', () => {
  it('runs in the order they came out, every date a real day', () => {
    for (const r of ROWS) {
      expect(r.date, r.title).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(new Date(`${r.date}T00:00:00Z`).toISOString().slice(0, 10), r.title).toBe(r.date);
    }
    for (let i = 1; i < ROWS.length; i++) expect(ROWS[i].date > ROWS[i - 1].date, `${ROWS[i - 1].title} → ${ROWS[i].title}`).toBe(true);
  });
  it('names no title twice', () => {
    expect(new Set(ROWS.map((r) => r.title)).size).toBe(ROWS.length);
  });
  it('gives every row a kind and a phase, and runs the phases one after another', () => {
    for (const r of ROWS) {
      expect(['film', 'series', 'special'], r.title).toContain(r.kind);
      expect(PHASES.map((p) => p.n), r.title).toContain(r.phase);
    }
    const order = ROWS.map((r) => r.phase).filter((p, i, all) => p !== all[i - 1]);
    expect(order).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it('starts at Iron Man and ends at Avengers: Doomsday, the night the clock points at', () => {
    expect(ROWS[0]).toMatchObject({ title: 'Iron Man', date: '2008-05-02', kind: 'film' });
    expect(ROWS.at(-1)).toMatchObject({ title: 'Avengers: Doomsday', date: '2026-12-18', kind: 'film', phase: 6 });
  });
  it('branches once, where the multiverse opens: in the Multiverse Saga, at Loki', () => {
    expect(ROWS.filter((r) => r.branch)).toHaveLength(1);
    expect(branchRow()).toMatchObject({ title: 'Loki', kind: 'series' });
    expect(sagaOf(branchRow().phase)).toBe('multiverse');
  });
  it('splits into two sagas of three phases', () => {
    expect(SAGAS.map((g) => g.phases)).toEqual([
      [1, 2, 3],
      [4, 5, 6],
    ]);
    expect(sagaOf(3)).toBe('infinity');
    expect(sagaOf(4)).toBe('multiverse');
    expect(sagaOf(7)).toBe(null);
  });
  it('groups by saga, phase and year without losing or reordering a row', () => {
    const g = grouped();
    const flat = g.flatMap((s) => s.phases.flatMap((p) => p.years.flatMap((y) => y.rows)));
    expect(flat).toEqual([...ROWS]);
    for (const s of g)
      for (const p of s.phases) {
        expect(sagaOf(p.phase.n)).toBe(s.saga.id);
        expect(p.from).toBe(p.years[0].year);
        expect(p.to).toBe(p.years.at(-1).year);
        for (const y of p.years) for (const r of y.rows) expect(yearOf(r.date)).toBe(y.year);
      }
    expect(g[0].phases[0]).toMatchObject({ from: 2008, to: 2012 });
  });
  it('counts by kind', () => {
    const t = tally();
    expect(t.film + t.series + t.special).toBe(t.all);
    expect(t.all).toBe(ROWS.length);
    expect(tally([{ kind: 'film' }, { kind: 'special' }])).toEqual({ film: 1, series: 0, special: 1, all: 2 });
  });
  it('says a date as the page does, and places it along the line', () => {
    expect(dayMonth('2008-05-02')).toBe('2 May');
    expect(dayMonth('2026-12-18')).toBe('18 December');
    expect(along(ROWS[0].date)).toBe(0);
    expect(along(ROWS.at(-1).date)).toBe(1);
    expect(along('2017-01-01')).toBeGreaterThan(0.45);
    expect(along('2017-01-01')).toBeLessThan(0.5);
    expect(along('1999-01-01')).toBe(0);
  });
  it('knows the years nothing came out', () => {
    expect(quietYears()).toEqual([2009, 2020]);
    expect(quietYears([{ date: '2001-01-01' }, { date: '2003-01-01' }])).toEqual([2002]);
  });
  it('holds the checked list: 39 films, 24 series and 3 specials, and nothing made beside the phases', () => {
    expect(tally()).toEqual({ film: 39, series: 24, special: 3, all: 66 });
    expect(ROWS.some((r) => /X-Men ’97|Legends|Assembled/.test(r.title))).toBe(false);
    expect(ROWS.find((r) => r.title === 'The Fantastic Four: First Steps').phase).toBe(6);
    expect(ROWS.find((r) => r.title === 'Ironheart').phase).toBe(5);
  });
});

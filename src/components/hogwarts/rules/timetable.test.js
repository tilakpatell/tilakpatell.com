import { describe, expect, it } from 'vitest';
import { NIGHT, PERIODS, SUBJECTS, clockOf, nowOrNext, periodsOf, slotOf, taughtBy, teachingAt } from './timetable';
import { spotById } from './paths';

const MON = 3 * 24;
const TUE = 4 * 24;
const SAT = 5 * 24;

describe('the timetable', () => {
  it('teaches every subject somewhere real, by someone, on a weekday', () => {
    for (const [id, s] of Object.entries(SUBJECTS)) {
      expect(spotById(s.room), id).not.toBeNull();
      expect(periodsOf(id, 'a').length + periodsOf(id, 'b').length, id).toBeGreaterThan(0);
    }
    expect(Object.keys(SUBJECTS)).toEqual(expect.arrayContaining(['transfiguration', 'charms', 'potions', 'defence', 'herbology', 'astronomy', 'divination', 'history', 'creatures', 'flying', 'runes', 'arithmancy', 'muggles']));
  });

  it('keeps Saturday free and Monday and Tuesday apart', () => {
    expect([slotOf(3), slotOf(4), slotOf(5)]).toEqual(['a', 'b', null]);
    for (const id of Object.keys(SUBJECTS)) expect(periodsOf(id, null)).toEqual([]);
  });

  it('never has a teacher in two classrooms at once', () => {
    const teachers = new Set(Object.values(SUBJECTS).map((s) => s.teacher));
    for (const t of teachers)
      for (const slot of ['a', 'b']) {
        const day = teachingAt(t, slot);
        for (let i = 1; i < day.length; i++) expect(day[i].from, t).toBeGreaterThanOrEqual(day[i - 1].to);
      }
    expect(taughtBy('mcgonagall')).toEqual(['transfiguration']);
  });

  it('says the lesson under way, else the next, across the weekend', () => {
    const p = PERIODS[SUBJECTS.transfiguration.a[0]];
    const now = nowOrNext('transfiguration', MON + (p.from + p.to) / 2);
    expect(now.now).toBe(true);
    expect(now.day).toBe(3);
    const next = nowOrNext('transfiguration', MON + p.to + 0.1);
    expect(next.now).toBe(false);
    expect(next.day).toBe(4);
    // (from a Saturday, the Monday after)
    expect(nowOrNext('history', SAT + 10).day).toBe(6);
    expect(nowOrNext('astronomy', TUE + 12)).toMatchObject({ now: false, day: 4, from: NIGHT.from });
    expect(nowOrNext('nothing', MON)).toBeNull();
  });

  it('writes an hour as a clock does', () => {
    expect(clockOf(8.3)).toBe('08:18');
    expect(clockOf(14.5)).toBe('14:30');
    expect(clockOf(27.999)).toBe('04:00');
  });
});

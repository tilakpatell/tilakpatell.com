import { describe, expect, it } from 'vitest';
import { CURFEW, HOUR_S, ROSTER, dayKind, dayName, dayOf, everyone, positionAt, whereIs } from './people';
import { spotById } from './paths';
import { SUBJECTS, periodsOf, slotOf } from './timetable';

// a Monday, a Tuesday and a Saturday of the fourth week (a village
// Saturday), from the arrival’s midnight
const MON = 3 * 24;
const SAT = 5 * 24;
const at = (id, time, week = 4) => positionAt(id, time, week);
const near = (p, spot, r = spotById(spot).r + 3) => Math.hypot(p.x - spotById(spot).at[0], p.z - spotById(spot).at[1]) <= r;

describe('everyone’s day', () => {
  it('names every figure the Map shows', () => {
    const ids = ROSTER.map((r) => r.id);
    for (const id of ['harry', 'ron', 'hermione', 'malfoy', 'hagrid', 'dumbledore', 'mcgonagall', 'snape', 'filch', 'norris', 'percy', 'nick', 'greylady', 'friar', 'baron', 'peeves']) expect(ids).toContain(id);
    expect(new Set(ids).size).toBe(ids.length);
    // (the four house ghosts, and Binns, who teaches)
    expect(ROSTER.filter((r) => r.ghost).map((r) => r.id).sort()).toEqual(['baron', 'binns', 'friar', 'greylady', 'nick']);
  });

  it('has the whole staff: the Headmaster, the heads of house, a teacher for every subject, the matron, the librarian, the caretaker and the gamekeeper', () => {
    const ids = new Set(ROSTER.map((r) => r.id));
    for (const id of ['dumbledore', 'mcgonagall', 'snape', 'flitwick', 'sprout', 'lupin', 'sinistra', 'trelawney', 'binns', 'hagrid', 'hooch', 'babbling', 'vector', 'burbage', 'pomfrey', 'pince', 'filch']) expect(ids.has(id), id).toBe(true);
    for (const s of Object.values(SUBJECTS)) expect(ids.has(s.teacher), s.name).toBe(true);
    // (every one of them drawn as someone: a figure of the cast, never nobody)
    for (const r of ROSTER.filter((x) => x.kind === 'staff')) expect(r.cast, r.id).toBeTruthy();
  });

  it('puts each teacher in their classroom through their periods and at the high table for meals', () => {
    for (const [id, s] of Object.entries(SUBJECTS)) {
      if (id === 'creatures') continue; // (Hagrid’s day is his own: the paddock and the forest)
      for (const day of [3, 4]) {
        const slot = slotOf(day);
        for (const p of periodsOf(id, slot)) {
          const mid = day * 24 + (p.from + p.to) / 2;
          expect(whereIs(s.teacher, mid, 4).place, `${s.teacher} at ${mid}`).toBe(s.room);
        }
      }
    }
    for (const id of ['mcgonagall', 'lupin', 'babbling', 'vector', 'burbage']) expect(whereIs(id, MON + 13.8, 4).place, id).toBe('high-table');
    // (Trelawney comes down for supper only; Binns for nothing at all, and drifts to the staff room of an evening)
    expect(whereIs('trelawney', MON + 13.8, 4).place).toBe('divination');
    expect(whereIs('trelawney', MON + 19.2, 4).place).toBe('high-table');
    expect(whereIs('binns', MON + 13.8, 4).place).toBe('history');
    expect(whereIs('binns', MON + 21, 4).place).toBe('staffroom');
    // (Astronomy on the tower after dark; the heads of house in their offices for the hour before supper)
    expect(whereIs('sinistra', MON + 22.8, 4).place).toBe('astronomy');
    expect(whereIs('mcgonagall', MON + 17.9, 4).place).toBe('mcgonagall-office');
    expect(whereIs('snape', MON + 17.9, 4).place).toBe('snape-office');
  });

  it('gives each of the staff a Saturday of their own', () => {
    const away = new Set();
    for (const id of ['mcgonagall', 'snape', 'lupin', 'sinistra', 'babbling', 'burbage', 'sprout', 'flitwick']) away.add(whereIs(id, SAT + 15, 4).place);
    expect(away.size).toBeGreaterThan(5);
    expect(whereIs('babbling', SAT + 10, 4).place).toBe('stone-circle');
  });

  it('has a place for every figure at every hour of every kind of day', () => {
    for (const week of [1, 3, 4, 6, 12])
      for (const r of ROSTER)
        for (let h = 0; h < 72; h += 1) {
          const w = whereIs(r.id, h, week);
          expect(spotById(w.place), `${r.id} at ${h} in week ${week}`).not.toBeNull();
          const p = positionAt(r.id, h, week);
          expect(Number.isFinite(p.x) && Number.isFinite(p.z)).toBe(true);
        }
  });

  it('walks, never jumps: no figure moves faster than it can between two looks', () => {
    // (a carriage at 9 m/s, Peeves at 4.5; nobody else over a brisk walk)
    const dt = 1 / 20; // h: three real seconds
    for (const r of ROSTER) {
      let prev = null;
      for (let t = MON - 2; t < SAT + 26; t += dt) {
        const p = positionAt(r.id, t, 4);
        if (prev) expect(Math.hypot(p.x - prev[0], p.z - prev[1]), `${r.id} at ${t.toFixed(2)}`).toBeLessThanOrEqual(9 * dt * HOUR_S + 0.5);
        prev = [p.x, p.z];
      }
    }
  });

  it('keeps every third day for Saturday', () => {
    expect([0, 1, 2, 3, 4, 5].map(dayKind)).toEqual(['weekday', 'weekday', 'weekend', 'weekday', 'weekday', 'weekend']);
    expect(dayName(5)).toBe('Saturday');
  });

  it('puts Hagrid at his hut by day and in the Three Broomsticks on a Saturday night', () => {
    const noon = at('hagrid', MON + 13);
    expect(noon.place).toBe('hut');
    expect(near(noon, 'hut')).toBe(true);
    const night = whereIs('hagrid', SAT + 20, 4);
    expect(night.place).toBe('broomsticks');
    expect(night.inside).toBe('broomsticks');
    // (and back home by the small hours)
    expect(whereIs('hagrid', SAT + 24 + 3, 4).place).toBe('hut');
  });

  it('keeps Snape in his dungeons', () => {
    const p = whereIs('snape', MON + 11, 4);
    expect(p.place).toBe('potions');
    expect(spotById(p.place).below).toBe(true);
    expect(whereIs('snape', MON + 2, 4).place).toBe('slytherin');
  });

  it('sends Filch on his rounds after curfew with Mrs Norris a step ahead', () => {
    const h = MON + CURFEW + 1.5;
    expect(whereIs('filch', h, 4).round).toBe('filch');
    // (nine metres on along his way: less as the crow flies where the way turns a corner)
    let sum = 0;
    let ahead = 0;
    const looks = 24;
    for (let i = 0; i < looks; i++) {
      const t = h + i / 12;
      const f = at('filch', t);
      const n = at('norris', t);
      const d = Math.hypot(f.x - n.x, f.z - n.z);
      expect(d, `at ${t}`).toBeGreaterThan(0.3);
      expect(d, `at ${t}`).toBeLessThan(9.5);
      sum += d;
      if ((n.x - f.x) * f.dx + (n.z - f.z) * f.dz > 0) ahead++;
    }
    expect(sum / looks).toBeGreaterThan(5);
    expect(ahead / looks).toBeGreaterThan(0.75);
    // (his round looks into the Great Hall: there’s no hiding in it after curfew)
    const insides = new Set();
    for (let t = MON + CURFEW; t < MON + CURFEW + 6; t += 1 / 60) insides.add(at('filch', t).inside);
    expect(insides.has('greatHall')).toBe(true);
    // (by day he keeps his office and the halls)
    expect(whereIs('filch', MON + 7, 4).place).toBe('filch-office');
  });

  it('goes on with a round through midnight rather than starting it over', () => {
    const before = at('filch', MON + 23.99);
    const after = at('filch', MON + 24.01);
    expect(Math.hypot(before.x - after.x, before.z - after.z)).toBeLessThan(3);
    expect(whereIs('filch', MON + 24.5, 4).round).toBe('filch');
  });

  it('sets the prefects on the Grand Staircase in the evening', () => {
    for (const id of ['percy', 'penelope']) {
      const w = whereIs(id, MON + 21.2, 4);
      expect(w.round).toBe('prefects');
      expect(['staircase', 'castle']).toContain(w.inside);
    }
  });

  it('feeds the students at their tables, teaches them and puts them to bed', () => {
    for (const r of ROSTER.filter((x) => x.kind === 'student')) {
      const lunch = at(r.id, MON + 13.9);
      expect(lunch.place, r.id).toBe(`table-${r.house}`);
      const night = whereIs(r.id, MON + 2, 4);
      expect(night.place, r.id).toBe(r.house);
      expect(night.rest).toBe(true);
    }
    expect(whereIs('hermione', MON + 20.5, 4).place).toBe('library');
  });

  it('takes the school to Hogsmeade on a village Saturday, and to the pitch on a match’s', () => {
    expect(['honeydukes', 'broomsticks', 'high-street']).toContain(whereIs('ron', SAT + 13.5, 4).place);
    expect(whereIs('ron', SAT + 11, 3).place).toBe('pitch');
    // (and not in the first weeks)
    expect(whereIs('ron', SAT + 13.5, 2).place).not.toBe('broomsticks');
  });

  it('seats everyone at the feasts', () => {
    expect(whereIs('harry', MON + 19.5, 6).place).toBe('table-gryffindor');
    expect(whereIs('dumbledore', MON + 19.5, 12).place).toBe('high-table');
    expect(whereIs('nick', MON + 19.5, 6).place).toBe('table-gryffindor');
    expect(dayOf('hagrid', 3, 6).some(([, w]) => w === 'high-table')).toBe(true);
  });

  it('keeps the ghosts on their floors and Peeves anywhere, the same anywhere every time', () => {
    expect(whereIs('greylady', MON + 10, 4).place).toBe('library');
    expect(whereIs('friar', MON + 15, 4).place).toBe('kitchens');
    const a = whereIs('peeves', MON + 9.3, 4).place;
    expect(whereIs('peeves', MON + 9.3, 4).place).toBe(a);
    const haunts = new Set();
    for (let h = 0; h < 24; h += 0.7) haunts.add(whereIs('peeves', MON + h, 4).place);
    expect(haunts.size).toBeGreaterThan(6);
  });

  it('lands everyone where they would be whatever order they are asked in', () => {
    const late = at('ron', SAT + 16.2);
    const fresh = everyone(SAT + 16.2, 4).find((p) => p.id === 'ron');
    expect(fresh.x).toBeCloseTo(late.x, 6);
    expect(fresh.z).toBeCloseTo(late.z, 6);
    expect(everyone(MON, 4)).toHaveLength(ROSTER.length);
  });

  it('rides the carriages on the road', () => {
    let rode = false;
    for (let t = SAT + 8; t < SAT + 12; t += 0.05) rode ||= at('harry', t).ride;
    expect(rode).toBe(true);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MODIFIERS, RIFT_KEY, RIFT_PLACES, dayBefore, dayKey, readRift, riftOf, riftWonLine, winRift } from './rift';
import { destinationById } from './destinations';

describe('the Rift of the day', () => {
  it('names the visitor’s own day', () => {
    expect(dayKey(new Date(2026, 11, 9, 23, 59))).toBe('2026-12-09');
    expect(dayKey(new Date(2027, 0, 1, 0, 1))).toBe('2027-01-01');
    expect(dayBefore('2027-01-01')).toBe('2026-12-31');
    expect(dayBefore('2026-03-01')).toBe('2026-02-28');
  });

  it('is the same place, twist and seed for everyone on a day, and moves on from day to day', () => {
    expect(riftOf('2026-12-10')).toEqual(riftOf('2026-12-10'));
    const days = Array.from({ length: 60 }, (_, i) => dayKey(new Date(2026, 11, 1 + i)));
    const places = new Set(days.map((d) => riftOf(d).place));
    expect(places.size).toBeGreaterThan(5);
    expect(new Set(days.map((d) => riftOf(d).seed)).size).toBe(60);
  });

  it('picks only places with a clock or a ring, its twist the one that fits', () => {
    for (const [id, m] of RIFT_PLACES) {
      const d = destinationById(id);
      expect(d, id).toBeTruthy();
      if (m === 'short') expect(typeof (d.power?.s ?? d.find?.s ?? d.sequence?.s), id).toBe('number');
      else expect(d.hold, id).toBeTruthy();
    }
    for (let i = 0; i < 100; i++) {
      const r = riftOf(dayKey(new Date(2026, 0, 1 + i)));
      expect(RIFT_PLACES.find(([id]) => id === r.place)[1]).toBe(r.modifier.id);
      expect(Object.values(MODIFIERS)).toContain(r.modifier);
    }
  });
});

describe('the Rift’s streak', () => {
  let m;
  beforeEach(() => {
    m = new Map();
    vi.stubGlobal('window', { localStorage: { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('starts at nothing', () => {
    expect(readRift()).toEqual({ last: null, streak: 0, best: 0 });
  });

  it('counts a day once, goes on from yesterday’s, and starts again after a day missed, its best kept', () => {
    expect(winRift('2026-12-09')).toEqual({ streak: 1, best: 1, kept: true });
    expect(winRift('2026-12-09')).toEqual({ streak: 1, best: 1, kept: false });
    expect(winRift('2026-12-10')).toEqual({ streak: 2, best: 2, kept: true });
    expect(winRift('2026-12-11')).toEqual({ streak: 3, best: 3, kept: true });
    expect(winRift('2026-12-13')).toEqual({ streak: 1, best: 3, kept: true });
    expect(JSON.parse(m.get(RIFT_KEY))).toEqual({ last: '2026-12-13', streak: 1, best: 3 });
    expect(riftWonLine({ streak: 3 })).toBe('The Rift of the day is closed: 3 days running');
  });
});

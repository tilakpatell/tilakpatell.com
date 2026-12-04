import { describe, expect, it } from 'vitest';
import { HANDOVER, SNOW_FROM, SPRING_FROM, WEEKS, daily, seasonOf, spellOf, weatherAt } from './weather';
import { daylight } from './clock';

// every hour of `days` days of a week
const sample = (week, days = 40) => {
  const out = [];
  for (let day = 0; day < days; day++) for (let hour = 0; hour < 24; hour += 0.5) out.push(weatherAt({ week, day, hour }));
  return out;
};
const share = (rows, pick) => rows.filter(pick).length / rows.length;

describe('the seasons', () => {
  it('run autumn, winter from the eighth week, spring at the end', () => {
    expect(WEEKS).toBe(12);
    expect(seasonOf(1)).toBe('autumn');
    expect(seasonOf(SNOW_FROM - 1)).toBe('autumn');
    expect(seasonOf(SNOW_FROM)).toBe('winter');
    expect(seasonOf(SPRING_FROM)).toBe('spring');
    expect(seasonOf(WEEKS)).toBe('spring');
  });
});

describe('the weather', () => {
  it('opens fair: nothing falls on the first day of the term', () => {
    for (let hour = 0; hour < 24; hour += 0.5) {
      const w = weatherAt({ week: 1, day: 0, hour });
      expect(w.rain).toBe(0);
      expect(w.snow).toBe(0);
    }
  });

  it('is the same day and hour every time it is asked', () => {
    expect(weatherAt({ week: 3, day: 9, hour: 14.5 })).toEqual(weatherAt({ week: 3, day: 9, hour: 14.5 }));
    expect(spellOf(4, 'autumn')).toEqual(spellOf(4, 'autumn'));
  });

  it('keeps every amount between nought and one', () => {
    for (const w of [...sample(2, 10), ...sample(9, 10), ...sample(12, 10)])
      for (const k of ['rain', 'snow', 'mist', 'cloud', 'wind', 'lying']) {
        expect(w[k]).toBeGreaterThanOrEqual(0);
        expect(w[k]).toBeLessThanOrEqual(1);
      }
  });

  it('rains often in the autumn and never snows', () => {
    const autumn = sample(3);
    expect(share(autumn, (w) => w.rain > 0.2)).toBeGreaterThan(0.08);
    expect(share(autumn, (w) => w.snow > 0)).toBe(0);
    expect(share(autumn, (w) => w.lying > 0)).toBe(0);
  });

  it('snows from the eighth week and the snow lies', () => {
    const winter = sample(SNOW_FROM);
    expect(share(winter, (w) => w.snow > 0.2)).toBeGreaterThan(0.05);
    expect(share(winter, (w) => w.rain > 0)).toBe(0);
    expect(winter.every((w) => w.lying > 0.5)).toBe(true);
    expect(weatherAt({ week: 10 }).lying).toBeGreaterThan(weatherAt({ week: 8 }).lying);
  });

  it('is mostly clear in the spring', () => {
    const spring = sample(SPRING_FROM);
    expect(share(spring, (w) => w.kind === 'clear')).toBeGreaterThan(0.6);
    expect(share(spring, (w) => w.rain > 0.5)).toBe(0);
  });

  it('lays mist on the lake at dawn and none at noon', () => {
    const { rise } = daylight(2);
    const days = Array.from({ length: 30 }, (_, day) => day);
    const dawn = days.map((day) => weatherAt({ week: 2, day, hour: rise + 0.4 }).mist);
    const noon = days.map((day) => weatherAt({ week: 2, day, hour: 13 }).mist);
    expect(Math.max(...dawn)).toBeGreaterThan(0.7);
    expect(Math.max(...noon)).toBe(0);
  });

  it('brings the cloud in before the rain', () => {
    const rows = sample(4, 60).filter((w) => w.rain > 0.3);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((w) => w.cloud > 0.5)).toBe(true);
  });

  it('names what a person would call it', () => {
    const kinds = new Set([...sample(2), ...sample(9)].map((w) => w.kind));
    for (const k of ['clear', 'rain', 'snow', 'mist']) expect(kinds.has(k)).toBe(true);
  });
});

describe('midnight', () => {
  it('hands the day’s cover, calm and wind on to the next without a step', () => {
    for (const week of [1, 5, 8, 11])
      for (let day = 0; day < 6; day++) {
        const before = weatherAt({ week, day, hour: 24 - 1e-6 });
        const after = weatherAt({ week, day: day + 1, hour: 0 });
        for (const k of ['cloud', 'wind', 'mist', 'rain', 'snow']) expect(Math.abs(before[k] - after[k])).toBeLessThan(1e-3);
      }
  });
  it('keeps a day’s own numbers away from midnight', () => {
    expect(daily((d) => d * 10, 3, 12)).toBe(30);
    expect(daily((d) => d * 10, 3, 0)).toBeCloseTo(25);
    expect(daily((d) => d * 10, 3, 24 - HANDOVER)).toBe(30);
  });
});

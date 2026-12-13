import { describe, expect, it } from 'vitest';
import { RAGAS, TIMES } from '../ragas';
import { LOOK } from './look';
import { HOURS, SKIES, WEATHER, courtyardTitle, direction, ease, keyOf, ragaForHour, ragasAt, timeAt, timeOf } from './samay';

describe('the hour by the clock', () => {
  it('gives every hour of the day exactly one time', () => {
    for (let h = 0; h < 24; h += 0.25) {
      const hits = HOURS.filter(([, from, to]) => (h >= from && h < to) || (h + 24 >= from && h + 24 < to));
      expect(hits, `hour ${h}`).toHaveLength(1);
      expect(timeAt(h)).toBe(hits[0][0]);
    }
  });

  it('puts the twilights and the dead of night where they are sung', () => {
    expect(timeAt(5.5)).toBe('dawn');
    expect(timeAt(8)).toBe('morning');
    expect(timeAt(12.5)).toBe('noon');
    expect(timeAt(18)).toBe('sunset');
    expect(timeAt(20)).toBe('evening');
    expect(timeAt(23.5)).toBe('night');
    expect(timeAt(0.5)).toBe('night');
    expect(timeAt(2)).toBe('lateNight');
    expect(timeAt(24)).toBe('night');
    expect(timeAt(-1)).toBe('night');
  });

  it('never names a season from the clock', () => {
    for (const [id] of HOURS) expect(['monsoon', 'spring']).not.toContain(id);
  });
});

describe('the ragas of an hour', () => {
  it('has at least one raga for every hour of the day', () => {
    for (const [id] of HOURS) expect(ragasAt(id).length, id).toBeGreaterThan(0);
  });

  it('knows the well-known ones', () => {
    expect(ragasAt('dawn')).toContain('bhairav');
    expect(ragasAt('evening')).toContain('yaman');
    expect(ragasAt('lateNight')).toContain('malkauns');
    expect(ragasAt('monsoon')).toEqual(expect.arrayContaining(['megh', 'miyanmalhar']));
  });

  it('goes round an hour’s ragas, and back', () => {
    const list = ragasAt('evening');
    expect(ragaForHour(20, 0)).toBe(list[0]);
    expect(ragaForHour(20, 1)).toBe(list[1]);
    expect(ragaForHour(20, list.length)).toBe(list[0]);
    expect(ragaForHour(20, -1)).toBe(list.at(-1));
    for (let h = 0; h < 24; h++) expect(RAGAS[ragaForHour(h)].time).toBe(timeAt(h));
  });
});

describe('the courtyard’s hour', () => {
  it('is the raga’s, or sunset for a raga of your own', () => {
    expect(timeOf(RAGAS.bhairav)).toBe('dawn');
    expect(timeOf(RAGAS.megh)).toBe('monsoon');
    expect(timeOf({ time: null })).toBe('sunset');
    expect(timeOf(null)).toBe('sunset');
    expect(timeOf({ time: 'teatime' })).toBe('sunset');
  });

  it('is named in the title', () => {
    expect(courtyardTitle('dawn')).toBe('A courtyard at dawn');
    expect(courtyardTitle('monsoon')).toBe('A courtyard in the monsoon');
    expect(courtyardTitle('nowhen')).toBe('A courtyard at sunset');
  });
});

describe('the skies', () => {
  const hex = /^#[0-9a-f]{6}$/;

  it('has one for every time a raga can have', () => {
    expect(Object.keys(SKIES).sort()).toEqual(Object.keys(TIMES).sort());
  });

  it('is whole: every sky has every number the drawing reads', () => {
    for (const [id, s] of Object.entries(SKIES)) {
      for (const c of [s.zenith, s.mid, s.horizon, s.glow[0], s.light[0], s.hemi[0], s.hemi[1], s.fog[0], s.cloud[1], s.cloud[2]]) expect(c, id).toMatch(hex);
      for (const n of [s.glow[1], s.glow[2], s.light[1], s.hemi[2], s.fog[1], s.fog[2], s.stars, s.rings, s.lamps, s.cloud[0], s.bloom[0], s.bloom[1], s.env, s.wet, s.exposure, s.body.az, s.body.el]) expect(Number.isFinite(n), id).toBe(true);
      expect(s.fog[2]).toBeGreaterThan(s.fog[1]);
      expect(['sun', 'moon']).toContain(s.body.kind);
      for (const w of s.weather) expect(WEATHER, id).toContain(w);
    }
  });

  it('lights the lamps when it is dark and puts them out by day', () => {
    for (const id of ['sunset', 'evening', 'night', 'lateNight']) expect(SKIES[id].lamps, id).toBeGreaterThan(0.8);
    for (const id of ['morning', 'lateMorning', 'noon', 'afternoon', 'spring']) expect(SKIES[id].lamps, id).toBe(0);
  });

  it('glows widest in the dark and least under the midday sun', () => {
    expect(SKIES.sunset.bloom).toEqual([1, 0]); // the look's own
    expect(SKIES.lateNight.bloom[0]).toBeGreaterThan(SKIES.evening.bloom[0]);
    expect(SKIES.noon.bloom[0]).toBeLessThan(SKIES.dawn.bloom[0]);
    // never under white, where lit stone would glow with the lamps, nor so far
    // over it that the lamps don't; and never more than a faint glare
    for (const [id, s] of Object.entries(SKIES)) {
      expect(LOOK.bloom.threshold + s.bloom[1], id).toBeGreaterThanOrEqual(1);
      expect(LOOK.bloom.threshold + s.bloom[1], id).toBeLessThan(1.15);
      expect(LOOK.bloom.strength * s.bloom[0], id).toBeLessThanOrEqual(0.4 + 1e-9);
    }
  });

  it('shows the stars only when the sun is down or nearly', () => {
    for (const [id, s] of Object.entries(SKIES)) if (s.body.kind === 'sun' && s.body.el > 10) expect(s.stars, id).toBe(0);
    expect(SKIES.lateNight.stars).toBeGreaterThan(SKIES.sunset.stars);
  });

  it('rains in the monsoon and nowhere else', () => {
    for (const [id, s] of Object.entries(SKIES)) {
      expect(s.weather.includes('rain'), id).toBe(id === 'monsoon');
      expect(s.wet > 0, id).toBe(id === 'monsoon');
    }
  });

  it('keeps its hard light above the horizon', () => {
    for (const [id, s] of Object.entries(SKIES)) expect(keyOf(s)[1], id).toBeGreaterThan(0.03);
  });

  it('rises in the east and sets in the west', () => {
    expect(keyOf(SKIES.dawn)[0]).toBeGreaterThan(0.9); // east is +x
    expect(keyOf(SKIES.sunset)[0]).toBeLessThan(-0.8);
    expect(keyOf(SKIES.noon)[2]).toBeGreaterThan(0); // the south is behind you as you arrive
  });
});

describe('directions', () => {
  it('are of length 1, north along -z and up along y', () => {
    const close = (a, b) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6));
    close(direction({ az: 0, el: 0 }), [0, 0, -1]);
    close(direction({ az: 90, el: 0 }), [1, 0, 0]);
    close(direction({ az: 180, el: 0 }), [0, 0, 1]);
    close(direction({ az: 37, el: 90 }), [0, 1, 0]);
    const d = direction({ az: 300.2, el: 6.9 });
    expect(Math.hypot(...d)).toBeCloseTo(1, 6);
    // the old dusk's sun, low in the west ahead and to the left
    expect(d[0]).toBeCloseTo(-0.858, 2);
    expect(d[2]).toBeCloseTo(-0.499, 2);
  });
});

describe('ease', () => {
  it('runs from 0 to 1 and stays there', () => {
    expect(ease(-1)).toBe(0);
    expect(ease(0)).toBe(0);
    expect(ease(0.5)).toBeCloseTo(0.5, 6);
    expect(ease(1)).toBe(1);
    expect(ease(3)).toBe(1);
  });
});

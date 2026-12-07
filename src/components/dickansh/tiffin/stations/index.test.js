import { describe, expect, it } from 'vitest';
import { DISHES } from '../menu';
import { STATION_KINDS, autoplay, createStation, stationOf } from './index';

const DT = 1 / 60;
const TYPES = ['hold', 'circle', 'choose', 'wait', 'tap', 'cut', 'beat'];

// what the HUD can always draw
function expectValid(c) {
  expect(TYPES).toContain(c.type);
  expect(typeof c.label).toBe('string');
  expect(c.label.length).toBeGreaterThan(2);
  expect(c.value).toBeGreaterThanOrEqual(0);
  expect(c.value).toBeLessThanOrEqual(1);
  expect(typeof c.done).toBe('boolean');
  if (c.target) {
    expect(c.target[0]).toBeGreaterThanOrEqual(0);
    expect(c.target[1]).toBeLessThanOrEqual(1);
    expect(c.target[0]).toBeLessThan(c.target[1]);
  }
  if (c.type === 'cut') {
    expect(c.marks.length).toBeGreaterThan(0);
    for (const m of [...c.marks, ...c.cuts]) expect(m >= 0 && m <= 1).toBe(true);
  }
  if (c.type === 'tap' || c.type === 'choose') {
    expect(c.options.length).toBeGreaterThan(0);
    for (const o of c.options) {
      expect(typeof o.id).toBe('string');
      expect(o.label.length).toBeGreaterThan(1);
    }
  }
}

const every = Object.values(DISHES).flatMap((d) => [
  [d.station, d.id],
  ['plating', d.id],
]);

describe('every station, for every dish', () => {
  it('lists the six kinds and where each dish is cooked', () => {
    expect(STATION_KINDS).toEqual(['tawa', 'steamer', 'fryer', 'stove', 'plating', 'coffee']);
    expect(stationOf('idli')).toBe('steamer');
    expect(stationOf(DISHES.biryani)).toBe('stove');
    expect(stationOf('nothing')).toBeNull();
  });

  it('will not cook a dish at the wrong station', () => {
    expect(() => createStation('tawa', 'idli')).toThrow();
    expect(() => createStation('oven', 'idli')).toThrow();
    expect(() => createStation('tawa', 'pizza')).toThrow();
    expect(createStation('plating', 'idli').kind).toBe('plating');
  });

  it.each(every)('%s, %s: a good cook plays it through in order, its controls drawable all the way, for 90 or more', (kind, id) => {
    const st = createStation(kind, id, { seed: 7 });
    expect(st.steps.length).toBeGreaterThan(0);
    expect(st.step).toBe(st.steps[0]);
    const seen = [st.step];
    const cook = autoplay(st, { tapGap: 0.4 });
    let t = 0;
    let hands = 0; // (the time it needs you, the final cook left out)
    let finish = 0;
    while (!st.done && t < 120) {
      expectValid(st.controls());
      if (st.controls().finish) finish += DT;
      else hands += DT;
      cook.tick(DT);
      t += DT;
      if (st.step !== seen.at(-1)) seen.push(st.step);
    }
    expect(st.done).toBe(true);
    expect(seen).toEqual([...st.steps, 'done']);
    expect(st.controls()).toMatchObject({ done: true });
    expectValid(st.controls());
    const s = st.score();
    expect(s.total).toBeGreaterThanOrEqual(90);
    expect(Object.keys(s.parts)).toEqual(st.steps);
    // (a decent cook's pace: a few seconds a step, under half a minute's work
    // an item; then, but for coffee and plating, a final cook of its own of
    // about half a minute or more, long enough to go and cook something else)
    if (kind !== 'plating') expect(hands).toBeLessThan(30);
    expect(hands / st.steps.length).toBeLessThan(8);
    if (kind === 'plating' || kind === 'coffee') expect(finish).toBe(0);
    else expect(finish).toBeGreaterThan(24);
    expect(st.act('next')).toBe(false);
  });

  it('plays worse for a worse cook', () => {
    let good = 0;
    let poor = 0;
    for (const dish of Object.values(DISHES)) {
      for (const [skill, add] of [
        [1, (n) => (good += n)],
        [0.3, (n) => (poor += n)],
      ]) {
        const st = createStation(dish.station, dish.id, { seed: 3 });
        const cook = autoplay(st, { skill, seed: 5 });
        for (let t = 0; t < 60 && !st.done; t += DT) cook.tick(DT);
        add(st.score().total);
      }
    }
    expect(poor).toBeLessThan(good * 0.9);
  });
});

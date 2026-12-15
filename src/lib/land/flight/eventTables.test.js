import { describe, expect, it } from 'vitest';
import { eventsFor } from './eventTables.js';
import { rowSpecOf as planetSpecOf } from './fixtures/expanse.js';

const dead = { air: [], ground: [] };
const live = { air: [{}], ground: [] };
const weather = (type, over = {}) => eventsFor({
  id: 'e:1,0:0:2', type,
  astra: { air: .012, pressure: 1, temp: 291, cloud: .5, condensate: 'Water and ice', ...over },
}, dead).filter(e => e.play === 'weather');

describe('weather events on generated worlds', () => {
  it('removes atmospheric plays in vacuum but leaves vents and earthquakes', () => {
    const lava = planetSpecOf('e:1,0:0:2');
    for (const life of [dead, live]) {
      const choices = eventsFor({ ...lava, astra: { ...lava.astra, air: 0 } }, life);
      expect(choices.map(e => e.play)).toEqual(expect.arrayContaining(['vent', 'seismic']));
      expect(choices.some(e => e.play === 'weather')).toBe(false);
    }
    for (const type of ['rock', 'ice', 'desert', 'forest', 'ocean', 'gas']) {
      expect(weather(type, { pressure: 0 })).toEqual([]);
      expect(weather(type, { air: 0 })).toEqual([]);
    }
  });

  it('reserves water rain for liquid conditions and snow for cold clouds', () => {
    for (const type of ['forest', 'ocean', 'gas', 'ringed']) {
      expect(weather(type).some(e => e.fall === 'rain')).toBe(true);
      expect(weather(type, { temp: 260 }).some(e => e.fall === 'snow')).toBe(true);
      for (const over of [{ temp: 110 }, { temp: 700 }, { pressure: .009 }, { cloud: 0 }, { condensate: 'Ammonia ice' }]) {
        expect(weather(type, over).some(e => e.fall === 'rain')).toBe(false);
      }
    }
    expect(weather('ice', { cloud: 0, temp: 120 }).some(e => e.fall === 'snow')).toBe(false);
    expect(eventsFor(planetSpecOf('hoth')).some(e => e.kind === 'blizzard')).toBe(true);
  });
});

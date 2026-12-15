// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
import { vi } from 'vitest';
vi.mock('../../space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));

import { describe, expect, it } from 'vitest';
import { eventsFor } from './eventTables.js';
import { eruptionVent } from './astraVolcano.js';
import { chartOf } from './sphere.js';
import { planetSpecOf } from './fixtures/expanse.js';
import { worldOf } from '../../space/world';
import { nearestVolcano } from '../../../astra/volcano.js';

const dead = { air: [], ground: [] };
const live = { air: [{}], ground: [] };
const weather = (type, over = {}) => eventsFor({
  id: 'e:1,0:0:2', type,
  astra: { air: .012, pressure: 1, temp: 291, cloud: .5, condensate: 'Water and ice', ...over },
}, dead).filter(e => e.play === 'weather');

// (eventTables.test.js's lava world was the site's own generator's by its type. A world of Astra's is volcanic by
// Astra's own word, a dry one over 1,100 K (astra/lava.js's prepareVent, astra/volcano.js's nearestVolcano): the
// first two in sector (1, 0), one with no air of its own and one with)
const AIRLESS = 'e:1,0:6:0';
const AIRY = 'e:1,0:6:1';

describe('weather events on generated worlds', () => {
  it('removes atmospheric plays in vacuum but leaves vents and earthquakes', () => {
    for (const id of [AIRLESS, AIRY]) {
      const o = worldOf(id);
      expect(o.k === 2 && (o.eq || o.temp) > 1100, id).toBe(true);
      expect(planetSpecOf(id).type).toBe('lava');
    }
    expect(worldOf(AIRLESS).air).toBe(0);
    expect(worldOf(AIRY).air).toBeGreaterThan(0);
    const lava = planetSpecOf(AIRY);
    for (const life of [dead, live]) {
      // (the world that has no air, as Astra made it, and the one that has, its air taken away)
      for (const spec of [planetSpecOf(AIRLESS), { ...lava, astra: { ...lava.astra, air: 0 } }]) {
        const choices = eventsFor(spec, life);
        expect(choices.map(e => e.play)).toEqual(expect.arrayContaining(['vent', 'seismic']));
        expect(choices.some(e => e.play === 'weather')).toBe(false);
      }
    }
    // (and with its air, it has its weather too)
    expect(eventsFor(lava, dead).some(e => e.play === 'weather')).toBe(true);
    for (const type of ['rock', 'ice', 'desert', 'forest', 'ocean', 'gas']) {
      expect(weather(type, { pressure: 0 })).toEqual([]);
      expect(weather(type, { air: 0 })).toEqual([]);
    }
    // (a dry world of Astra's that is not hot has no vent)
    expect(planetSpecOf('e:1,0:0:1').type).toBe('desert');
    expect(eventsFor(planetSpecOf('e:1,0:0:1'), dead).some(e => e.play === 'vent')).toBe(false);
  });

  it('erupts at the vent Astra draws: the volcano nearest, of each of its five kinds', () => {
    for (const id of [AIRLESS, AIRY]) {
      const spec = planetSpecOf(id);
      const o = worldOf(id);
      const chart = chartOf(spec.round.at, spec.round.radius);
      const [x, y, z] = spec.round.at;
      for (let family = 0; family < 5; family++) {
        const volcano = nearestVolcano(o, { x, y, z }, family);
        expect(volcano, `${id} ${family}`).toBeTruthy();
        const at = chart.toChart([volcano.normal.x, volcano.normal.y, volcano.normal.z]);
        // (asked from a kilometre off, as the flight's cell asks)
        const vent = eruptionVent(spec, [at[0] + 900, at[1] - 700]);
        expect(vent, `${id} ${family}`).toMatchObject({ family, scale: volcano.scale });
        const d = chart.toDir(...vent.at);
        expect(Math.hypot(d[0] - volcano.normal.x, d[1] - volcano.normal.y, d[2] - volcano.normal.z) * o.r * 1000, `${id} ${family}`).toBeLessThan(0.01);
      }
    }
  });
});

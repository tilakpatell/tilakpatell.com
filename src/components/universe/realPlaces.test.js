import { describe, expect, it } from 'vitest';
import { ELSEWHERE, GATE_AU, HOME, HOST_OF, REAL, RETIRED, lightYears, placeOf, realOf, whereOf } from './realPlaces';
import { MOONS, UNIVERSES } from './universes';
import { WONDERS } from './deep';
import { systemOf } from './systems';
import { PC_LY, U, bodyRadius, mapOf, orbitOf, starRadius } from '../../lib/space/milkyway';

const len = (v) => Math.hypot(...v);
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('every hand-made place has a real place', () => {
  it('names every station, fandom, moon and wonder on the map, so a new one cannot be added without one', () => {
    const ids = [...UNIVERSES, ...MOONS, ...WONDERS].map((p) => p.id);
    expect(ids.length).toBeGreaterThan(50);
    for (const id of ids) expect(whereOf(id), id).not.toBeNull();
  });

  it('names nothing that is not on the map, and no place twice', () => {
    const ids = new Set([...UNIVERSES, ...MOONS, ...WONDERS].map((p) => p.id));
    const rows = [...Object.keys(REAL), ...Object.keys(HOME), ...ELSEWHERE, ...Object.keys(HOST_OF), ...RETIRED];
    for (const id of rows) expect(ids.has(id), id).toBe(true);
    expect(new Set(rows).size).toBe(rows.length);
  });

  it('keeps the six stations and Earth at home, and the Curve out of the galaxy', () => {
    for (const u of UNIVERSES.filter((x) => x.kind === 'core')) expect(whereOf(u.id)).toBe('home');
    expect(whereOf('travel')).toBe('home');
    for (const m of MOONS) expect(whereOf(m.id)).toBe('elsewhere');
    for (const w of WONDERS.filter((x) => x.sector === 'rickmorty')) expect(whereOf(w.id)).toBe('elsewhere');
  });

  it('turns a landmark sun into the host of the world that goes round it today', () => {
    for (const [star, world] of Object.entries(HOST_OF)) {
      expect(systemOf(world).star, world).toBe(star);
      expect(realOf(star)).toBe(REAL[world]);
    }
    // every landmark sun is a host, retired, or a wonder with a row of its own
    for (const w of WONDERS.filter((x) => x.sun)) expect(['star', 'retired']).toContain(whereOf(w.id));
    expect(systemOf('starwars').star).toBe(RETIRED[0]);
  });
});

describe('the rows', () => {
  it('are the archive’s: a planet’s year agrees with its orbit and a star of its host’s size, by Kepler’s third law', () => {
    for (const [id, r] of Object.entries(REAL)) {
      if (!r.planet) continue;
      // a main-sequence star's mass from its radius, roughly (M ≈ R^1.25), is enough to catch a row mistyped
      const suns = r.star.suns ** 1.25;
      const years = Math.sqrt(r.planet.au ** 3 / suns);
      expect(r.planet.days / 365.25 / years, id).toBeGreaterThan(0.6);
      expect(r.planet.days / 365.25 / years, id).toBeLessThan(1.6);
    }
  });

  it('are where the design’s table says, in light years', () => {
    const ly = (id) => Math.round(lightYears(id) * 10) / 10;
    expect(ly('aurelia')).toBe(10.4);
    expect(ly('marvel')).toBe(11.8);
    expect(ly('rickmorty')).toBe(12.5);
    expect(ly('transformers')).toBe(30.7);
    expect(Math.round(lightYears('breakingbad') / 10) * 10).toBe(1800);
    expect(Math.round(lightYears('maw') / 10) * 10).toBe(26670);
    // the nearest is past Proxima and the furthest is the Maw
    const all = Object.keys(REAL).map(lightYears);
    expect(Math.min(...all)).toBeGreaterThan(4.2);
    expect(Math.max(...all)).toBe(lightYears('maw'));
  });

  it('are a place in the frame as far out as the row says, the Maw along +X at the Galaxy’s middle', () => {
    for (const id of Object.keys(REAL)) expect(len(placeOf(id)) / REAL[id].pc, id).toBeCloseTo(1, 7);
    const maw = placeOf('maw');
    expect(maw[0] / REAL.maw.pc).toBeGreaterThan(0.99999);
    expect(placeOf('travel')).toBeNull();
  });

  it('give a host that fits: an Earth under a sun of 4,400 to 5,800 K, a red world under a red one, the blue-white star blue-white', () => {
    for (const id of ['marvel', 'office', 'breakingbad', 'caribbean', 'middleearth', 'potter']) {
      expect(REAL[id].star.kelvin, id).toBeGreaterThanOrEqual(4400);
      expect(REAL[id].star.kelvin, id).toBeLessThanOrEqual(5800);
    }
    expect(REAL.invincible.star.kelvin).toBeLessThan(3500);
    expect(REAL.halcyon.star.kelvin).toBeGreaterThan(7500);
    // and a planet that is similar in kind: rock under two Earth radii and a bit, a giant over six
    for (const id of ['marvel', 'rickmorty', 'music', 'transformers', 'gaming', 'invincible', 'middleearth', 'potter', 'office', 'breakingbad']) expect(REAL[id].planet.earths, id).toBeLessThan(2);
    expect(REAL.caribbean.planet.earths).toBeLessThan(2.5);
    expect(REAL.aurelia.planet.earths).toBeGreaterThan(6);
    expect(REAL.glacia.planet.earths).toBeGreaterThan(3);
    expect(REAL.glacia.planet.earths).toBeLessThan(6);
  });
});

describe('realistic scale', () => {
  it('keeps every system apart: no two hosts nearer than a hundred times the wider of their drawn extents', () => {
    const hosts = [...new Map(Object.entries(REAL).map(([id, r]) => [r.host, { id, r }])).values()];
    const extent = ({ r }) => (r.planet ? orbitOf(r.planet.au) : r.star ? starRadius(r.star.suns) : 0);
    const home = orbitOf(GATE_AU);
    for (const a of hosts) {
      const at = mapOf(placeOf(a.id));
      expect(len(at) / Math.max(home, extent(a)), a.id).toBeGreaterThan(9);
      for (const b of hosts) {
        if (a === b) continue;
        expect(apart(at, mapOf(placeOf(b.id))) / Math.max(extent(a), extent(b), 1), `${a.id} and ${b.id}`).toBeGreaterThan(100);
      }
    }
  });

  it('draws a world outside its sun, and its sun bigger than it', () => {
    for (const [id, r] of Object.entries(REAL)) {
      if (!r.planet) continue;
      expect(orbitOf(r.planet.au), id).toBeGreaterThan(2 * starRadius(r.star.suns));
      expect(starRadius(r.star.suns), id).toBeGreaterThan(bodyRadius(r.planet.earths));
    }
  });

  it('leaves no custom world a disc from home: each is under a twentieth of a pixel across from Earth, the nearest gas giant among them', () => {
    const px = 2160 / ((60 * Math.PI) / 180); // a 4K view of 60°
    for (const [id, r] of Object.entries(REAL)) {
      if (!r.planet) continue;
      expect((bodyRadius(r.planet.earths) / (r.pc * U)) * px, id).toBeLessThan(0.05);
    }
    expect(PC_LY).toBeCloseTo(3.26156, 5);
  });
});

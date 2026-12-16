import { describe, expect, it } from 'vitest';
import { arcBetween, cityMapOf, districtAt, latLonOf, metresOf } from './cityMaps.js';
import { WORLDS } from './planetTables.js';

const map = cityMapOf('coruscant');
const row = WORLDS.find((w) => w.id === 'coruscant');

describe('Coruscant’s map', () => {
  it('is laid on the planet at its true size, the Senate at its origin in the northern hemisphere', () => {
    expect(map.radius).toBe(6120000);
    expect(latLonOf(map, [0, 0])).toEqual({ lat: 30, lon: -60 });
    // (a degree of latitude is 106.8 km: the Temple, 6 km north, is 0.056° up)
    const temple = latLonOf(map, [0, -6000]);
    expect(temple.lat).toBeCloseTo(30.0562, 3);
    expect(temple.lon).toBe(-60);
    expect(arcBetween(map, map.origin, temple)).toBeCloseTo(6000, 0);
    // (east is a smaller degree at 30° N, and the way back is the way there)
    const works = latLonOf(map, [15000, 2500]);
    expect(works.lon).toBeGreaterThan(-60);
    expect(works.lat).toBeLessThan(30);
    const [x, z] = metresOf(map, works);
    expect(x).toBeCloseTo(15000, 6);
    expect(z).toBeCloseTo(2500, 6);
    expect(cityMapOf('tatooine')).toBeNull();
  });

  it('holds the flight’s own places exactly where the owner’s row has them', () => {
    for (const p of row.pois) {
      const on = map.places.find((q) => q.id === p.id);
      expect(on, p.id).toBeTruthy();
      expect(on.at).toEqual(p.at);
    }
  });

  it('names each place once, in a district that holds it, on a level the planet has', () => {
    expect(new Set(map.places.map((p) => p.id)).size).toBe(map.places.length);
    expect(new Set(map.districts.map((d) => d.id)).size).toBe(map.districts.length);
    for (const p of map.places) {
      expect(p.level).toBeGreaterThanOrEqual(1);
      expect(p.level).toBeLessThanOrEqual(map.levels.surface);
      if (!p.district) continue;
      const d = map.districts.find((x) => x.id === p.district);
      expect(d, p.id).toBeTruthy();
      expect(Math.hypot(p.at[0] - d.at[0], p.at[1] - d.at[1]), `${p.id} in ${d.id}`).toBeLessThanOrEqual(d.radius);
    }
  });

  it('answers what a spot is: the Temple’s low precinct inside the capital, the bank towers, the city between, the far side’s ruin', () => {
    expect(districtAt(map, latLonOf(map, [0, -6000])).id).toBe('temple');
    expect(districtAt(map, latLonOf(map, [0, 0])).id).toBe('federal');
    expect(districtAt(map, latLonOf(map, [7500, 0])).kind).toBe('high');
    expect(districtAt(map, latLonOf(map, [15000, 2500])).kind).toBe('works');
    expect(districtAt(map, latLonOf(map, [60000, 60000]))).toBeNull();
    expect(districtAt(map, { lat: -30, lon: 120 }).id).toBe('factory');
    expect(districtAt(map, { lat: 88, lon: 10 }).kind).toBe('ice');
    // (the Temple's roofs are the lowest of the core, the banks' the highest)
    const rise = (id) => map.districts.find((d) => d.id === id).rise;
    expect(rise('temple')).toBeLessThan(rise('coco'));
    expect(rise('financial')).toBeGreaterThan(rise('federal'));
    // (the Ambassadorial Sector is 30 km from the Senate)
    const amb = map.districts.find((d) => d.id === 'ambassadorial');
    expect(Math.hypot(...amb.at) / 1000).toBeCloseTo(29.7, 1);
  });
});

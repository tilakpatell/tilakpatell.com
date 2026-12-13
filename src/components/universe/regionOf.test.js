import { describe, expect, it } from 'vitest';
import { areaOf, galaxyNote, regionNote, regionOf } from './regionOf';
import { NEIGHBOURHOODS, memberAt } from './neighbourhoods';
import { SECTOR, sectorAt, sectorKey } from '../../lib/space/address';
import { galaxyAt } from './sky/place';
import { REGION_SIZE, generatedRegion, isMajor, regionBlock } from '../../lib/space/regions';
import { CHART_WORDS } from './words';
import { AREAS } from './market/areas';

// (a spread of the Expanse's sectors, clear of the Core and the neighbourhoods)
const sectors = [];
for (let x = 30; x < 90; x++) for (let z = -90; z < -30; z++) sectors.push([x, 0, z]);
const key = ([sx, , sz]) => `E:${sx},${sz}`;

describe('regionOf', () => {
  it('puts the Core at sector 0, 0, 0, safe and plain', () => {
    expect(regionOf([0, 0, 0])).toMatchObject({ id: 'core', kind: 'core', danger: 0, richness: 0 });
    expect(regionOf(null).id).toBe('core');
    expect(regionNote('E:0,0')).toBeNull();
  });

  it('names a neighbourhood’s sectors for it, the two portals’ as portals', () => {
    for (const n of NEIGHBOURHOODS) {
      for (const id of [...Object.keys(n.members), ...Object.keys(n.landmarks)]) {
        const r = regionOf(sectorAt(...memberAt(id)));
        expect(r.id, id).toBe(n.id);
        expect(r.name).toBe(n.name);
        expect(regionNote(`E:${sectorAt(...memberAt(id))[0]},${sectorAt(...memberAt(id))[2]}`), id).toMatch(new RegExp(`^${n.name} · E:`));
        expect(r.kind).toBe(['maelstrom', 'rift'].includes(n.id) ? 'portal' : 'neighbourhood');
      }
    }
  });

  it('is the Expanse’s generated region everywhere else, forever, a sector said by its number', () => {
    expect(regionOf([40, 0, -77])).toEqual(generatedRegion([40, 0, -77]));
    expect(regionOf([1, 0, 0]).id).toMatch(/^R:/);
    const plain = sectors.find((s) => !regionOf(s).name);
    expect(regionNote(key(plain))).toBe(CHART_WORDS.sector(plain));
    expect(regionNote(`${key(plain)},3`)).toBe(CHART_WORDS.sector([plain[0], 3, plain[2]]));
    expect(regionNote('nowhere')).toBeNull();
  });

  // (most of it has no name: only a major area, lib/space/regions.js's one in each block)
  it('names a major area once, on the way in: its sectors by their numbers after that', () => {
    const named = sectors.filter((s) => regionOf(s).name);
    expect(named.length).toBeGreaterThan(0);
    expect(named.length).toBeLessThan(sectors.length / 20);
    const at = named[0];
    const { name, id } = regionOf(at);
    const [rx, rz] = regionBlock(at);
    expect(isMajor(rx, rz)).toBe(true);
    const inside = [rx * REGION_SIZE + 1, 0, rz * REGION_SIZE + 1];
    const outside = [rx * REGION_SIZE - 1, 0, rz * REGION_SIZE + 1];
    expect(regionOf(inside).id).toBe(id);
    expect(regionOf(outside).id).not.toBe(id);
    // (arriving from nowhere, or over its edge: the area, then the sector)
    expect(regionNote(key(at))).toBe(`${name} · ${CHART_WORDS.sector(at)}`);
    expect(regionNote(key(at), key(outside))).toBe(`${name} · ${CHART_WORDS.sector(at)}`);
    // (crossing a sector inside it: the sector alone, the area isn't said again)
    expect(regionNote(key(at), key(inside))).toBe(CHART_WORDS.sector(at));
    // (and out of it into plain space: the sector alone)
    if (!regionOf(outside).name) expect(regionNote(key(outside), key(at))).toBe(CHART_WORDS.sector(outside));
  });

  it('is handed to the market: every region is an area it knows, with its danger and richness', () => {
    for (const s of [[0, 0, 0], [40, 0, -77], [-9, 1, 12], sectorAt(...memberAt('marvel')), sectorAt(...memberAt('starwars'))]) {
      const r = regionOf(s);
      const a = areaOf(s);
      expect(Object.hasOwn(AREAS, a.id), JSON.stringify(s)).toBe(true);
      expect(a.id).toBe(Object.hasOwn(AREAS, r.id) ? r.id : r.kind);
      if (a.id !== 'core') expect(a.danger).toBeCloseTo(r.danger, 9);
    }
  });
});

// (the sky's band is gone out between the galaxies, sky/place.js's: the line it goes at is said, both ways)
describe('galaxyNote', () => {
  it('says the ship has left the galaxy, and the nearest one, on the line its band goes at', () => {
    let last = null;
    let out = null;
    for (let x = 1; x < 200 && out === null; x++) {
      const n = galaxyNote(`E:${x},0`, `E:${x - 1},0`);
      if (n) out = { x, n };
      else last = x;
    }
    expect(out?.n).toBe(CHART_WORDS.between('The Home Galaxy'));
    expect(last).toBeGreaterThan(20); // (home's band goes well out past the neighbourhoods)
    expect(galaxyNote(`E:${out.x - 1},0`, `E:${out.x},0`)).toBe(CHART_WORDS.into('The Home Galaxy'));
  });

  it('says nothing on any other line, nor for no sector', () => {
    expect(galaxyNote('E:2,0', 'E:1,0')).toBeNull();
    expect(galaxyNote('E:150,0', 'E:151,0')).toBeNull();
    expect(galaxyNote('E:2,0')).toBeNull();
    expect(galaxyNote('nowhere', 'E:1,0')).toBeNull();
  });

  it('names the galaxy a jump lands in, and the nearest from out between them', () => {
    const far = galaxyAt([3000 * SECTOR, 0, 0]);
    const [sx, sy, sz] = far.at.map((v) => Math.round(v / SECTOR));
    expect(galaxyNote(sectorKey(sx, sy, sz), 'E:0,0')).toBe(CHART_WORDS.into(far.name));
    expect(far.name).not.toBe('The Home Galaxy');
    expect(galaxyNote('E:3000,0', 'E:0,0')).toBe(CHART_WORDS.between(far.name));
  });
});

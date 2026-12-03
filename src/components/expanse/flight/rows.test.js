import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fullSector } from '../gen/space.js';
import { UNIVERSE } from '../gen/seed.js';
import { thingRow } from '../gen/things.js';
import { traitsOf } from '../gen/catalogue.js';
import { FAMILIES } from '../../../lib/space/variety.js';
import { MOON_FAMILY, familyOf } from '../../../lib/space/worldTables.js';
import { MOONS, ROGUES } from '../../../lib/land/flight/fixtures/generated.js';
import * as planets from './planets';
import { ROW_TYPES, isRow, moonRowOf, rogueRowOf, rowOf, systemRowOf } from './rows';

// a planet with moons, and its system, from a sector of the generator
function withMoons(sx, sy, sz) {
  for (const s of fullSector(UNIVERSE, sx, sy, sz).systems) for (const p of s.planets) if (p.moonList?.length) return { p, s };
  return null;
}

describe('the rows the flight flies, light', () => {
  it('makes a planet’s and a moon’s row as expanseRow does', () => {
    const { p, s } = withMoons(1, 0, 0);
    expect(rowOf(p, s)).toEqual(planets.expanseRow(p.id));
    expect(moonRowOf(p, systemRowOf(s), 0)).toEqual(planets.expanseRow(p.moonList[0].id));
    expect(moonRowOf(p, systemRowOf(s), p.moonList.length)).toBeNull();
  });

  it('makes them off the middle layer too', () => {
    const { p, s } = withMoons(2, 1, -3);
    expect(rowOf(p, s)).toEqual(planets.expanseRow(p.id));
    expect(moonRowOf(p, systemRowOf(s), 0)).toEqual(planets.expanseRow(p.moonList[0].id));
  });

  it('knows a row by its shape', () => {
    const { p } = withMoons(1, 0, 0);
    const planet = planets.expanseRow(p.id);
    const moon = planets.expanseRow(p.moonList[0].id);
    expect(moon.radius).toBeGreaterThan(0);
    // (lane 5a's moon rows were made with no radius: a moon's ground is 15 km whatever it is)
    const bare = { ...MOONS[0] };
    delete bare.radius;
    for (const row of [planet, moon, planets.expanseRow('e:1,0:0:1'), MOONS[0], bare]) expect(isRow(row), row.id).toBe(true);
    const bad = [{ ...planet, radius: undefined }, { ...planet, seed: {} }, { ...planet, type: 'plasma' }, 'junk', null, undefined, 42, [planet], { ...planet, radius: NaN }, { ...planet, radius: 0 }, { ...moon, radius: NaN }, { ...moon, radius: 0 }, { ...planet, seed: '12a' }, { ...planet, name: 7 }, { ...planet, id: null }, { ...planet, system: null }, { ...planet, system: 'x' }];
    delete bad[0].radius;
    for (const row of bad) expect(isRow(row), JSON.stringify(row)).toBe(false);
  });

  // (the types a row may have are the variety's families and the moons' two; kept here by
  // name, so this file stays light, and held to the tables by this test)
  it('takes every type the variety knows, and no other', () => {
    expect([...ROW_TYPES].sort()).toEqual([...Object.keys(FAMILIES), ...Object.keys(MOON_FAMILY)].sort());
    for (const type of ROW_TYPES) expect(FAMILIES[familyOf(type)], type).toBeTruthy();
  });

  it('makes a rogue world’s row from its lattice row and its type: alone, no system, no moons', () => {
    const sector = fullSector(UNIVERSE, 1, 0, 0);
    const rows = Array.from({ length: sector.things.count }, (_, i) => thingRow(sector, i));
    const rogue = rows.find((r) => r.kind === 'rogue');
    const type = traitsOf(rogue).type;
    const row = rogueRowOf(rogue, type);
    expect(row).toEqual({ id: rogue.id.toLowerCase(), name: rogue.name, type, seed: String(rogue.seed), radius: rogue.size, moons: 0, rings: false, system: { faction: null, traffic: 0, hazard: null }, rogue: true });
    expect(row.id).toMatch(/^e:1,0:w\d+$/);
    expect(isRow(row)).toBe(true);
    expect(JSON.parse(JSON.stringify(row))).toEqual(row);
    // (the pure tables' tests read the fixture's: they are what the lattice makes)
    const first = (type) => rows.find((r) => r.kind === 'rogue' && traitsOf(r).type === type);
    expect([rogueRowOf(first('rock'), 'rock'), rogueRowOf(first('gas'), 'gas')]).toEqual(ROGUES);
    // (only a rogue, of a type the tables read)
    const rock = rows.find((r) => r.kind === 'rock');
    for (const [r, t] of [[rock, 'rock'], [rogue, 'plasma'], [rogue, undefined], [null, 'rock'], [{ ...rogue, id: 7 }, 'rock']]) expect(rogueRowOf(r, t)).toBeNull();
    // (a wonder's id is a rogue's row, and a rogue's row a wonder's id: a row edited across is no row)
    expect(isRow({ ...row, rogue: undefined })).toBe(false);
    expect(isRow({ ...row, rogue: 'yes' })).toBe(false);
    const planet = planets.expanseRow('e:1,0:0:1');
    expect(isRow({ ...planet, rogue: true })).toBe(false);
  });

  it('is the moonRowOf the flight’s planets lend', () => {
    expect(planets.moonRowOf).toBe(moonRowOf);
  });

  // (the universe's page reads them through the flight's face: they must carry no generator,
  // noise or table with them)
  it('imports nothing', () => {
    const text = readFileSync(new URL('./rows.js', import.meta.url), 'utf8');
    expect(text).not.toMatch(/^\s*import\b|\bfrom\s*['"]|\bimport\s*\(/m);
  });
});

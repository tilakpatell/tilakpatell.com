import { describe, expect, it, vi } from 'vitest';
import FIXTURE from '../../../lib/land/flight/fixtures/expanse.json';
import { hash64 as libHash } from '../../../lib/land/flight/hash.js';
import { LIFE, expanseLife } from '../../../lib/land/flight/lifeTables';
import { SITE_GROUND, SITE_LAYERS } from '../../../lib/land/flight/planetTables';
import { makeSector } from '../gen/sector.js';
import { UNIVERSE, hash64 } from '../gen/seed.js';
import { familyOf } from '../../../lib/land/flight/astraSpec';
import { FIGURES, GALAXY_KINDS, SURFACE_MODELS } from '../../galaxy/shared/models';
import { SITES } from '../../galaxy/shared/ground';
import { BUILT_KINDS } from '../../universe/shared/flying';
import { chartedAt } from '../../../lib/land/flight/generated';
import { sphereField } from '../../../lib/land/flight/sphereField';
import { planetField } from '../../../lib/land/flight/field';
import { worldOf, heightOf } from '../../../lib/space/world';
import { astraOf } from '../../../lib/space/astra';
import { rogueTypeOf } from '../../../lib/space/planetLook';
import { WONDER_DRAWN } from '../gen/tables';
import { planetSpecOf as specWith } from '../../../lib/land/flight/planetSpec';
import { chartCellOf, windowPoint } from '../../../lib/land/flight/arrival';
import { chartOf, dirOfLatLon } from '../../../lib/land/flight/sphere';
import { fullSector, placeOf } from '../gen/space.js';
import { thingRow } from '../gen/things.js';
import { traitsOf } from '../gen/catalogue.js';
import { markersOf } from './mapRules';
import { rogueRowOf } from './rows';
import { EXPANSE, PLANETS, eventsOf, expanseRow, flightRoute, lifeOf, moonRowOf, occurrencesOf, planetSpecOf } from './planets';

// (the generator's placeOf, counted: a row the universe sent makes no sector)
vi.mock('../gen/space.js', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, placeOf: vi.fn(real.placeOf) };
});

const GALAXY = 'tatooine hoth endor yavin bespin dagobah mustafar coruscant naboo kashyyyk kamino geonosis scarif nevarro mandalore lothal sorgan'.split(' ');
const SECTOR = 'gazorpazorp squanch birdworld gearworld pluto snakeplanet nuptia resort cronenberg purge'.split(' ');
const FANDOM = 'cybertron middle-earth caribbean albuquerque scranton avengers invincible c-137 earth dot-matrix'.split(' ');
const KNOWN = new Set([...GALAXY_KINDS, ...BUILT_KINDS, ...FIGURES, ...Object.keys(SURFACE_MODELS), 'figure', 'wedge']);

describe('the flight’s planets, composed', () => {
  it('lists the fifty in the roster’s order, the Expanse’s thirteen last', () => {
    expect(PLANETS.map((p) => p.id).slice(0, 37)).toEqual([...GALAXY, ...SECTOR, ...FANDOM]);
    expect(EXPANSE).toHaveLength(13);
    expect(EXPANSE.every((r) => r.id.startsWith('e:'))).toBe(true);
    expect(PLANETS.slice(37).map((p) => p.id)).toEqual(EXPANSE.map((r) => r.id));
  });

  // the pure tables' tests read the fixture: it has to be what the generator makes
  it('makes the rows the fixture holds (re-run scripts/flight-expanse-fixture.mjs when the Expanse changes)', () => {
    expect(EXPANSE).toEqual(FIXTURE);
  });

  it('takes the Expanse planets from sector (1, 0) on', () => {
    const first = makeSector(UNIVERSE, 1, 0).systems[0].planets[0];
    expect(PLANETS[37]).toMatchObject({ id: first.id.toLowerCase(), name: first.name, type: first.type });
  });

  it('flies to any Expanse planet by id, not only the thirteen, either case', () => {
    const far = makeSector(UNIVERSE, 3, -2).systems.flatMap((s) => s.planets).find((p) => p.type === 'ice' || p.type === 'desert' || p.type === 'forest');
    expect(far).toBeTruthy();
    expect(expanseRow(far.id)).toMatchObject({ id: far.id.toLowerCase(), name: far.name, type: far.type });
    expect(planetSpecOf(far.id)?.id).toBe(far.id.toLowerCase());
    // (lane 2's one space appends systems in 3D: sector (1, 0) now holds 276, so 99 is real)
    expect(planetSpecOf('e:1,0:9999:0')).toBeNull();
    expect(expanseRow('hoth')).toBeNull();
  });

  it('carries the universe radius, moons and rings on a row', () => {
    const far = makeSector(UNIVERSE, 3, -2).systems.flatMap((s) => s.planets).find((p) => p.type === 'ice' || p.type === 'desert' || p.type === 'forest');
    expect(expanseRow(far.id)).toMatchObject({ radius: far.radius, moons: far.moons, rings: Boolean(far.rings) });
  });

  it('reads a moon from the generator’s moon rows', () => {
    expect(moonRowOf({ id: 'E:3,-2:1:0', moonList: [{ name: 'Ostra', type: 'rocky', seed: 12345n }] }, { faction: null, traffic: 0.2, hazard: null }, 0)).toEqual({ id: 'e:3,-2:1:0:0', name: 'Ostra', type: 'rocky', seed: '12345', system: { faction: null, traffic: 0.2, hazard: null }, parent: 'e:3,-2:1:0' });
    expect(moonRowOf({ id: 'E:3,-2:1:0', moonList: [] }, null, 0)).toBeNull();
  });

  // (the roster's lock reads the fixture; the flight reads the live universe through placeOf)
  it('gives the seeded thirteen, read live, exactly the fixture’s rows', () => {
    for (const row of FIXTURE) expect(expanseRow(row.id), row.id).toEqual(row);
  });

  it('reads a planet id with its height written', () => {
    expect(expanseRow('E:1,0,0:0:1')).toEqual(expanseRow('e:1,0:0:1'));
  });

  it('lands any moon the generator makes, wrapping saved moon indices past the count', () => {
    const p = makeSector(UNIVERSE, 3, -2).systems.flatMap((s) => s.planets).find((q) => q.moons > 0);
    const row = expanseRow(`${p.id}:0`);
    expect(row).toMatchObject({ id: `${p.id.toLowerCase()}:0`, parent: p.id.toLowerCase() });
    expect(planetSpecOf(row.id).type).toBe(familyOf(worldOf(row.id)));
    expect(planetSpecOf(row.id)).toMatchObject({ kind: 'moon', buildable: false });
    expect(planetSpecOf(`${p.id}:${p.moons}`).address).toBe(row.address);
  });

  it('keeps each moon’s relief from orbit through landing and a direct visit', () => {
    const heights = [];
    const moons = fullSector(UNIVERSE, 1, 0, 0).systems.flatMap(s => s.planets.flatMap(p => p.moonList ?? [])).slice(0, 3);
    expect(moons).toHaveLength(3);
    for (const moon of moons) {
      const row = expanseRow(moon.id);
      expect(row.seed).toBe(String(moon.seed));
      const search = '?at=17,-43,51';
      const typed = flightRoute(moon.id, { search });
      const { spec, landing } = flightRoute(moon.id, { search, state: { row } });
      expect(spec).toEqual(typed.spec);
      expect(spec.kind).toBe('moon');
      expect(spec.astra).toEqual(astraOf(row));
      const height = planetField(spec).heightAt(...landing.start);
      expect(height).toBeCloseTo(heightOf(worldOf(moon.id), dirOfLatLon(17, -43)), 5);
      heights.push(height);
    }
    expect(new Set(heights).size).toBe(heights.length);
  });

  it('reads an Expanse planet’s life from its system', () => {
    for (const p of PLANETS.slice(37)) {
      const spec = planetSpecOf(p.id);
      const [sx, sz, i] = p.id.slice(2).split(/[,:]/).map(Number);
      expect(lifeOf(spec)).toEqual(expanseLife(spec.type, spec.biomes, makeSector(UNIVERSE, sx, sz).systems[i], spec.fauna));
    }
  });

  it('seeds the named worlds with the generator’s own hash', () => {
    for (const parts of [['fly', 'hoth'], ['fly', 'c-137'], ['planet', 'x', 3]]) expect(libHash(...parts)).toBe(hash64(...parts));
  });

  it('draws every life row as a kind the site has, or a code-built one', () => {
    const lives = [...Object.values(LIFE), ...PLANETS.map((p) => lifeOf(planetSpecOf(p.id)))];
    for (const life of lives) for (const row of [...life.air, ...life.ground]) expect(KNOWN.has(row.model), `${row.name} → ${row.model}`).toBe(true);
  });

  // the ground round each walkable site is the site's own ground
  it.each(GALAXY.filter((id) => SITES[id]?.ground?.layers?.length))('%s: the landing biome begins with the site’s own layers', (id) => {
    // (a site on the game's level keeps its own land for the flight: ground.flight)
    const site = SITES[id].ground.flight ?? SITES[id].ground.layers;
    const relief = planetSpecOf(id).biomes[0].relief;
    expect(relief.slice(0, site.length).map((l) => l.type)).toEqual(site.map((l) => l.type));
    expect(relief.slice(0, site.length)).toEqual(site.map((l) => ({ ...l })).map((l) => expect.objectContaining(l)));
    expect(SITE_LAYERS[id]).toHaveLength(site.length);
  });

  // and wears the site's own ground look: Mos Eisley's sand from the air is the sand you walk on
  it.each(GALAXY)('%s: the ground look is the site’s own', (id) => {
    const look = { ...SITES[id].ground };
    for (const k of ['layers', 'flight', 'flats', 'pits', 'seed', 'base']) delete look[k];
    expect(SITE_GROUND[id]).toEqual(look);
    if (id !== 'coruscant') expect(planetSpecOf(id).ground).toEqual(look);
    // (Bespin's is clouds; Kamino's is the game's ocean, 296 m under the city
    // it walks, and the flight keeps its own sea at 0 under its own land, ground.flight)
    if (SITES[id].water && id !== 'bespin' && id !== 'kamino') expect(planetSpecOf(id).water).toEqual({ kind: SITES[id].water.kind, level: SITES[id].water.level });
  });
});

// ── Rogue worlds: the lattice's, alone between the stars (lane 4a's traits) ──
describe('a rogue world', () => {
  const sector = fullSector(UNIVERSE, 1, 0, 0);
  const things = Array.from({ length: sector.things.count }, (_, i) => thingRow(sector, i));
  const rogue = (type) => things.find((r) => r.kind === 'rogue' && traitsOf(r).type === type);

  it('reads a rocky rogue as a planet to land on, and a gas one as a cloud deck', () => {
    const rock = rogue('rock');
    expect(rock).toBeTruthy();
    const id = rock.id.toLowerCase();
    expect(expanseRow(id)).toEqual(rogueRowOf(rock, 'rock'));
    expect(expanseRow(rock.id)).toEqual(expanseRow(id));
    const spec = planetSpecOf(id);
    expect(spec).toMatchObject({ id, name: rock.name, type: 'rock', kind: 'planet', parent: null, buildable: false, soft: false });
    expect(spec.round.radius).toBe(60000);
    expect(lifeOf(spec)).toBeTruthy();
    // (a gas rogue is its cloud deck, as a gas giant's link is: flown over, never landed on)
    const gas = rogue('gas');
    expect(gas).toBeTruthy();
    expect(expanseRow(gas.id)).toEqual(rogueRowOf(gas, 'gas'));
    expect(planetSpecOf(gas.id)).toMatchObject({ id: gas.id.toLowerCase(), soft: true, round: null });
  });

  it.each(['e:2,0:w0', 'e:1,3:w1'])('matches the type, size and seed of legacy rogue %s in orbit', (id) => {
    const { kind, row: wonder } = placeOf(UNIVERSE, id);
    expect(kind).toBe('wonder');
    expect(wonder.kind).toBe('rogue');
    const row = rogueRowOf({ ...wonder, size: wonder.size * WONDER_DRAWN.rogue }, rogueTypeOf(wonder.seed));
    expect(expanseRow(id)).toEqual(row);
    const search = '?at=-36,125,90';
    const route = flightRoute(id, { search });
    expect(route).toEqual(flightRoute(id, { search, state: { row } }));
    expect(route.spec.astra).toEqual(astraOf(row));
    expect(route.spec.astra.flux).toBe(0);
    if (row.type === 'gas') {
      expect(route.spec.soft).toBe(true);
      expect(route.landing).toBeNull();
    } else {
      const h = planetField(route.spec).heightAt(...route.landing.start);
      expect(h).toBeCloseTo(sphereField(route.spec).heightAt(dirOfLatLon(-36, 125)), 5);
    }
  });

  it('still refuses a wonder id that isn’t a rogue', () => {
    for (const kind of ['rock', 'derelict', 'ice', 'beacon']) {
      const t = things.find((r) => r.kind === kind);
      expect(t, kind).toBeTruthy();
      expect(expanseRow(t.id), t.id).toBeNull();
      expect(planetSpecOf(t.id), t.id).toBeNull();
    }
    // (an empty cell, a legacy wonder's number, past the lattice)
    for (const id of ['e:1,0:w1', 'e:1,0:w63', 'e:1,0:w99999']) expect(planetSpecOf(id), id).toBeNull();
  });

  it('takes the rogue’s row the universe sent, and makes no sector', () => {
    const rock = rogue('rock');
    const row = rogueRowOf(rock, 'rock');
    placeOf.mockClear();
    const spec = planetSpecOf(row.id, { row });
    expect(spec).toEqual(specWith(row.id, { expanse: [row] }));
    lifeOf(spec);
    occurrencesOf(spec);
    eventsOf(spec);
    expect(placeOf).not.toHaveBeenCalled();
    // (a rogue's id with a row that says it isn't one: the generator's own, never that)
    const other = rogue('ice');
    const edited = { ...rogueRowOf(other, 'ice'), rogue: undefined };
    expect(planetSpecOf(other.id, { row: edited })).toEqual(planetSpecOf(other.id));
  });
});

describe('the row the universe sends, and the spot', () => {
  const ID = 'e:9,4:120:0';

  it('takes the row the universe sent, and makes no sector', () => {
    const row = expanseRow(ID);
    expect(row).toBeTruthy();
    placeOf.mockClear();
    const spec = planetSpecOf(ID, { row });
    expect(spec).toEqual(specWith(row.id, { expanse: [row] }));
    lifeOf(spec);
    occurrencesOf(spec);
    eventsOf(spec);
    expect(placeOf).not.toHaveBeenCalled();
  });

  it('ignores a row for another place', () => {
    const other = expanseRow('e:1,0:0:4');
    expect(planetSpecOf(ID, { row: other })).toEqual(planetSpecOf(ID));
    expect(planetSpecOf(ID, { row: other }).name).not.toBe(other.name);
    expect(planetSpecOf('hoth', { row: other })).toEqual(planetSpecOf('hoth'));
  });

  it('drops a row of the wrong shape, and never throws', () => {
    const row = expanseRow(ID);
    const noRadius = { ...row };
    delete noRadius.radius;
    for (const bad of [noRadius, { ...row, seed: {} }, { ...row, type: 'plasma' }, 'junk', { ...row, name: 'Edited', system: null }]) {
      expect(() => planetSpecOf(ID, { row: bad })).not.toThrow();
      expect(planetSpecOf(ID, { row: bad })).toEqual(planetSpecOf(ID));
    }
  });

  it('reads its route from the router’s search and state', () => {
    const seeded = planetSpecOf('e:1,0:0:1');
    const start = chartOf(seeded.round.at, seeded.round.radius).toChart(dirOfLatLon(12, -40));
    expect(flightRoute(seeded.id, { search: '?at=12,-40,90' }).landing).toMatchObject({ start, chart: null });
    expect(flightRoute('hoth', { search: '?at=12,-40,90' }).landing.start).toEqual(windowPoint(12, -40));
    for (const search of ['', '?at=junk', '?at=120,0,0']) {
      const r = flightRoute('e:1,0:0:1', { search });
      expect(r.landing, search).toBeNull();
      expect(r.spec).toEqual(seeded);
    }
    expect(flightRoute('nowhere', {})).toBeNull();
    expect(flightRoute('e:1,0:9999:0', { search: '?at=1,2,3' })).toBeNull();
    // (/fly alone is Hoth, as it always was, in today's room and place)
    expect(flightRoute(undefined)).toEqual({ spec: planetSpecOf('hoth'), landing: null });
    // (a state of another shape is no row)
    expect(flightRoute(ID, { state: 'junk' }).spec).toEqual(planetSpecOf(ID));
    expect(flightRoute(ID, { state: { row: { ...expanseRow(ID), name: 'Edited', seed: {} } } }).spec).toEqual(planetSpecOf(ID));
  });

  it('hands the page one spec, charted where it lands', () => {
    const id = makeSector(UNIVERSE, 1, 0)
      .systems.flatMap((s) => s.planets)
      .map((p) => p.id)
      .find((pid) => !EXPANSE.some((r) => r.id === pid.toLowerCase()) && planetSpecOf(pid)?.round && planetSpecOf(pid).pois.length > 0);
    expect(id).toBeTruthy();
    const plain = planetSpecOf(id);
    const r = flightRoute(id, { search: '?at=12,-40,90' });
    expect(r.spec).toBe(r.landing.spec);
    const c = chartCellOf(12, -40, plain.round.radius);
    expect(r.spec.pois[0].at).toEqual(chartedAt(plain, dirOfLatLon(c.lat, c.lon)).pois[0].at);
    expect(r.spec.pois[0].dir).not.toEqual(plain.pois[0].dir);
    expect(markersOf({ spec: r.spec }).filter((m) => m.kind === 'poi').map((m) => m.at)).toEqual(r.spec.pois.map((p) => p.at));
    expect(flightRoute(id, { search: '' }).spec).toEqual(plain);
  });
});

describe('Astra’s worlds, the default flight', () => {
  it('opens old saves on the same worlds as the map and ignores stale planet data', () => {
    for (const row of EXPANSE) {
      const spec = flightRoute(row.id, { state: { row: { ...row, name: 'Obsolete', seed: '42', address: undefined } } }).spec;
      const world = worldOf(row.id);
      expect(spec).toMatchObject({ id: row.id, address: world.id, name: world.name, seed: world.seed, type: familyOf(world), buildable: true });
      expect(expanseRow(row.id)).toEqual(row);
      expect(spec.astra).toEqual(astraOf(row));
      expect(spec.name).toBe(row.name);
      expect(spec.type).toBe(row.type);
      expect(planetSpecOf(world.id)).toMatchObject({ ...spec, id: world.id, buildable: false });
    }
  });

  it('flies legacy ids and native addresses without a switch, keeping authored worlds separate', () => {
    const spec = planetSpecOf('e:2,1:3:0');
    expect(spec.address).toBe(worldOf('e:2,1:3:0').id);
    expect(spec.id).toBe('e:2,1:3:0');
    expect(spec.hosted).toBeTruthy();
    expect(planetSpecOf('u1:mw:42:1').name).toBe(worldOf('u1:mw:42:1').name);
    for (const bad of ['u1:mw:42:1234', 'u1:mw:42', 'u1:mw:00:1', 'u1:mw:-1:0']) expect(flightRoute(bad)).toBeNull();
    expect(planetSpecOf('hoth').address).toBeUndefined();
    expect(flightRoute('e:2,1:3:0', { search: '?astra=0' }).spec).toEqual(spec);
  });

  it('hands the page one spec, its places travelling with the spot landed at, as far off as they were', () => {
    const hosted = planetSpecOf('e:2,1:3:0');
    const r = flightRoute('e:2,1:3:0', { search: '?at=12,-40,90' });
    expect(r.spec).toBe(r.landing.spec);
    expect(r.spec.hosted).toEqual(hosted.hosted);
    const c = chartCellOf(12, -40, hosted.round.radius);
    expect(r.spec.pois).toEqual(chartedAt(hosted, dirOfLatLon(c.lat, c.lon)).pois);
    expect(r.spec.pois.map((p) => p.off)).toEqual(hosted.pois.map((p) => p.off));
    expect(flightRoute('e:2,1:3:0', { search: '?astra=1' }).spec).toEqual(hosted);
  });
});

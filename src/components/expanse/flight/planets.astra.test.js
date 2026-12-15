// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
import { describe, expect, it, vi } from 'vitest';
vi.mock('../../../lib/space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));

import FIXTURE from '../../../lib/land/flight/fixtures/expanse.json';
import { expanseLife } from '../../../lib/land/flight/lifeTables';
import { makeSector } from '../gen/sector.js';
import { UNIVERSE } from '../gen/seed.js';
import { radiusOf, typeOf } from '../gen/astraBodies.js';
import { chartedAt } from '../../../lib/land/flight/generated';
import { planetField } from '../../../lib/land/flight/field';
import { heightOn } from '../../../lib/land/flight/hosted';
import { profileOf } from '../../../lib/land/flight/astraSpec';
import { WONDER_DRAWN } from '../gen/tables';
import { chartCellOf } from '../../../lib/land/flight/arrival';
import { chartOf, dirOfLatLon } from '../../../lib/land/flight/sphere';
import { rogueOfOld } from '../../../lib/space/oldIds';
import { addressOf, landsOn, worldOf } from '../../../lib/space/world';
import { fullSector, placeOf } from '../gen/space.js';
import { thingRow } from '../gen/things.js';
import { rogueContext } from '../shared/rogues.js';
import { markersOf } from './mapRules';
import { rogueRowOf, systemRowOf } from './rows';
import { EXPANSE, PLANETS, expanseRow, flightRoute, lifeOf, planetSpecOf } from './planets';

// planets.test.js's tests that read a generated planet's row or spec, restated for Astra's worlds: the map's bodies
// at a generated system are the Astra system its id opens (gen/astraBodies.js), and the flight opens the same world
// (lib/land/flight/astraSpec.js). What reads the named worlds, or holds in both states, stays in planets.test.js.

// (the map's own rows: the bodies it draws at a system, read as a link reads them)
const planetsAt = (systemId) => placeOf(UNIVERSE, systemId).row.planets;
const FAR = Array.from({ length: 8 }, (_, i) => planetsAt(`e:3,-2:${i}`)).flat();

describe('the flight’s planets, composed', () => {
  it('flies to any Expanse planet by id, not only the thirteen, either case', () => {
    const far = FAR.find((p) => p.type === 'ice' || p.type === 'desert' || p.type === 'forest');
    expect(far).toBeTruthy();
    expect(expanseRow(far.id)).toMatchObject({ id: far.id.toLowerCase(), name: far.name, type: far.type });
    expect(expanseRow(far.id.toLowerCase())).toEqual(expanseRow(far.id));
    // (the planet seen from the map is the world landed on: the body's own Astra address is the spec's)
    expect(planetSpecOf(far.id)).toMatchObject({ id: far.id.toLowerCase(), name: far.name, address: far.astra });
    expect(planetSpecOf(far.id.toLowerCase())).toEqual(planetSpecOf(far.id));
    // (a system number past the 1,024 an old id may have is no place)
    expect(planetSpecOf('e:1,0:9999:0')).toBeNull();
    expect(expanseRow('e:1,0:9999:0')).toBeNull();
    expect(expanseRow('hoth')).toBeNull();
  });

  it('carries the universe radius, moons and rings on a row', () => {
    for (const far of [FAR.find((p) => p.moons > 0), FAR.find((p) => p.rings), FAR.find((p) => !p.moons && !p.rings)]) {
      expect(far).toBeTruthy();
      const row = expanseRow(far.id);
      expect(row).toMatchObject({ radius: far.radius, moons: far.moons, rings: Boolean(far.rings) });
      // (and they are those of Astra's world there)
      const o = worldOf(far.id);
      expect(row).toMatchObject({ name: o.name, type: typeOf(o), radius: radiusOf(o), moons: o.moons?.length ?? 0, rings: Boolean(o.rings) });
    }
  });

  // (the fixture is the site's own generator's thirteen: with Astra's worlds on, each id still opens a world, the
  // row's id and system as they were, its name, kind and size those of Astra's world there)
  it('gives the seeded thirteen, read live, the fixture’s ids and systems, each Astra’s world', () => {
    expect(EXPANSE.map((r) => r.id)).toEqual(FIXTURE.map((r) => r.id));
    for (const row of FIXTURE) {
      const live = expanseRow(row.id);
      const o = worldOf(row.id);
      expect(o, row.id).toBeTruthy();
      expect(live, row.id).toMatchObject({ id: row.id, system: row.system, name: o.name, type: typeOf(o), radius: radiusOf(o), moons: o.moons?.length ?? 0, rings: Boolean(o.rings) });
      expect(Object.keys(live).sort(), row.id).toEqual(Object.keys(row).sort());
      expect(planetSpecOf(row.id), row.id).toMatchObject({ id: row.id, name: o.name, address: o.id, buildable: true });
    }
  });

  it('lands any moon the generator makes, and one past the count is the moon it wraps onto', () => {
    const p = FAR.find((q) => q.moons > 1);
    const row = expanseRow(`${p.id}:0`);
    expect(row).toMatchObject({ id: `${p.id.toLowerCase()}:0`, parent: p.id.toLowerCase(), name: worldOf(`${p.id}:0`).name });
    expect(['rocky', 'icy']).toContain(row.type);
    expect(planetSpecOf(row.id)).toMatchObject({ kind: 'moon', buildable: false, address: p.moonList[0].astra });
    // (past every moon it has: the map draws none there, and the id is the moon it wraps onto, lib/space/world.js,
    // so a link or a save that named a moon the site's own generator made still lands, with its system's life)
    const n = p.moonList.length;
    expect(n).toBe(worldOf(p.id).moons.length);
    expect(placeOf(UNIVERSE, `${p.id}:${n + 1}`)).toBeNull();
    const past = `${p.id.toLowerCase()}:${n + 1}`;
    expect(expanseRow(past)).toEqual({ ...expanseRow(`${p.id}:1`), id: past });
    expect(planetSpecOf(past)).toMatchObject({ id: past, kind: 'moon', buildable: false, address: p.moonList[1].astra });
    // (and a planet with no moon stands in for its moon)
    const bare = FAR.find((q) => !q.moons);
    expect(expanseRow(`${bare.id}:0`)).toEqual({ ...expanseRow(bare.id), id: `${bare.id.toLowerCase()}:0` });
    expect(planetSpecOf(`${bare.id}:0`)).toMatchObject({ kind: 'planet', address: bare.astra });
  });

  it('keeps each mined moon’s own relief from orbit through landing and a direct visit', () => {
    // (the map's own mined moons, which are Astra's moons now: the first three of sector (1, 0))
    const mined = Array.from({ length: 40 }, (_, i) => planetsAt(`e:1,0:${i}`)).flat().flatMap((p) => p.moonList ?? []).filter((m) => m.mined).map((m) => m.id.toLowerCase()).slice(0, 3);
    expect(mined).toHaveLength(3);
    const heights = [];
    for (const id of mined) {
      const moon = placeOf(UNIVERSE, id).row;
      expect(moon.mined).toBe(true);
      const row = expanseRow(id);
      expect(row.seed).toBe(String(moon.seed));
      const search = '?at=17,-43,51';
      const typed = flightRoute(id, { search });
      const { spec, landing } = flightRoute(id, { search, state: { row } });
      expect(spec).toEqual(typed.spec);
      expect(spec.kind).toBe('moon');
      expect(spec.address).toBe(moon.astra);
      expect(spec.astra).toEqual(profileOf(worldOf(id)));
      // (the ground under the spot the link names is Astra's own height there)
      const height = planetField(spec).heightAt(...landing.start);
      expect(height).toBeCloseTo(heightOn(spec.hosted, dirOfLatLon(17, -43)), 3);
      heights.push(height);
    }
    expect(new Set(heights).size).toBe(heights.length);
  });

  // (three of the thirteen are past what Astra's system holds, e:1,0:0:4 to :6: each is the world it wraps onto, and
  // its row is lent under its own id, ./planets.js's heldRow, so its life is still its system's)
  it('reads an Expanse planet’s life from its system', () => {
    for (const p of PLANETS.slice(37)) {
      const spec = planetSpecOf(p.id);
      const [sx, sz, i] = p.id.slice(2).split(/[,:]/).map(Number);
      const system = makeSector(UNIVERSE, sx, sz).systems[i];
      expect(expanseRow(p.id).system, p.id).toEqual(systemRowOf(system));
      expect(lifeOf(spec), p.id).toEqual(expanseLife(spec.type, spec.biomes, system, spec.fauna));
    }
  });
});

// ── Rogue worlds: the lattice's, alone between the stars; Astra's lone planet for each id (lib/space/oldIds.js) ──
describe('a rogue world', () => {
  const sector = fullSector(UNIVERSE, 1, 0, 0);
  const things = Array.from({ length: sector.things.count }, (_, i) => thingRow(sector, i));
  // (by Astra's own word now: the first whose world has a ground, and the first whose world has none)
  const rogue = (lands) => things.find((r) => r.kind === 'rogue' && landsOn(worldOf(r.id)) === lands);

  it('reads a rogue with a ground as a planet to land on, and one without as a cloud deck', () => {
    const rock = rogue(true);
    expect(rock).toBeTruthy();
    const id = rock.id.toLowerCase();
    // (the row is the map's: the type its context gives it, Astra's kind, and the size it always had)
    const seen = rogueContext({ row: rock });
    expect(seen).toMatchObject({ type: typeOf(worldOf(id)), astra: rogueOfOld(id) });
    expect(expanseRow(id)).toEqual(rogueRowOf(rock, seen.type));
    expect(expanseRow(rock.id)).toEqual(expanseRow(id));
    const spec = planetSpecOf(id);
    // (and the flight opens the world the map's context names)
    expect(spec).toMatchObject({ id, name: rock.name, address: seen.astra, kind: 'planet', parent: null, buildable: false, soft: false });
    expect(spec.astra).toEqual(profileOf(worldOf(id)));
    expect(spec.round.radius).toBe(worldOf(id).r * 1000);
    expect(lifeOf(spec)).toBeTruthy();
    // (one with no ground is its cloud deck, as a gas giant's link is: flown over, never landed on)
    const gas = rogue(false);
    expect(gas).toBeTruthy();
    expect(expanseRow(gas.id)).toEqual(rogueRowOf(gas, rogueContext({ row: gas }).type));
    expect(planetSpecOf(gas.id)).toMatchObject({ id: gas.id.toLowerCase(), address: rogueOfOld(gas.id), soft: true, round: null });
  });

  it.each(['e:2,0:w0', 'e:1,3:w1'])('matches the type, size and world of legacy rogue %s in orbit', (id) => {
    const { kind, row: wonder } = placeOf(UNIVERSE, id);
    expect(kind).toBe('wonder');
    expect(wonder.kind).toBe('rogue');
    const o = worldOf(id);
    const seen = rogueContext({ wonder });
    expect(seen).toMatchObject({ type: typeOf(o), astra: o.id });
    const row = rogueRowOf({ ...wonder, size: wonder.size * WONDER_DRAWN.rogue }, typeOf(o));
    expect(expanseRow(id)).toEqual(row);
    const search = '?at=-36,125,90';
    const route = flightRoute(id, { search });
    expect(route).toEqual(flightRoute(id, { search, state: { row } }));
    expect(route.spec.address).toBe(rogueOfOld(id));
    expect(route.spec.astra).toEqual(profileOf(o));
    if (!landsOn(o)) {
      expect(route.spec.soft).toBe(true);
      expect(route.landing).toBeNull();
    } else {
      const h = planetField(route.spec).heightAt(...route.landing.start);
      expect(h).toBeCloseTo(heightOn(route.spec.hosted, dirOfLatLon(-36, 125)), 3);
    }
  });
});

describe('the row the universe sends, and the spot', () => {
  const ID = 'e:9,4:120:0';

  it('ignores a row for another place', () => {
    // (one of the thirteen past what Astra's system holds: its row is lent all the same)
    const other = expanseRow('e:1,0:0:4');
    expect(other).toMatchObject({ id: 'e:1,0:0:4', name: worldOf('e:1,0:0:4').name });
    expect(planetSpecOf(ID, { row: other })).toEqual(planetSpecOf(ID));
    expect(planetSpecOf(ID, { row: other }).name).not.toBe(other.name);
    expect(planetSpecOf('hoth', { row: other })).toEqual(planetSpecOf('hoth'));
  });

  // (a spot a link or a save names, ?at=<lat>,<lon>,<bearing>, still lands there: on Astra's world, at that
  // latitude and longitude, on the chart of its cell)
  it('hands the page one spec, charted where it lands', () => {
    const id = Array.from({ length: 8 }, (_, i) => planetsAt(`e:1,0:${i}`)).flat()
      .map((p) => p.id)
      .find((pid) => !EXPANSE.some((r) => r.id === pid.toLowerCase()) && planetSpecOf(pid)?.round && planetSpecOf(pid).pois.length > 0);
    expect(id).toBeTruthy();
    const plain = planetSpecOf(id);
    const r = flightRoute(id, { search: '?at=12,-40,90' });
    expect(r.spec).toBe(r.landing.spec);
    const c = chartCellOf(12, -40, plain.round.radius);
    expect(r.landing.chart).toBe(c.key);
    const centre = dirOfLatLon(c.lat, c.lon);
    expect(r.spec.round.at).toEqual(centre);
    expect(r.spec.round.at).not.toEqual(plain.round.at);
    // the ship starts over the spot the link names, within the cell, and the ground there is Astra's own height
    const spot = dirOfLatLon(12, -40);
    const chart = chartOf(r.spec.round.at, r.spec.round.radius);
    expect(r.landing.start).toEqual(chart.toChart(spot));
    expect(Math.hypot(...r.landing.start)).toBeLessThan(4000);
    chart.toDir(...r.landing.start).forEach((v, k) => expect(v).toBeCloseTo(spot[k], 9));
    expect(planetField(r.spec).heightAt(...r.landing.start)).toBeCloseTo(heightOn(plain.hosted, spot), 3);
    // its places travel with the spot, as far off as they were, to other ground than they stood on
    expect(r.spec.pois).toEqual(chartedAt(plain, centre).pois);
    expect(r.spec.pois.map((p) => p.off)).toEqual(plain.pois.map((p) => p.off));
    expect(r.spec.pois[0].dir).not.toEqual(plain.pois[0].dir);
    expect(markersOf({ spec: r.spec }).filter((m) => m.kind === 'poi').map((m) => m.at)).toEqual(r.spec.pois.map((p) => p.at));
    expect(flightRoute(id, { search: '' }).spec).toEqual(plain);
  });
});

describe('with Astra’s worlds on (the switch, or ?astra=1 for the checks)', () => {
  it('is on once the map’s systems are Astra’s: the planet seen is the planet landed on', async () => {
    const { ASTRA_WORLDS } = await import('../../../lib/land/flight/planetSpec');
    expect(ASTRA_WORLDS).toBe(true);
    expect(planetSpecOf('e:2,1:3:0').address).toBe(worldOf('e:2,1:3:0').id);
    expect(planetSpecOf('e:2,1:3:0').address).toBe(addressOf('e:2,1:3:0'));
    // (the map's body there carries the same address, and no `?astra` is asked for)
    expect(placeOf(UNIVERSE, 'e:2,1:3:0').row.astra).toBe(addressOf('e:2,1:3:0'));
    expect(flightRoute('e:2,1:3:0', {}).spec).toEqual(planetSpecOf('e:2,1:3:0'));
  });
});

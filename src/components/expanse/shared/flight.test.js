import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FROM, SIDE_EFFECT, resolve, uncomment } from '../../../../scripts/health/graph.mjs';
import { fullSector } from '../gen/space.js';
import { UNIVERSE } from '../gen/seed.js';
import { makeSector } from '../gen/sector.js';
import { rogueContext } from './rogues';
import { thingRow } from '../gen/things.js';
import { traitsOf } from '../gen/catalogue.js';
import { expanseRow } from '../flight/planets';
import { rogueRowOf } from '../flight/rows';
import { ORBIT_WORKER } from '../../../lib/land/flight/orbitMaps';
import { dirOfLatLon, frameAt } from '../../../lib/land/flight/sphere';
import { planetLook, planetRowOf } from '../../../lib/space/planetLook';
import { varietyOf } from '../../../lib/space/variety';
import { astraOf } from '../../../lib/space/astra';
import { GLARE, descentAir } from '../../../lib/space/descentAir';
import * as face from './flight';
import { createFlightLink } from './flight';
import { pageAhead } from '../../../lib/pageAhead.js';

// every spec made on this thread, counted: the face must make none
const made = vi.hoisted(() => ({ specs: 0 }));
vi.mock('../../../lib/pageAhead.js', () => ({ pageAhead: vi.fn(() => Promise.resolve()) }));
vi.mock('../../../lib/land/flight/planetSpec', async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    planetSpecOf: (...args) => {
      made.specs += 1;
      return real.planetSpecOf(...args);
    },
  };
});

// lane 5a's fake pool (orbitMaps.test.js's): it answers a map of the size asked
const answer = ({ key, width, height, start, rows, skinReady }) => {
  const n = rows ? width * rows : 1;
  return { key, width, height, start, rows, skinReady, rgba: new Uint8Array(4 * n), biome: new Uint8Array(n), relief: new Uint8Array(4 * n) };
};
let pool;
beforeEach(() => {
  pool = { define: vi.fn(), request: vi.fn(async (name, msg) => answer(msg)), close: vi.fn() };
});
const settle = () => new Promise((r) => setTimeout(r, 0));

const SECTOR = fullSector(UNIVERSE, 1, 0, 0);
// a build's context, as the universe's near systems hand it: the generator's own rows
const PLANETS = SECTOR.systems.flatMap((s) => s.planets.map((p) => ({ id: p.id, row: p, system: s })));
const MOONS = SECTOR.systems.flatMap((s) => s.planets.flatMap((p) => (p.moonList ?? []).map((m) => ({ id: m.id, row: m, system: s, planet: p }))));
const ofType = (type, from = 0) => PLANETS.slice(from).find((o) => o.row.type === type);
// a rogue world's context, as the scene's landing hands it: the lattice's row, its type its traits'
const ROGUES = Array.from({ length: SECTOR.things.count }, (_, i) => thingRow(SECTOR, i))
  .filter((r) => r.kind === 'rogue')
  .map((row) => ({ id: row.id, row, rogue: true, type: traitsOf(row).type }));
const rogueOf = (type) => ROGUES.find((o) => o.type === type);
const SEEDED = 13; // (sector (1, 0)'s first thirteen planets are the roster's)

describe('the flight’s face for the universe', () => {
  it('lends the link and nothing else', () => {
    expect(Object.keys(face)).toEqual(['createFlightLink']);
  });

  it('asks for the flight’s page ahead with its code, so the hand-back waits on no chunk', () => {
    pageAhead.mockClear();
    createFlightLink({}).ahead();
    expect(pageAhead).toHaveBeenCalledWith('/fly');
  });

  it('makes one row for a planet and a moon', () => {
    const link = createFlightLink({});
    const p = PLANETS[20];
    expect(link.rowFor(p)).toEqual(expanseRow(p.id));
    const m = MOONS[3];
    expect(link.rowFor(m)).toEqual(expanseRow(m.id));
    expect(link.rowFor(m).parent).toBe(m.planet.id.toLowerCase());
  });

  it('keeps the last rows it made, and makes none from junk', () => {
    const link = createFlightLink({});
    const p = PLANETS[5];
    const first = link.rowFor(p);
    expect(link.rowFor(p)).toBe(first);
    for (const o of PLANETS.slice(30, 30 + 127)) link.rowFor(o);
    expect(link.rowFor(p)).toBe(first);
    for (const o of PLANETS.slice(200, 200 + 128)) link.rowFor(o);
    const again = link.rowFor(p);
    expect(again).not.toBe(first);
    expect(again).toEqual(expanseRow(p.id));
    for (const junk of [null, undefined, {}, { id: 'E:1,0:0:0' }, { id: 42, row: p.row, system: p.system }]) {
      expect(link.rowFor(junk)).toBeNull();
      expect(link.landable(junk)).toBe(false);
      expect(link.orbit(junk)).toBeNull();
      expect(link.cover(junk)).toBeNull();
      expect(link.route(junk, { dir: [1, 0, 0], track: [0, 1, 0] })).toBeNull();
    }
    // (a moon its id doesn't number)
    expect(link.rowFor({ ...MOONS[0], id: MOONS[0].planet.id, row: { ...MOONS[0].row, k: undefined } })).toBeNull();
  });

  it('lands on rock and moons, never on a giant', () => {
    const link = createFlightLink({});
    const first = PLANETS.slice(0, 200);
    expect(first.length).toBe(200);
    expect(new Set(first.map((o) => o.row.type))).toContain('gas');
    for (const o of first) expect(link.landable(o), o.id).toBe(!['gas', 'ringed'].includes(o.row.type));
    for (const m of MOONS.slice(0, 50)) expect(link.landable(m), m.id).toBe(true);
  });

  it('reads a rogue world: a rocky one lands and wears its map, a gas one does neither', async () => {
    const link = createFlightLink({ workers: pool, tier: 'mid' });
    const rock = rogueOf('rock');
    const gas = rogueOf('gas');
    expect(link.rowFor(rock)).toEqual(rogueRowOf(rock.row, 'rock'));
    expect(link.rowFor(rock)).toEqual(expanseRow(rock.id));
    expect(link.rowFor(gas)).toEqual(expanseRow(gas.id));
    expect(link.landable(rock)).toBe(true);
    expect(link.landable(gas)).toBe(false);
    for (const o of ROGUES) expect(link.landable(o), o.id).toBe(o.type !== 'gas');
    // (a giant has no ground to bake; a rocky rogue is a body near, and wears its ground's map as a planet does)
    expect(link.orbit(gas)).toBeNull();
    await settle();
    expect(pool.request).not.toHaveBeenCalled();
    const o = link.orbit(rock);
    expect(o.glow).toBe(false);
    await settle();
    expect(pool.request).toHaveBeenCalledTimes(1);
    expect(pool.request.mock.calls[0][1]).toMatchObject({ row: rogueRowOf(rock.row, 'rock'), width: 256, height: 128 });
    expect(link.cover(rock)).toBe(link.air(rock).airless ? GLARE : varietyOf(link.rowFor(rock)).sky.cloudColour);
    expect(link.cover(rock)).toMatch(/^#[0-9a-f]{6}$/);
    const r = link.route(rock, { dir: dirOfLatLon(-20, 135), track: frameAt(dirOfLatLon(-20, 135)).north });
    expect(r.to).toBe(`/fly/${rock.id.toLowerCase()}?at=-20.0000,135.0000,0.0000`);
    expect(r.state).toEqual({ from: 'universe', row: rogueRowOf(rock.row, 'rock'), cover: link.cover(rock) });
    // (the way in the flight flies, as the dive came: kept only when it is one)
    const way = { dir: dirOfLatLon(-20, 135), track: frameAt(dirOfLatLon(-20, 135)).north };
    expect(link.route(rock, { ...way, arrival: 'crash' }).state.arrival).toBe('crash');
    expect(link.route(rock, { ...way, arrival: 'smooth' }).state.arrival).toBe('smooth');
    expect('arrival' in link.route(rock, { ...way, arrival: 'film' }).state).toBe(false);
    // (a rogue whose type isn't given, or isn't one, is no row)
    for (const junk of [{ ...rock, type: undefined }, { ...rock, type: 'plasma' }, { ...rock, row: null }]) expect(link.rowFor({ ...junk, id: `${rock.id}x` })).toBeNull();
  });

  it('bakes a landable body’s map, and never a giant’s', async () => {
    const link = createFlightLink({ workers: pool, tier: 'mid' });
    expect(pool.define.mock.calls[0][0]).toBe(ORBIT_WORKER);
    const rock = ofType('rock', SEEDED);
    const row = link.rowFor(rock);
    const o = link.orbit(rock);
    expect(o.glow).toBe(false);
    const map = await o.map;
    expect(map).toMatchObject({ width: 256, height: 128 });
    expect(pool.request).toHaveBeenCalledTimes(1);
    expect(pool.request.mock.calls[0][1]).toMatchObject({ key: `${row.id}:256x128`, row });

    expect(link.orbit(ofType('lava')).glow).toBe(true);
    expect(link.orbit(ofType('lava', SEEDED)).glow).toBe(true);
    const moon = link.orbit(MOONS[0]);
    expect(moon.glow).toBe(false);
    expect(await moon.map).not.toBeNull();

    const asked = pool.request.mock.calls.length;
    expect(link.orbit(ofType('gas'))).toBeNull();
    expect(link.orbit(ofType('ringed'))).toBeNull();
    await settle();
    expect(pool.request.mock.calls.length).toBe(asked);

    const seeded = PLANETS.find((x) => x.id === 'E:1,0:0:1');
    expect(seeded).toBeTruthy();
    expect(await link.orbit(seeded).map).not.toBeNull();
    expect(pool.request.mock.calls.at(-1)[1].key).toBe('e:1,0:0:1:256x128');

    expect(createFlightLink({}).orbit(rock)).toBeNull();
    expect(createFlightLink({ workers: null }).orbit(rock)).toBeNull();
  });

  it('bakes the landing terrain for mined moons under their rigs and tailings', async () => {
    const link = createFlightLink({ workers: pool, tier: 'mid' });
    const mined = MOONS.find((o) => o.row.mined === true);
    const plain = MOONS.find((o) => !o.row.mined);
    for (const moon of [mined, plain]) {
      expect(link.landable(moon)).toBe(true);
      expect(await link.orbit(moon).map).not.toBeNull();
      const { row } = pool.request.mock.calls.at(-1)[1];
      expect(row.seed).toBe(String(moon.row.seed));
      expect(row).toEqual(expanseRow(moon.id));
      expect(link.route(moon, { dir: [0, 0, 1] }).state.row).toEqual(row);
    }
    expect(pool.request).toHaveBeenCalledTimes(2);
  });

  it('bakes a rocky legacy rogue from the same row as its direct route, and leaves giants gaseous', async () => {
    const link = createFlightLink({ workers: pool });
    const rock = rogueContext({ wonder: makeSector(UNIVERSE, 2, 0).wonders[0] });
    const gas = rogueContext({ wonder: makeSector(UNIVERSE, 1, 3).wonders[1] });
    expect(await link.orbit(rock).map).not.toBeNull();
    expect(pool.request.mock.calls[0][1].row).toEqual(expanseRow(rock.id));
    expect(link.route(rock, { dir: [0, 0, 1] }).state.row).toEqual(pool.request.mock.calls[0][1].row);
    expect(link.orbit(gas)).toBeNull();
    expect(pool.request).toHaveBeenCalledTimes(1);
  });

  it('asks the high tier for its first map, and the big one only when the body asks', async () => {
    const link = createFlightLink({ workers: pool, tier: 'high' });
    const o = link.orbit(ofType('rock'));
    await o.map;
    expect(pool.request).toHaveBeenCalledTimes(1);
    expect(pool.request.mock.calls[0][1].key).toMatch(/:512x256$/);
    expect(typeof o.fine).toBe('function');
    expect(await o.fine()).toMatchObject({ width: 2048, height: 1024, skinReady: true });
    expect(pool.request.mock.calls[1][1]).toMatchObject({ width: 2048, height: 1024, priority: 1 });
    // (a tier with one map has nothing finer to ask for)
    expect(createFlightLink({ workers: pool, tier: 'mid' }).orbit(ofType('rock')).fine).toBeNull();
  });

  it('offers the last 4K level on demand on the two highest tiers alone', async () => {
    const maps = { forRow: vi.fn(() => Promise.resolve(null)), release: vi.fn(), dispose: vi.fn() };
    const rock = ofType('rock');
    for (const tier of ['low', 'mid']) expect(createFlightLink({ tier, maps }).orbit(rock).ultra).toBeNull();
    for (const tier of ['high', 'ultra']) {
      const link = createFlightLink({ tier, maps });
      const orbit = link.orbit(rock);
      expect(maps.forRow).toHaveBeenLastCalledWith(link.rowFor(rock), tier, { first: true });
      await orbit.ultra();
      expect(maps.forRow).toHaveBeenLastCalledWith(link.rowFor(rock), tier, { ultra: true });
      link.release(rock, { ultra: true });
      expect(maps.release).toHaveBeenLastCalledWith(link.rowFor(rock), tier, { ultra: true });
    }
  });

  it('lets a big map go when its body goes before it comes', async () => {
    const held = new Map();
    pool.request = vi.fn((name, msg) => new Promise((r) => held.set(msg.key, r)));
    pool.cancel = vi.fn((name, key) => held.get(key)?.(null));
    const link = createFlightLink({ workers: pool, tier: 'high' });
    const rock = ofType('rock', SEEDED);
    const fine = link.orbit(rock).fine();
    await settle();
    link.release(rock, { fine: true });
    expect(pool.cancel).toHaveBeenCalledWith(ORBIT_WORKER, `${link.rowFor(rock).id}:2048x1024`);
    expect(await fine).toBeNull();
  });

  it('covers the dive in the clouds the planet wears', () => {
    const link = createFlightLink({});
    const twenty = PLANETS.slice(0, 20);
    expect(twenty.filter((o) => /^E:1,0:[0-2]:\d$/.test(o.id)).length).toBeGreaterThanOrEqual(SEEDED);
    for (const o of twenty) {
      // (a world with no air wears no cloud: its dive ends in its engines' glare, lib/space/descentAir.js)
      const want = link.air(o).airless ? GLARE : (planetLook(planetRowOf(o.row)).clouds?.color ?? varietyOf(link.rowFor(o)).sky.cloudColour);
      expect(link.cover(o), o.id).toBe(want);
      expect(link.cover(o)).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('plays the dive in the air Astra gives the same row the ground is made from', () => {
    const link = createFlightLink({});
    let bare = 0;
    for (const o of PLANETS.slice(0, 40)) {
      const row = link.rowFor(o);
      const air = link.air(o);
      expect(air, o.id).toEqual(descentAir(astraOf(row), { cloud: varietyOf(row).sky.cloudColour }));
      expect(link.air(o)).toBe(air); // (kept with its row: one profile a body)
      if (air.airless) bare++;
    }
    expect(link.air({ id: 7 })).toBeNull();
    expect(bare).toBeLessThan(40);
  });

  it('writes the route to the spot it was given', () => {
    const link = createFlightLink({});
    const of = PLANETS[9];
    const dir = dirOfLatLon(12.5, -40);
    const { east, north, up } = frameAt(dir);
    const r = link.route(of, { dir, track: east });
    expect(r.to).toMatch(/^\/fly\/e:1,0:\d+:\d+\?at=12\.5000,-40\.0000,90\.0000$/);
    expect(r.to.startsWith(`/fly/${of.id.toLowerCase()}?`)).toBe(true);
    expect(r.state).toEqual({ from: 'universe', row: link.rowFor(of), cover: link.cover(of) });
    expect(JSON.parse(JSON.stringify(r.state))).toEqual(r.state);

    // (the bearing is clockwise from north, whatever the track's height or the spot's length)
    const sw = [0, 1, 2].map((i) => -east[i] - north[i] - 3 * up[i]);
    expect(link.route(of, { dir: dir.map((v) => v * 40), track: sw }).to).toMatch(/\?at=12\.5000,-40\.0000,225\.0000$/);
    expect(link.route(of, { dir, track: north }).to).toMatch(/,0\.0000$/);
    // (straight down: no way along the ground, so north)
    expect(link.route(of, { dir, track: up.map((v) => -v) }).to).toMatch(/,0\.0000$/);

    const m = MOONS[2];
    expect(link.route(m, { dir, track: east }).to).toMatch(/^\/fly\/e:1,0:\d+:\d+:\d+\?at=/);
  });

  it('writes where its star stood, the noon, when it is given the way to it', () => {
    const link = createFlightLink({});
    const of = PLANETS[9];
    const dir = dirOfLatLon(12.5, -40);
    const { east } = frameAt(dir);
    // (any length: the way to it is all that's read)
    const sun = dirOfLatLon(-23.4, 100).map((v) => v * 5e4);
    expect(link.route(of, { dir, track: east, sun }).to).toMatch(/\?at=12\.5000,-40\.0000,90\.0000,-23\.4000,100\.0000$/);
    // (none, or one that's no way at all, writes none: the planet's own noon)
    for (const s of [null, [0, 0, 0], [NaN, 1, 0], 'up']) expect(link.route(of, { dir, track: east, sun: s }).to).toMatch(/\?at=12\.5000,-40\.0000,90\.0000$/);
  });

  it('never makes a spec on the calling thread', async () => {
    const link = createFlightLink({ workers: pool });
    const ten = PLANETS.slice(SEEDED, SEEDED + 10);
    made.specs = 0;
    for (const o of ten) {
      link.landable(o);
      link.cover(o);
      link.route(o, { dir: [0, 0, 1], track: [0, 1, 0] });
      await link.orbit(o)?.map;
    }
    expect(made.specs).toBe(0);
  });

  it('lets its maps go', async () => {
    const link = createFlightLink({ workers: pool });
    const flying = link.orbit(ofType('rock')).map;
    link.dispose();
    expect(pool.close).toHaveBeenCalledWith(ORBIT_WORKER);
    expect(await flying).toBeNull();
    expect(link.orbit(ofType('rock'))).toBeNull();
    createFlightLink({}).dispose();
  });

  it('lets one body’s map go when the body goes before it comes', async () => {
    // (the pool holds each ask, and settles a cancelled one with null, as runtime/workers.js's does)
    const held = new Map();
    pool.request = vi.fn((name, msg) => new Promise((r) => held.set(msg.key, r)));
    pool.cancel = vi.fn((name, key) => held.get(key)?.(null));
    const link = createFlightLink({ workers: pool, tier: 'mid' });
    const rock = ofType('rock', SEEDED);
    const flying = link.orbit(rock).map;
    await settle();
    link.release(rock);
    expect(pool.cancel).toHaveBeenCalledWith(ORBIT_WORKER, `${link.rowFor(rock).id}:256x128`);
    expect(await flying).toBeNull();
    // (nothing to let go: junk, a giant, a link with no maps, a link gone)
    for (const junk of [null, {}, ofType('gas')]) link.release(junk);
    createFlightLink({}).release(rock);
    link.dispose();
    link.release(rock);
    expect(pool.cancel).toHaveBeenCalledTimes(1);
  });
});

// Everything the face reaches by static imports loads with the universe's page (import() would be
// a later chunk). So it must reach none of the flight's generator, field, noise or tables.
const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
async function reach(entry) {
  const seen = new Set([ROOT + entry]);
  const bare = new Set();
  for (const f of seen) {
    const text = uncomment(readFileSync(f, 'utf8'));
    for (const m of [...text.matchAll(FROM), ...text.matchAll(SIDE_EFFECT)]) {
      if (!/^[./]/.test(m[2])) bare.add(m[2]);
      for (const to of await resolve(m[2], f)) if (/\.jsx?$/.test(to)) seen.add(to);
    }
  }
  return { files: [...seen].map((f) => f.slice(ROOT.length).replaceAll('\\', '/')).sort(), bare: [...bare] };
}

describe('the face stays light', () => {
  it('reaches none of the flight’s heavy half', async () => {
    const { files, bare } = await reach('src/components/expanse/shared/flight.js');
    const HEAVY = /^src\/components\/expanse\/(?:flight\/planets|gen\/sector)\.js$|^src\/lib\/land\/flight\/(?:orbitMap|generated|planetSpec|planetTables|sphereField|fnl|field)\.js$/;
    expect(files.filter((f) => HEAVY.test(f))).toEqual([]);
    expect(bare).toEqual([]);
  });

  it('reaches exactly the light modules it names', async () => {
    const { files } = await reach('src/components/expanse/shared/flight.js');
    expect(files).toEqual([
      'src/components/expanse/flight/rows.js',
      'src/components/expanse/shared/flight.js',
      'src/data/hulls.js',
      'src/lib/land/flight/entry.js',
      'src/lib/land/flight/entryShots.js',
      'src/lib/land/flight/orbitMapSize.js',
      'src/lib/land/flight/orbitMaps.js',
      'src/lib/land/flight/sphere.js',
      'src/lib/land/flight/spot.js',
      'src/lib/pageAhead.js',
      'src/lib/seeded.js',
      'src/lib/space/address.js',
      'src/lib/space/astra.js',
      'src/lib/space/descentAir.js',
      'src/lib/space/hash64.js',
      'src/lib/space/planetIds.js',
      'src/lib/space/variety.js',
      'src/lib/space/worldProfile.js',
      'src/lib/space/worldTables.js',
    ]);
  });
});

describe('the flight’s world, for the page that makes it behind the dive', () => {
  it('is the module and the props the flight’s own page would give it', async () => {
    const link = createFlightLink({});
    const of = PLANETS.find((o) => link.landable(o));
    const { to, state } = link.route(of, { dir: [0, 0, 1], track: [1, 0, 0], arrival: 'smooth' });
    const made = await link.world(to, state, { reduced: false });
    expect(made.module.id).toBe('flight');
    expect(made.props).toMatchObject({ from: 'universe', arrival: 'smooth', reduced: false, cover: state.cover, capital: null });
    expect(made.props.spec.id).toBe(state.row.id);
    expect(made.props.landing).toBeTruthy();
    const { flightRoute } = await import('../flight/planets');
    const [path, query] = to.split('?');
    const page = flightRoute(decodeURIComponent(path.slice('/fly/'.length)), { search: `?${query}`, state: { row: state.row } });
    expect(made.props.spec).toEqual(page.spec);
    expect(made.props.landing).toEqual(page.landing);
    for (const capital of ['hover', 'setdown']) {
      const entry = await link.world(to, { ...state, capital });
      expect(entry.props).toMatchObject({ arrival: 'smooth', capital });
    }
  }, 30000);

  it('comes down through the same Astra air the ground is made from', async () => {
    const link = createFlightLink({});
    const of = PLANETS.find((o) => link.landable(o));
    const { to, state } = link.route(of, { dir: [0, 0, 1], track: [1, 0, 0], arrival: 'smooth' });
    const made = await link.world(to, state, { reduced: false });
    // (one profile: the dive's burn, deck and gusts are read off what the flight's sky, weather and
    // plates are built on)
    expect(made.props.spec.astra).toEqual(astraOf(state.row));
    expect(link.air(of)).toEqual(descentAir(made.props.spec.astra, { cloud: link.air(of).airless ? undefined : link.cover(of) }));
  }, 30000);

  it('gives nothing for a route it cannot read', async () => {
    const link = createFlightLink({});
    expect(await link.world('/hogwarts', null)).toBeNull();
    expect(await link.world(null, null)).toBeNull();
    expect(await link.world('/fly/nowhere-at-all', null)).toBeNull();
  }, 30000);
});

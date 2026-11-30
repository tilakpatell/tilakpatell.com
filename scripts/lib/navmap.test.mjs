import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseSpaceId, sectorAt, sectorKey } from '../../src/lib/space/address.js';
import { sectorStop, systemStop, toSystem } from './navmap.mjs';

// A page as toSystem sees one: the scene's debug hooks over a little world.
// The ship's sector loads a few polls after the ship gets there (lane 2), and
// lane 3's resolver answers only for a loaded sector. What a page.evaluate
// hands back goes through JSON, so a bigint in it throws, as it can't cross.
function fakePage({ loaded = [], systems = {}, after = 2, never = false } = {}) {
  const world = { ship: { x: 0, y: 0, z: 0, heading: 1, pitch: 0.2, speed: 3 }, loaded: new Set(loaded), teleports: [], since: 0 };
  const here = () => sectorKey(...sectorAt(world.ship.x, world.ship.y, world.ship.z));
  const win = {
    __universe: () => ({ ship: { ...world.ship } }),
    __universeDebug: {
      teleport: (x, y, z, heading, pitch) => {
        world.ship = { ...world.ship, x, y, z, heading, pitch, speed: 0 };
        world.teleports.push([x, y, z, heading, pitch]);
        world.since = 0;
      },
      expanse: { sectors: () => new Map([...world.loaded].map((k) => [k, { id: k }])) },
      places: {
        resolve: (id) => {
          const s = systems[id];
          return s && !never && world.loaded.has(parseSpaceId(id).key) ? { ...s, src: { row: { reach: s.span, seed: 7n } } } : null;
        },
      },
    },
  };
  const tick = () => {
    if (++world.since >= after) world.loaded.add(here());
  };
  const page = {
    evaluate: async (fn, arg) => {
      vi.stubGlobal('window', win);
      const r = await fn(arg);
      return r === undefined ? undefined : JSON.parse(JSON.stringify(r));
    },
    waitForFunction: async (fn, arg) => {
      vi.stubGlobal('window', win);
      for (let i = 0; i < 40; i++) {
        if (fn(arg)) return { jsonValue: async () => true };
        tick();
      }
      throw new Error('Timeout 60000ms exceeded.');
    },
  };
  return { page, world };
}

const VEGA = { id: 'E:9,0:0', name: 'Vega', at: [1080500, 200, -300], reach: 60, span: 4000 };

afterEach(() => vi.unstubAllGlobals());

describe('sectorStop and systemStop', () => {
  it('stops a quarter of a sector up from the middle of the id’s sector', () => {
    expect(sectorStop('E:9,0:0')).toEqual({ key: 'E:9,0', at: [1080000, 30000, 0] });
    expect(sectorStop('E:2,-1,1:3')).toEqual({ key: 'E:2,-1,1', at: [240000, 150000, -120000] });
    expect(sectorStop('nowhere')).toBeNull();
  });
  it('parks outside a system’s zone on +z, or half its span in', () => {
    expect(systemStop(VEGA)).toEqual([1080500, 200, 5200]);
    expect(systemStop(VEGA, { inside: true })).toEqual([1080500, 200, 1700]);
  });
});

describe('toSystem', () => {
  it('goes to the sector first when it isn’t loaded, then parks outside the system, facing the star', async () => {
    const { page, world } = fakePage({ loaded: ['E:0,0'], systems: { [VEGA.id]: VEGA } });
    await expect(toSystem(page, 'E:9,0:0')).resolves.toEqual(VEGA);
    expect(world.teleports).toEqual([
      [1080000, 30000, 0, 0, 0],
      [1080500, 200, 5200, 0, 0],
    ]);
    expect(world.ship).toMatchObject({ x: 1080500, y: 200, z: 5200, heading: 0, pitch: 0, speed: 0 });
  });
  it('goes straight to the system when its sector is round the ship already', async () => {
    const sys = { ...VEGA, id: 'E:1,0:0', at: [120400, 0, 900] };
    const { page, world } = fakePage({ loaded: ['E:0,0', 'E:1,0'], systems: { [sys.id]: sys } });
    await expect(toSystem(page, 'E:1,0:0')).resolves.toEqual(sys);
    expect(world.teleports).toEqual([[120400, 0, 6400, 0, 0]]); // (900 + 4000 + 1500)
  });
  it('with inside, parks in the system’s zone, where its holder is the system’s', async () => {
    const { page, world } = fakePage({ systems: { [VEGA.id]: VEGA } });
    await toSystem(page, 'E:9,0:0', { inside: true });
    expect(world.teleports.at(-1)).toEqual([1080500, 200, 1700, 0, 0]);
  });
  it('throws on an id that names no place, and when the system never comes', async () => {
    await expect(toSystem(fakePage().page, 'Vega')).rejects.toThrow(/not a place/);
    const { page, world } = fakePage({ systems: { [VEGA.id]: VEGA }, never: true });
    await expect(toSystem(page, 'E:9,0:0')).rejects.toThrow(/Timeout/);
    expect(world.teleports).toHaveLength(1); // (to the sector, and no further)
  });
  // (it parks by a system's span: a sector's id waited out its 60 s, and a body's or a wonder's parked at NaN)
  it('throws at once on an id that names no system: a sector, a planet, a moon or a wonder', async () => {
    for (const id of ['E:9,0', 'E:9,0:0:1', 'E:9,0:0:1:2', 'E:9,0:w3']) {
      const { page, world } = fakePage({ systems: { [id]: VEGA } });
      await expect(toSystem(page, id), id).rejects.toThrow(/not a (place|system)/);
      expect(world.teleports, id).toEqual([]);
    }
  });
});

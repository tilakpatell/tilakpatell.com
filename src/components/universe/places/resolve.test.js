import { describe, expect, it } from 'vitest';
import { ARRIVAL_GIANT, UNIVERSE, fullSector, gargantuanKeeps, gargantuanSectors, moonAt, orbitAt, thingRow, universeOf } from '../../expanse/shared/gen';
import { addBodies } from '../../expanse/gen/systems';
import { SHIP, clearOf, clearPark } from '../ship';
import { ARRIVAL_ID } from '../arrival/parks';
import { FURTHEST, atTime, canonicalPlace, isPlaceId } from './ids';
import { parkPlace } from './park';
import { lookupOf, resolvePlace, sectorSolids } from './resolve';
import { wellOf } from '../maw';

const s = fullSector(UNIVERSE, 1, 0, 0);
const sys = s.systems[0];
const p = sys.planets[0];
const withMoons = s.systems.flatMap((x) => x.planets).find((q) => q.moonList.length);
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('the resolver', () => {
  it('reads every spelling of a generated id as one place, in the generator’s form', () => {
    expect(canonicalPlace('e:1,0:3:2')).toBe('E:1,0:3:2');
    expect(canonicalPlace('E:1,0,0:3:2')).toBe('E:1,0:3:2');
    expect(canonicalPlace('e:1,0,2:w64')).toBe('E:1,0,2:w64');
    expect(canonicalPlace('e:1,0,0:0:1')).toBe('E:1,0:0:1'); // (a link, /universe/e:1,0,0:0:1)
    for (const bad of ['marvel', 'beacon:E:1,0:n', 'E:1,0:x', '', null, 42, '__proto__']) {
      expect(canonicalPlace(bad), String(bad)).toBeNull();
      expect(isPlaceId(bad), String(bad)).toBe(false);
    }
  });
  it('makes a system, a planet on its orbit, a moon, a station and a thing into destinations', () => {
    expect(resolvePlace('e:1,0:0', { t: 0 })).toMatchObject({ id: sys.id, generated: true, place: 'system', kind: 'star', name: sys.name, at: sys.at, moving: false, sector: 'main', key: 'E:1,0', cube: [1, 0, 0], to: null });
    expect(resolvePlace(p.id, { t: 1000 })).toMatchObject({ place: 'planet', kind: 'world', at: orbitAt(p, 1000), t: 1000, moving: true, system: sys.id });
    expect(resolvePlace('e:1,0,0:0:1', { t: 0 })).toMatchObject({ id: 'E:1,0:0:1', place: 'planet', name: sys.planets[1].name });
    const m = withMoons.moonList[0];
    expect(resolvePlace(m.id, { t: 50 }).at).toEqual(moonAt(m, withMoons, 50));
    expect(resolvePlace(s.stations[0].id, { t: 0 })).toMatchObject({ place: 'station', kind: 'station', dock: true, at: s.stations[0].at });
    const thing = thingRow(s, 0);
    expect(resolvePlace(thing.id, { t: 0 })).toMatchObject({ place: 'thing', name: thing.name, at: thing.at });
  });
  it('parks an old link by the planet or moon the slot now reaches', () => {
    const opts = { sectors: [s], t: 4321, build: false };
    for (const [alias, id, place] of [['E:1,0:0:4:0', 'E:1,0:0:0', 'planet'], ['E:1,0:2:5:4', 'E:1,0:2:0:0', 'moon']]) {
      const target = resolvePlace(id, opts);
      const old = resolvePlace(alias, opts);
      expect(old).toMatchObject({ id, place, at: target.at });
      expect(atTime(old, 5678)).toEqual(atTime(target, 5678));
      expect(lookupOf(opts).park(alias, [0, 0])).toEqual(parkPlace(target, [0, 0], opts.t));
    }
  });
  it('is nothing for what isn’t there, and never throws', () => {
    expect(s.stations.some((st) => st.i === 3)).toBe(false); // (so w10003 is a system with no station)
    for (const id of [`E:1,0:${s.systems.length}`, `${sys.id}:7`, `${p.id}:9`, 'E:1,0:0:99', 'E:1,0:w60', 'E:1,0:w9999', 'E:1,0:w10003', 'nonsense', undefined]) {
      expect(resolvePlace(id, { t: 0 }), String(id)).toBeNull();
    }
  });
  it('is nothing, at once, for a sector further off than the generator can lay out', () => {
    // (past about 4.5e14 sectors the generator's grid cells pass 2^53, and its loop over them never ends)
    for (const id of ['E:500000000000000,0:0', 'E:1,0,500000000000000:0', 'E:9007199254740991,0:0']) {
      expect(resolvePlace(id, { t: 0 }), id).toBeNull();
      expect(lookupOf({ t: 0 }).park(id, [0, 0]), id).toBeNull();
    }
    const furthest = [fullSector(UNIVERSE, FURTHEST, 0, 0, { things: false })]; // (no lattice, as the 2D sector: it costs most to make)
    expect(resolvePlace(`E:${FURTHEST},0:0`, { t: 0, sectors: furthest, build: false })).toMatchObject({ id: `E:${FURTHEST},0:0`, place: 'system', cube: [FURTHEST, 0, 0] });
  });
  it('is nothing, not a throw, in a sector that hasn’t its lattice, wonders or moons yet', () => {
    // (lane 2's shapes: the 2D sector the Expanse holds before its one space,
    // and a worker's sector before withMoons)
    const bare = { ...s, things: undefined, extras: undefined, stations: undefined, wonders: undefined };
    const moonless = { ...s, systems: s.systems.map((x) => ({ ...x, planets: x.planets.map((q) => ({ ...q, moonList: undefined })) })) };
    const thing = thingRow(s, 0).id;
    for (const id of [thing, 'E:1,0:w0', s.stations[0].id]) expect(resolvePlace(id, { t: 0, sectors: [bare], build: false }), id).toBeNull();
    expect(resolvePlace(withMoons.moonList[0].id, { t: 0, sectors: [moonless], build: false })).toBeNull();
    expect(resolvePlace(sys.id, { t: 0, sectors: [{ id: 'E:1,0' }], build: false })).toBeNull();
    expect(resolvePlace(withMoons.id, { t: 0, sectors: [moonless], build: false })).toMatchObject({ id: withMoons.id, place: 'planet' });
  });
  it('looks in the sectors it is given before making one, and makes none when told not to', () => {
    const doctored = { ...s, systems: s.systems.map((x, i) => (i === 0 ? { ...x, name: 'Testing' } : x)) };
    expect(resolvePlace('E:1,0:0', { t: 0, sectors: new Map([['E:1,0', doctored]]) }).name).toBe('Testing');
    expect(resolvePlace('E:1,0:0', { t: 0, sectors: new Map(), build: false })).toBeNull();
    expect(resolvePlace('E:1,0:0', { t: 0, sectors: new Map([['E:1,0', doctored]]), build: false }).name).toBe('Testing');
    // (by the sector's own id, whatever the Map calls it: lane 2's chunk grid keys its cells 'cx,cy,cz')
    expect(resolvePlace('E:1,0:0', { t: 0, sectors: new Map([['1,0,0', doctored]]), build: false }).name).toBe('Testing');
    expect(resolvePlace('E:1,0:0', { t: 0, sectors: [doctored], build: false }).name).toBe('Testing');
    expect(lookupOf({ t: 0 }).place('e:1,0:0')).toMatchObject({ id: sys.id, name: sys.name });
    expect(lookupOf({ t: 0, sectors: new Map(), build: false }).place('E:1,0:0')).toBeNull();
  });
  it('lends a lookup that parks too, in the shape nav.js takes', () => {
    expect(lookupOf({ t: 0 }).park('e:1,0:0', [0, 0])).toEqual(parkPlace(resolvePlace(sys.id, { t: 0 }), [0, 0], 0));
    expect(lookupOf({ t: 0, sectors: new Map(), build: false }).park('E:1,0:0', [0, 0])).toBeNull();
    expect(lookupOf({ t: 0 }).park('nonsense', [0, 0])).toBeNull();
  });
  it('hands a place its sector’s gargantuan’s solid parts, and parks every place of main’s by Tempest where a trip there stops', () => {
    // (main is live, and seven of its places in the shared core are in or by the arrival's giant, lane 4c's Tempest:
    // kept, as live links name them. A link starts at the place's park, and a trip stops where the autopilot's
    // clearPark leaves its stop, out of the ring round each part it steers by (clearOf its radius, at the stop's
    // height): the scene hands it the giant's. So every park, from any way in, is one clearPark leaves be)
    const core = addBodies(fullSector(UNIVERSE, 0, 0, 0));
    const solids = gargantuanKeeps(ARRIVAL_GIANT);
    const ids = [...core.systems.flatMap((x) => [x.id, ...x.planets.flatMap((q) => [q.id, ...q.moonList.map((m) => m.id)])]), ...core.stations.map((st) => st.id), ...Object.values(core.extras).flatMap((rows) => rows.map((e) => e.id))];
    for (let i = 0; i < core.things.count; i++) ids.push(thingRow(core, i).id);
    expect(ids.length).toBeGreaterThan(9000); // (every place main makes there, and Tempest)
    const inSolid = (k) => solids.some((o) => len([k.x, k.y, k.z], o.at) < o.r + SHIP.radius);
    // (from home, from the arrival's side, from the far side of the giant, and from either flank)
    const froms = [[0, 0], [-37529, -19635], [-100000, -20000], [-50000, 100000], [-50000, -100000]];
    const pushed = new Set();
    const moved = [];
    const off = [];
    for (const id of ids) {
      const d = resolvePlace(id, { t: 0, sectors: [core], build: false });
      for (const from of froms) {
        const park = parkPlace(d, from, 0);
        expect(inSolid(park), id).toBe(false);
        const stop = clearPark(park, d.solids);
        if (len([stop.x, stop.y, stop.z], [park.x, park.y, park.z]) > 1e-6) moved.push(`${id} from ${from}`);
        const plain = parkPlace({ ...d, solids: [] }, from, 0);
        if (len([park.x, park.y, park.z], [plain.x, plain.y, plain.z]) === 0) continue;
        pushed.add(id);
        // (level with it, out from the giant's middle through it as seen from above, a unit past where the autopilot
        // leaves a stop; Tempest's own the way in it was, as its middle is the giant's)
        const [o] = solids;
        const thru = id === ARRIVAL_ID ? [plain.x, plain.z] : [d.at[0], d.at[2]];
        const u = Math.hypot(thru[0] - o.at[0], thru[1] - o.at[2]);
        const wide = Math.sqrt(clearOf(o.r) ** 2 - (plain.y - o.at[1]) ** 2) + 1;
        const want = [o.at[0] + ((thru[0] - o.at[0]) / u) * wide, plain.y, o.at[2] + ((thru[1] - o.at[2]) / u) * wide];
        if (len([park.x, park.y, park.z], want) > 1e-6) off.push(`${id} from ${from}`);
      }
    }
    // (none a trip stops short of, or past; and each moved one where it should be)
    expect(moved).toEqual([]);
    expect(off).toEqual([]);
    // (three rocks and an ice in the giant's solid part, two ices in the ring round it, and Tempest: no change
    // may add to them unseen)
    expect([...pushed].sort()).toEqual(['E:0,0:w2644', 'E:0,0:w2645', 'E:0,0:w2646', 'E:0,0:w2665', 'E:0,0:w3045', 'E:0,0:w3046', ARRIVAL_ID]);
    expect(resolvePlace('E:0,0:w2645', { t: 0, sectors: [core], build: false }).solids).toEqual(solids);
    // (a sector with a generated one hands its parts; one with none, none)
    const [c] = gargantuanSectors(UNIVERSE, [0, 0, 0]);
    const g = fullSector(UNIVERSE, ...c, { lattice: false }).extras.gargantuan[0];
    expect(resolvePlace(g.id, { t: 0 }).solids).toEqual(gargantuanKeeps(g));
    expect(s.extras.gargantuan).toEqual([]);
    expect(resolvePlace(sys.id, { t: 0 }).solids).toEqual([]);
  }, 120000);
  it('keeps every park in a black hole’s sector out past its point of no return, the hole’s own left where it was', () => {
    // (-2,7,3 holds a rock three bodies from its black hole's middle: inside the 4.65 that is the fall)
    const sector = fullSector(UNIVERSE, -2, 7, 3);
    const hole = sector.extras.gargantuan[0];
    expect(hole.kind).toBe('hole');
    const well = wellOf({ id: hole.id, at: hole.at, r: hole.body, axis: hole.axis });
    expect(sectorSolids(sector)).toContainEqual({ at: hole.at, r: well.capture });
    const off = (p) => Math.hypot(p.x - hole.at[0], p.y - hole.at[1], p.z - hole.at[2]);
    let inside = 0;
    for (let i = 0; i < sector.things.count; i++) {
      const row = thingRow(sector, i);
      const d = Math.hypot(row.at[0] - hole.at[0], row.at[1] - hole.at[1], row.at[2] - hole.at[2]);
      if (d > well.reach) continue;
      if (d < well.capture) inside++;
      const dest = resolvePlace(row.id, { t: 0, sectors: [sector], build: false });
      for (const from of [[hole.at[0] + 50000, hole.at[2]], [hole.at[0], hole.at[2] - 50000], [row.at[0] - 9000, row.at[2] + 9000]]) expect(off(parkPlace(dest, from, 0)), row.id).toBeGreaterThan(well.capture);
    }
    expect(inside).toBeGreaterThan(0);
    const own = resolvePlace(hole.id, { t: 0, sectors: [sector], build: false });
    expect(off(parkPlace(own, [hole.at[0] + 50000, hole.at[2]], 0))).toBeCloseTo(1.2 * hole.size + 16, 6);
  });
  it('resolves in the universe it’s given', () => {
    expect(resolvePlace('E:1,0:0', { t: 0, universe: universeOf('marble') }).name).not.toBe(sys.name);
  });
  it('says where a place is at any time, and reads the shared clock by default', () => {
    const d = resolvePlace(p.id, { t: 0 });
    expect(atTime(d, 9e8)).toEqual(orbitAt(p, 9e8));
    expect(atTime(resolvePlace(sys.id, { t: 0 }), 9e8)).toEqual(sys.at);
    expect(Math.abs(resolvePlace(sys.id).t - Date.now() / 1000)).toBeLessThan(5);
  });
  it('moves a thing by the mover it carries, and a thing with none stays put', () => {
    const thing = resolvePlace(thingRow(s, 0).id, { t: 0 });
    expect([thing.move, thing.moving]).toEqual([null, false]);
    const comet = { ...thing, move: (row, t) => [row.at[0] + t, row.at[1], row.at[2]] }; // (as a lane 4a card's would ride)
    expect(atTime(comet, 10)).toEqual([thing.src.row.at[0] + 10, thing.src.row.at[1], thing.src.row.at[2]]);
    expect(atTime(thing, 10)).toEqual(thing.src.row.at);
  });
});

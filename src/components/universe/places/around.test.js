import { describe, expect, it } from 'vitest';
import { PARK_GAP } from '../ship';
import { KINDS, THING_KINDS, UNIVERSE, companionAt, companionsOf, fullSector, lookOf, moonAt, orbitAt, thingRow } from '../../expanse/shared/gen';
import { placeReach } from './cards';
import { resolvePlace } from './resolve';
import { parkDistance, parkPlace } from './park';
import { AROUND, aimStars, hereZone, orbitingPlace, placesAround } from './around';
import { pickPlace } from './pick';
import { addBodies } from '../../expanse/gen/systems';

// (a lattice thing's reach: 1.2 × what's drawn and solid, a lone rock's or an ice shard's the catalogue's body × its size)
const reachOf = (kind, size) => 1.2 * size * (kind === 'rock' || kind === 'ice' ? KINDS[kind].body : 1);

const sectors = new Map([[1, 0, 0], [2, 0, 0], [1, 1, 0]].map(([x, y, z]) => fullSector(UNIVERSE, x, y, z)).map((s) => [s.id, s]));
const s = sectors.get('E:1,0');
const one = new Map([['E:1,0', s]]);
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const xyz = (k) => [k.x, k.y, k.z];
const still = (k) => ({ x: k.x, y: k.y, z: k.z, speed: 0 });
const all = { ...AROUND, max: Infinity };

describe('what’s round the ship', () => {
  it('lists every star within the far plane, nearest first, and stops at its cap', () => {
    const cam = [s.systems[5].at[0] + s.systems[5].reach + 500, s.systems[5].at[1], s.systems[5].at[2]]; // (in system 5's span + inside)
    const rows = placesAround(sectors, cam, 0, all);
    const want = [...sectors.values()].flatMap((x) => x.systems).filter((x) => len(x.at, cam) - x.star.size * 2 <= AROUND.far).map((x) => x.id);
    expect(rows.filter((r) => r.place === 'system').map((r) => r.id).sort()).toEqual(want.sort());
    for (let i = 1; i < rows.length; i++) expect(rows[i].dist).toBeGreaterThanOrEqual(rows[i - 1].dist);
    // (the cap keeps the nearest by distance from the middle, as the disc layer does; every body of a
    // system the camera is in, which near.js builds and the disc layer gives way to, rides outside it)
    const home = (r) => (r.place === 'system' ? r.src.row : r.src.system);
    const inside = (r) => Boolean(home(r)) && len(home(r).at, cam) <= home(r).reach + AROUND.inside;
    const mid = (r) => len(r.at, cam);
    expect(rows.some(inside)).toBe(true);
    const capped = placesAround(sectors, cam, 0, { ...AROUND, max: 10 });
    expect(capped.filter(inside).map((r) => r.id).sort()).toEqual(rows.filter(inside).map((r) => r.id).sort());
    // (a list row the disc layer draws no disc for, lane 4a's field, rides outside the cap too:
    // the test below says so; here the cap is the rest)
    const disc = (r) => r.place !== 'extra' || lookOf(r.src.row.kind).disc > 0;
    expect(capped.filter((r) => !disc(r)).map((r) => r.id).sort()).toEqual(rows.filter((r) => !disc(r)).map((r) => r.id).sort());
    const rest = rows.filter((r) => !inside(r) && disc(r)).sort((a, b) => mid(a) - mid(b));
    expect(capped.filter((r) => !inside(r) && disc(r)).map((r) => r.id).sort()).toEqual(rest.slice(0, 10).map((r) => r.id).sort());
  });
  it('puts planets and moons where their orbits have them, as discs from far off, and the station and the parks only once near the system', () => {
    const sys = s.systems.find((x) => s.stations.some((st) => st.i === x.i) && x.planets.some((p) => p.moonList.length));
    const p = sys.planets.find((q) => q.moonList.length);
    const inside = placesAround(sectors, [sys.at[0] + sys.reach * 0.5, sys.at[1], sys.at[2]], 777, all);
    expect(inside.find((r) => r.id === p.id)).toMatchObject({ at: orbitAt(p, 777), park: parkDistance(resolvePlace(p.id, { t: 777 })) });
    expect(inside.find((r) => r.id === p.moonList[0].id).at).toEqual(moonAt(p.moonList[0], p, 777));
    expect(inside.some((r) => r.place === 'station' && r.src.row.i === sys.i)).toBe(true);
    const outside = placesAround(sectors, [sys.at[0] + sys.reach + AROUND.inside + 5000, sys.at[1], sys.at[2]], 777, all);
    expect(outside.find((r) => r.id === p.id).park).toBeNull();
    expect(outside.find((r) => r.id === sys.id).park).toBe(parkDistance(resolvePlace(sys.id, { t: 777 })));
    // (discs.js draws a moon as a disc wherever its system's are, so out here it has a row, with no park)
    expect(outside.find((r) => r.id === p.moonList[0].id)).toMatchObject({ place: 'moon', at: moonAt(p.moonList[0], p, 777), park: null });
    expect(outside.some((r) => r.place === 'station' && r.src.row.i === sys.i)).toBe(false);
    // (a planet and its moon 30,000 off are discs on screen, so they have rows too)
    const far = placesAround(sectors, [sys.at[0] + 30000, sys.at[1], sys.at[2]], 777, all);
    expect(far.find((r) => r.id === p.id)).toMatchObject({ at: orbitAt(p, 777), park: null });
    expect(far.some((r) => r.id === p.moonList[0].id)).toBe(true);
  });
  it('lists every lattice thing out to the far plane, as lane 2 draws them, and none past it', () => {
    const row = thingRow(s, 40);
    for (const off of [5000, 30000]) {
      const got = placesAround(sectors, [row.at[0] + off, row.at[1], row.at[2]], 0, all).find((r) => r.id === row.id);
      expect(got, String(off)).toMatchObject({ place: 'thing', name: row.name, at: row.at, move: null });
    }
    // (today's lattice kinds are all solid, so a thing's reach is 1.2 × its drawn size: a lone rock's or an ice shard's twice its size)
    expect(placesAround(sectors, [row.at[0] + AROUND.far + reachOf(row.kind, row.size) + 1, row.at[1], row.at[2]], 0, all).some((r) => r.id === row.id)).toBe(false);
    // (every one within the far plane of a point, counted straight from the sectors' own arrays)
    const cam = [s.origin[0] + 7000, s.origin[1] + 3000, s.origin[2] - 2000];
    const want = [];
    for (const x of sectors.values()) {
      for (let i = 0; i < x.things.count; i++) {
        const at = [0, 1, 2].map((k) => x.origin[k] + x.things.at[3 * i + k]);
        if (len(at, cam) - reachOf(THING_KINDS[x.things.kind[i]].kind, x.things.size[i]) <= AROUND.far) want.push(thingRow(x, i).id);
      }
    }
    expect(want.length).toBeGreaterThan(1000);
    expect(placesAround(sectors, cam, 0, all).filter((r) => r.place === 'thing').map((r) => r.id).sort()).toEqual(want.sort());
  });
  it('says which station the ship is at, and gives it back to the system once it has clearly left', () => {
    const st = s.stations[0];
    const rows = placesAround(sectors, st.at, 0, all);
    const row = rows.find((r) => r.id === st.id);
    const sys = rows.find((r) => r.id === st.system);
    expect(hereZone(row)).toEqual({ in: row.reach + PARK_GAP.near + PARK_GAP.in, out: row.reach + PARK_GAP.near + PARK_GAP.out });
    const at = (d) => ({ x: st.at[0] + d, y: st.at[1], z: st.at[2], speed: 0 });
    // (the system, where its own zone holds you: every station of E:1,0 sits inside its system's)
    const sysOr = (d) => (len(xyz(at(d)), sys.at) < hereZone(sys).in ? sys.id : null);
    expect(orbitingPlace(at(row.reach + PARK_GAP.near), null, rows)).toBe(st.id);
    expect(orbitingPlace(at(row.reach + PARK_GAP.near + PARK_GAP.out - 1), st.id, rows)).toBe(st.id);
    const gone = row.reach + PARK_GAP.near + PARK_GAP.out + 1;
    expect(orbitingPlace(at(gone), st.id, rows)).not.toBe(st.id);
    expect(orbitingPlace(at(gone), st.id, rows)).toBe(sysOr(gone));
    expect(orbitingPlace(at(row.reach + PARK_GAP.near + PARK_GAP.in + 1), null, rows)).toBe(sysOr(row.reach + PARK_GAP.near + PARK_GAP.in + 1));
  });
  it('counts a ship parked at any station as there, and inside its system’s zone', () => {
    for (const x of s.stations) {
      const park = parkPlace(resolvePlace(x.id, { t: 0 }), [x.at[0], x.at[2] + 1000], 0);
      const near = placesAround(sectors, x.at, 0, all);
      const home = near.find((r) => r.id === x.system);
      expect(orbitingPlace(still(park), null, near), x.id).toBe(x.id);
      expect(len(xyz(park), home.at), x.id).toBeLessThan(hereZone(home).in);
    }
  });
  it('counts a ship parked at a system as there', () => {
    for (const sys of s.systems.slice(0, 60)) {
      const park = parkPlace(resolvePlace(sys.id, { t: 0 }), [sys.at[0] + 9000, sys.at[2]], 0);
      expect(orbitingPlace(still(park), null, placesAround(one, xyz(park), 0, all)), sys.id).toBe(sys.id);
    }
  });
  it('counts a ship parked at a planet, even one that parks past its moons, as there', () => {
    const planets = s.systems.flatMap((x) => x.planets);
    const dests = new Map(planets.map((p) => [p.id, resolvePlace(p.id, { t: 0 })])); // (each planet resolved once)
    const past = planets.filter((p) => {
      const d = dests.get(p.id);
      return parkDistance(d) > d.reach + PARK_GAP.near + 1e-9;
    });
    expect(past.length).toBeGreaterThan(0);
    // (with the planet preferred, only its own row can answer, and a planet's
    // row has a park only near its system, where no cap drops it: so the
    // scene's default cap gives the same answer as none, from far fewer rows)
    for (const p of [...s.systems.slice(0, 60).flatMap((x) => x.planets), ...past]) {
      const d = dests.get(p.id);
      const park = parkPlace(d, [d.at[0] + 5000, d.at[2]], 0);
      expect(orbitingPlace(still(park), null, placesAround(one, xyz(park), 0, AROUND), p.id), p.id).toBe(p.id);
    }
  });
  it('keeps a parked ship at its planet as a moon goes by, and gives it to the moon when it flies in', () => {
    const planet = { id: 'P', place: 'planet', at: [0, 0, 0], reach: 100, park: 104 };
    const moon = { id: 'M', place: 'moon', at: [104, 10, 0], reach: 19, park: 23 };
    const ship = (speed) => ({ x: 104, y: 0.3, z: 0, speed });
    expect(orbitingPlace(ship(0), 'P', [planet, moon])).toBe('P');
    expect(orbitingPlace(ship(AROUND.underWay), 'P', [planet, moon])).toBe('M');
    expect(orbitingPlace(ship(0), null, [planet, moon], 'P')).toBe('P');
    expect(orbitingPlace(ship(0), null, [planet, moon])).toBe('M');
    expect(orbitingPlace(ship(0), 'P', [planet, { ...moon, park: null }])).toBe('P');
  });
  it('names the stars to aim at, nearest first, each by its card’s reach, as generated', () => {
    const cam = s.systems[0].at;
    const stars = aimStars(sectors, cam, { max: 50 });
    expect(stars).toHaveLength(50);
    for (let i = 1; i < 50; i++) expect(len(stars[i].at, cam)).toBeGreaterThanOrEqual(len(stars[i - 1].at, cam));
    expect(stars[0]).toEqual({ id: s.systems[0].id, at: s.systems[0].at, reach: placeReach('system', s.systems[0]), gen: true, color: s.systems[0].star.color });
    expect(stars[0].color).toMatch(/^#[0-9a-f]{6}$/i);
    // (a system's row kept with it from call to call, the list a new one; from elsewhere, the same rows in another order)
    const again = aimStars(sectors, cam, { max: 50 });
    expect(again).not.toBe(stars);
    again.forEach((row, i) => expect(row).toBe(stars[i]));
    const there = aimStars(sectors, s.systems[1].at, { max: 50 });
    expect(there.find((r) => r.id === s.systems[0].id) ?? stars[0]).toBe(stars[0]);
  });
});

describe('a row round the ship, against its card', () => {
  it('is the place the resolver finds for its id, at the same time, by the same look', () => {
    const sys = s.systems.find((x) => s.stations.some((st) => st.i === x.i) && x.planets.some((p) => p.moonList.length));
    const rows = [
      ...placesAround(sectors, [sys.at[0] + sys.reach * 0.5, sys.at[1], sys.at[2]], 777, all),
      ...placesAround(sectors, [sys.at[0] + 30000, sys.at[1], sys.at[2]], 777, all),
    ];
    const by = (place) => rows.filter((r) => r.place === place);
    for (const place of ['system', 'planet', 'moon', 'station', 'thing']) expect(by(place).length, place).toBeGreaterThan(0);
    // (a sample of each, and every station and moon: a whole card is the slow way to read a row)
    const sample = [...by('system').slice(0, 30), ...by('planet').slice(0, 40), ...by('moon'), ...by('station'), ...by('thing').slice(0, 40), ...by('wonder')];
    for (const r of sample) {
      const d = resolvePlace(r.id, { t: 777, sectors });
      expect(d, r.id).not.toBeNull();
      const look = ({ id, place, kind, name, at, r: size, reach, deep, color, move }) => ({ id, place, kind, name, at, r: size, reach, deep, color, move });
      expect(look(r), r.id).toEqual(look(d));
      expect(r.dist, r.id).toBeGreaterThanOrEqual(0);
      expect(r.src.row, r.id).toEqual(d.src.row);
    }
  });
});

describe('a row that draws no disc', () => {
  // (lane 4a's: a field, a cloud or a gargantuan is drawn by no disc, so it takes no place in the cap)
  const dart = (seed) => {
    let x = seed;
    return () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296);
  };
  const rowsIn = (s, kind, k, rng, size) => Array.from({ length: k }, () => ({ kind, name: kind, size, at: s.origin.map((o) => o + (rng() * 2 - 1) * 50000) }));
  const make = (withClouds) =>
    new Map(
      [[1, 0, 0], [2, 0, 0], [1, 1, 0]].map(([x, y, z]) => {
        const lists = [
          ...(withClouds ? [{ list: 'clouds', base: 3, max: 60, make: (ctx) => rowsIn(ctx, 'nebula', 60, dart(ctx.sx * 7 + ctx.sy * 3 + 1), 1500) }] : []),
          { list: 'lamps', base: 20000, max: 9999, make: (ctx) => [...rowsIn(ctx, 'beacon', 40, dart(ctx.sx * 5 + ctx.sy + 2), 20), ...rowsIn(ctx, 'outpost', 40, dart(ctx.sx * 11 + ctx.sy + 3), 80)] },
        ];
        const s = fullSector(UNIVERSE, x, y, z, { extras: lists });
        return [s.id, s];
      }),
    );
  const clouded = make(true);
  const plain = make(false);
  const s1 = clouded.get('E:1,0');
  const cam = [s1.origin[0] + 7000, s1.origin[1] + 3000, s1.origin[2] - 2000];
  const near = (r) => r.park != null && r.place !== 'thing' && r.place !== 'extra' && r.place !== 'wonder';
  it('is listed outside the cap, and the cap holds what it held without it', () => {
    const a = placesAround(clouded, cam, 0, AROUND);
    const b = placesAround(plain, cam, 0, AROUND);
    const key = (r) => `${r.place}|${r.id}`;
    // (the same rows less the clouds, near ones and capped ones alike, and the cap full)
    const rest = a.filter((r) => r.src.row.kind !== 'nebula');
    expect(rest.map(key).sort()).toEqual(b.map(key).sort());
    expect(b.filter((r) => !near(r)).length).toBeGreaterThan(0);
    expect(b.length).toBeGreaterThanOrEqual(AROUND.max); // (the candidates outnumber the cap here)
    const clouds = [...clouded.values()].flatMap((x) => x.extras.clouds);
    const want = clouds.filter((c) => len(c.at, cam) <= AROUND.far).map((c) => c.id).sort();
    expect(want.length).toBeGreaterThan(0);
    expect(a.filter((r) => r.src.row.kind === 'nebula').map((r) => r.id).sort()).toEqual(want);
  });
});

describe('a system’s companions', () => {
  it('ride on its row, where they are, near or far, and take no row of their own', () => {
    const sys = s.systems.find((x) => companionsOf(x).length === 2);
    const plain = s.systems.find((x) => !companionsOf(x).length);
    for (const t of [0, 1000]) {
      for (const cam of [[sys.at[0] + sys.reach * 0.5, sys.at[1], sys.at[2]], [sys.at[0] + 30000, sys.at[1], sys.at[2]]]) {
        const rows = placesAround(sectors, cam, t, all);
        const row = rows.find((r) => r.id === sys.id);
        expect(row.also).toEqual(companionsOf(sys).map((c) => ({ at: companionAt(c, sys, t), reach: c.size })));
        expect(rows.find((r) => r.id === plain.id)?.also).toBeUndefined();
      }
    }
  });
});

describe('a gargantuan', () => {
  it('is listed and picked from 100,000 off, outside the cap', () => {
    const home = [];
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) home.push([x, y, z]);
    const gs = home.map((c) => fullSector(UNIVERSE, ...c, { lattice: false })).flatMap((x) => x.extras.gargantuan);
    expect(gs).toHaveLength(1);
    const g = gs[0];
    const dir = g.at.map((v) => -v / Math.hypot(...g.at));
    const cam = g.at.map((v, k) => v + dir[k] * 100000);
    const cube = (p) => p.map((v) => Math.floor(v / 120000 + 0.5));
    const keys = new Map();
    for (const c of [cube(cam), cube(g.at)])
      for (let x = -1; x <= 1; x++)
        for (let y = -1; y <= 1; y++)
          for (let z = -1; z <= 1; z++) {
            const k = [c[0] + x, c[1] + y, c[2] + z];
            if (!keys.has(String(k))) keys.set(String(k), k);
          }
    const near = new Map([...keys.values()].map((k) => fullSector(UNIVERSE, ...k)).map((x) => [x.id, x]));
    const rows = placesAround(near, cam, 0, AROUND);
    expect(rows.some((r) => r.id === g.id)).toBe(true);
    const capped = rows.filter((r) => !(r.place === 'extra' && lookOf(r.src.row.kind).disc === 0));
    expect(capped.length).toBe(AROUND.max);
    // (looking straight at it from cam: a projection along dir, as pick.test.js makes one)
    const project = (x, y, z, out) => {
      const v = [x - cam[0], y - cam[1], z - cam[2]];
      const depth = v[0] * -dir[0] + v[1] * -dir[1] + v[2] * -dir[2];
      const up = [0, 1, 0];
      const right = [-dir[2], 0, dir[0]].map((c) => c / Math.hypot(dir[0], dir[2]));
      const u = up.map((c, k) => c - (up[0] * -dir[0] + up[1] * -dir[1] + up[2] * -dir[2]) * -dir[k]);
      const ul = Math.hypot(...u);
      return Object.assign(out, { x: 640 + ((v[0] * right[0] + v[2] * right[2]) / depth) * 360, y: 360 - ((v[0] * u[0] + v[1] * u[1] + v[2] * u[2]) / ul / depth) * 360, z: depth });
    };
    // (a rock nearer in line covers it, as it should: picked among what isn't in front of it)
    const behind = rows.filter((r) => len(r.at, cam) >= 90000);
    expect(pickPlace(behind, project, 640, 360, { tanHalf: 1, height: 720 })).toBe(g.id);
  }, 20000); // (it makes the 27 sectors round the core whole: about 3 s here, 4.5 to 5.6 s on a slower CI runner, past Vitest's 5)
});

describe('a place by the arrival’s giant', () => {
  it('is where the ship is at its park, wherever the giant moved it', () => {
    // (lane 4c's Tempest moves the parks of seven of main's places out past the ring the autopilot keeps clear round it
    // (park.js). A trip there stops at that park and a link starts there, so the place is here at it: its zone goes
    // out with its park, and Tempest's own, whose park is out past it whichever way in, from its middle out to it)
    const core = addBodies(fullSector(UNIVERSE, 0, 0, 0));
    const near = new Map([[core.id, core]]);
    const ids = ['E:0,0:w2644', 'E:0,0:w2645', 'E:0,0:w2646', 'E:0,0:w2665', 'E:0,0:w3045', 'E:0,0:w3046', 'E:0,0:w4'];
    const missed = [];
    for (const id of ids) {
      const d = resolvePlace(id, { t: 0, sectors: near, build: false });
      for (const from of [[0, 0], [-37529, -19635], [-100000, -20000], [-50000, 100000]]) {
        const park = parkPlace(d, from, 0);
        const rows = placesAround(near, xyz(park), 0, AROUND);
        const at = orbitingPlace(still(park), null, rows);
        if (at !== id) missed.push(`${id} from ${from}: ${at}`);
        if (orbitingPlace(still(park), null, rows, id) !== id) missed.push(`${id} from ${from}, a trip's end`);
      }
    }
    expect(missed).toEqual([]);
  });
});

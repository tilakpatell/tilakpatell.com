import { describe, expect, it } from 'vitest';
import { sectorKey } from '../../../lib/space/address.js';
import { KINDS, THING_KINDS, UNIVERSE, bodiesAt, fullSector, gargantuanKeeps, orbitAt, rowSolids, thingRow } from '../../expanse/shared/gen';
import { bezier, clearance } from '../lanes';
import { DESTINATIONS } from '../nav';
import { headingTo, noseOf } from '../ship';
import { SMUGGLER, WAYLAY, bodiesOf, canWaylay, smugglerEnd, smugglerLane, waylayChance, waylayPark } from './fights';

const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const xyz = (p) => [p.x, p.y, p.z];
const seeded = (seed = 13) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const unit = (v) => {
  const l = Math.hypot(...v);
  return v.map((c) => c / l);
};
const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// a jump of `length` toward a park far from anything hand-made, its line along `dir`
const PARK = [5.2e6, 1800, 3.1e6];
const jumpOf = (length, dir = unit([0.6, 0.08, -0.8])) => {
  const park = { x: PARK[0], y: PARK[1], z: PARK[2], heading: 0 };
  const from = PARK.map((c, k) => c - dir[k] * length);
  return { park, from, back: dir.map((c) => -c) }; // (back: from the park toward where it came from)
};
// how far short of the park, and how far off the line from `from` to it
const shortOf = (p, park) => len(xyz(p), xyz(park));
const offLine = (p, from, park) => len(from, xyz(p)) + len(xyz(p), xyz(park)) - len(from, xyz(park));

describe('a waylaid jump’s park', () => {
  it('sets you down 1,500 to 6,000 short, on the line and heading on toward the park, however long the jump', () => {
    const rand = seeded(3);
    for (const length of [10000, 100000, 2000000]) {
      for (let i = 0; i < 200; i++) {
        const dir = unit([rand() - 0.5, (rand() - 0.5) * 0.3, rand() - 0.5]);
        const { park, from } = jumpOf(length, dir);
        const p = waylayPark(from, park, rand, { outs: [] });
        expect(p).not.toBeNull();
        const d = shortOf(p, park);
        expect(d).toBeGreaterThanOrEqual(WAYLAY.short[0] - 1e-6);
        expect(d).toBeLessThanOrEqual(WAYLAY.short[1] + 1e-6);
        expect(offLine(p, from, park)).toBeLessThan(1e-3);
        expect(Math.abs(turn(p.heading - headingTo(park.x - from[0], park.z - from[2])))).toBeLessThan(1e-9);
      }
    }
  });

  it('is never more than most of the way back, and null for a jump shorter than three times the least', () => {
    const rand = seeded(4);
    for (let i = 0; i < 200; i++) {
      const { park, from } = jumpOf(5000);
      const p = waylayPark(from, park, rand, { outs: [] });
      expect(shortOf(p, park)).toBeLessThanOrEqual(WAYLAY.most * 5000 + 1e-6);
    }
    const { park, from } = jumpOf(4000);
    for (let i = 0; i < 50; i++) expect(waylayPark(from, park, rand, { outs: [] })).toBeNull();
    expect(waylayPark(jumpOf(3 * WAYLAY.short[0] - 1).from, park, rand, { outs: [] })).toBeNull();
  });

  it('keeps clear of a giant on the jump line, or gives null when it covers the whole band', () => {
    const rand = seeded(5);
    const { park, from, back } = jumpOf(100000);
    // (one sphere of 2,100, its middle 5,500 short: from 3,400 to 7,600 short)
    const giant = { kind: 'giant', gargantuan: true, at: xyz(park).map((c, k) => c + back[k] * 5500), size: 2000, axis: [0, 1, 0] };
    const keeps = gargantuanKeeps(giant);
    expect(keeps.map((k) => k.r)).toEqual([2100]);
    let found = 0;
    for (let i = 0; i < 200; i++) {
      const p = waylayPark(from, park, rand, { bodies: keeps, outs: [] });
      if (!p) continue;
      found += 1;
      expect(shortOf(p, park)).toBeGreaterThanOrEqual(WAYLAY.short[0] - 1e-6);
      expect(shortOf(p, park)).toBeLessThanOrEqual(3360 + 1e-6);
      expect(len(xyz(p), giant.at)).toBeGreaterThanOrEqual(2140 - 1e-6);
    }
    expect(found).toBeGreaterThan(150); // (eight draws, two in five of them clear: null now and then)
    const bigger = { ...giant, at: xyz(park).map((c, k) => c + back[k] * 3500), size: 4000 };
    for (let i = 0; i < 200; i++) expect(waylayPark(from, park, rand, { bodies: gargantuanKeeps(bigger), outs: [] })).toBeNull();
  });

  it('keeps every sphere of a hulk’s spine across the line 40 clear, or gives null', () => {
    const rand = seeded(6);
    const { park, from, back } = jumpOf(100000);
    const across = unit([back[2], 0.3, -back[0]]);
    const hulk = { kind: 'hulk', gargantuan: true, at: xyz(park).map((c, k) => c + back[k] * 3000), size: 2000, axis: across };
    const spine = gargantuanKeeps(hulk);
    expect(spine.length).toBeGreaterThan(5);
    let found = 0;
    for (let i = 0; i < 200; i++) {
      const p = waylayPark(from, park, rand, { bodies: spine, outs: [] });
      if (!p) continue;
      found += 1;
      for (const k of spine) expect(len(xyz(p), k.at)).toBeGreaterThan(k.r + WAYLAY.clear);
    }
    expect(found).toBeGreaterThan(100);
  });

  it('keeps out of a keep-out across the band, the hand-made ones by default, and in the sector it’s given', () => {
    const rand = seeded(7);
    const { park, from, back } = jumpOf(100000);
    const out = { id: 'somewhere hand-made', at: xyz(park).map((c, k) => c + back[k] * 3000), r: 1000 };
    for (let i = 0; i < 200; i++) {
      const p = waylayPark(from, park, rand, { outs: [out] });
      if (p) expect(len(xyz(p), out.at)).toBeGreaterThan(out.r + WAYLAY.clear);
    }
    // (left out, every hand-made keep-out: home's 8,000 round the middle of things covers the band)
    const home = { x: 0, y: 0, z: 0, heading: 0 };
    for (let i = 0; i < 50; i++) expect(waylayPark([100000, 0, 0], home, rand)).toBeNull();
    // a park just inside E:1,0 whose band lies in E:0,0
    const edge = { x: 60500, y: 0, z: 0, heading: 0 };
    for (let i = 0; i < 50; i++) expect(waylayPark([-39500, 0, 0], edge, rand, { outs: [], key: 'E:1,0' })).toBeNull();
    const p = waylayPark([-39500, 0, 0], edge, rand, { outs: [], key: 'E:0,0' });
    expect(sectorKey(Math.round(p.x / 120000), 0, 0)).toBe('E:0,0');
  });
});

describe('the bodies round where a jump comes out', () => {
  const s = fullSector(UNIVERSE, 1, 0, 0);
  const has = (list, b) => list.some((o) => len(o.at, b.at) < 1e-6 && Math.abs(o.r - b.r) < 1e-9);

  it('holds a system’s star, planets and moons where they are at t, and its station, from the sector’s rows', () => {
    const st = s.stations[0];
    const sys = s.systems[st.i];
    const t = 1234.5;
    const at = orbitAt(sys.planets[0], t);
    const got = bodiesOf(s, t, at);
    const bodies = bodiesAt(sys, t);
    expect(bodies.length).toBeGreaterThan(3);
    for (const b of bodies) expect(has(got, b)).toBe(true);
    expect(has(got, { at: st.at, r: st.size })).toBe(true);
    for (const b of got) expect(len(b.at, at) - b.r).toBeLessThanOrEqual(WAYLAY.near + 1e-6);
  });

  it('holds a fleet ship by ship, a lattice thing’s body, and a gargantuan’s keeps, and nothing further than near', () => {
    const fleet = s.extras.fleet[0];
    const ships = rowSolids(fleet);
    expect(ships.length).toBeGreaterThan(1);
    const atFleet = bodiesOf(s, 0, fleet.at);
    for (const b of ships) expect(has(atFleet, b)).toBe(true);
    // (the first lattice thing with a body)
    let i = 0;
    while (KINDS[THING_KINDS[s.things.kind[i]].kind].body == null) i += 1;
    const row = thingRow(s, i);
    const nearThing = bodiesOf(s, 0, row.at.map((c, k) => c + (k === 0 ? 500 : 0)));
    for (const b of rowSolids(row)) expect(has(nearThing, b)).toBe(true);
    // (a gargantuan of a sector's own, and one too far)
    const p = [s.origin[0] + 50000, s.origin[1] + 50000, s.origin[2] + 50000];
    const giant = { kind: 'giant', gargantuan: true, at: [p[0] + 4000, p[1], p[2]], size: 2000, axis: [0, 1, 0] };
    const far = { ...giant, at: [p[0] + 30000, p[1], p[2]] };
    const fake = { ...s, extras: { ...s.extras, gargantuan: [giant, far] } };
    const got = bodiesOf(fake, 0, p);
    for (const k of gargantuanKeeps(giant)) expect(has(got, k)).toBe(true);
    for (const k of gargantuanKeeps(far)) expect(has(got, k)).toBe(false);
    for (const b of got) expect(len(b.at, p) - b.r).toBeLessThanOrEqual(WAYLAY.near + 1e-6);
  });
});

describe('whether a jump is waylaid', () => {
  it('comes 0 while arriving or calm, 0.3 in a pirate system, and up to twice that with heat', () => {
    expect(waylayChance({ hazard: 'pirates', heat: 3, arriving: true })).toBe(0);
    expect(waylayChance({ hazard: 'pirates', heat: 3, calm: true })).toBe(0);
    expect(waylayChance({ hazard: null, heat: 0 })).toBeCloseTo(WAYLAY.base, 12);
    expect(waylayChance({ hazard: 'pirates', heat: 0 })).toBeCloseTo(0.3, 12);
    expect(waylayChance({ hazard: 'pirates', heat: 3 })).toBeCloseTo(0.45, 12);
    expect(waylayChance({ hazard: 'pirates', heat: 6 })).toBeCloseTo(0.6, 12);
    expect(waylayChance({ hazard: 'pirates', heat: 60 })).toBeCloseTo(0.6, 12);
  });

  it('waylays only a jump to a generated place, never a portal leg, nor while arriving', () => {
    const station = DESTINATIONS.find((d) => d.kind === 'station').id;
    expect(canWaylay({ id: 'E:1,0:0:0' }, {})).toBe(true);
    for (const id of ['pilot:abc', 'starwars', 'hop:E:1,0:0:0', station]) expect(canWaylay({ id }, {})).toBe(false);
    expect(canWaylay({ id: 'E:1,0:0:0' }, { then: { id: 'E:1,0:0:0' } })).toBe(false);
    expect(canWaylay({ id: 'E:1,0:0:0' }, { arriving: true })).toBe(false);
  });
});

describe('a smuggler’s run', () => {
  it('crosses well ahead along the 3D nose and keeps clear of what’s there, for level and pitched ships', () => {
    const rand = seeded(9);
    for (let i = 0; i < 50; i++) {
      const ship = { x: (rand() - 0.5) * 2e5, y: (rand() - 0.5) * 2e4, z: (rand() - 0.5) * 2e5, heading: rand() * Math.PI * 2, pitch: i % 2 ? (rand() - 0.5) * 2.4 : 0, bank: 0 };
      const at = xyz(ship);
      const nose = noseOf(ship);
      const pts = smugglerLane(ship, rand, []);
      expect(pts).not.toBeNull();
      for (let k = 0; k <= 24; k++) {
        const p = bezier(pts, k / 24);
        expect((p[0] - at[0]) * nose[0] + (p[1] - at[1]) * nose[1] + (p[2] - at[2]) * nose[2]).toBeGreaterThan(0);
      }
      // (it crosses the nose between SMUGGLER.ahead's two, from one side to the other)
      const mid = bezier(pts, 0.5);
      const along = (mid[0] - at[0]) * nose[0] + (mid[1] - at[1]) * nose[1] + (mid[2] - at[2]) * nose[2];
      expect(along).toBeGreaterThan(SMUGGLER.ahead[0]);
      expect(along).toBeLessThan(SMUGGLER.ahead[1] + 20);
      expect(len(pts[0], pts[2])).toBeGreaterThan(4 * 18 * 2 - 1);
      const solid = { id: 'in the way', at: at.map((v, k) => v + nose[k] * 95), r: 20 };
      const round = smugglerLane(ship, rand, [solid]);
      if (round) expect(clearance(round, [solid])).toBeGreaterThan(2);
    }
  });

  it('gives null with nothing clear', () => {
    const ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0 };
    expect(smugglerLane(ship, seeded(), [{ id: 'wall', at: [0, 0, -100], r: 400 }])).toBeNull();
  });

  it('ends caught when the runner’s down, escaped when it’s away or the police are gone', () => {
    expect(smugglerEnd({ runner: 'alive', police: 2 })).toBeNull();
    expect(smugglerEnd({ runner: 'down', police: 2 })).toBe('caught');
    expect(smugglerEnd({ runner: 'down', police: 0 })).toBe('caught');
    expect(smugglerEnd({ runner: 'away', police: 2 })).toBe('escaped');
    expect(smugglerEnd({ runner: 'alive', police: 0 })).toBe('escaped');
  });
});

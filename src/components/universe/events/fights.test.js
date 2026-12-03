import { describe, expect, it } from 'vitest';
import { sectorKey } from '../../../lib/space/address.js';
import { KINDS, THING_KINDS, UNIVERSE, bodiesAt, fullSector, gargantuanKeeps, orbitAt, rowSolids, thingRow } from '../../expanse/shared/gen';
import { bezier, clearance } from '../lanes';
import { DESTINATIONS } from '../nav';
import { headingTo, noseOf } from '../ship';
import { SIDES } from '../sides';
import { intercept } from '../targeting';
import { BATTLE, DERELICT, SMUGGLER, WAYLAY, battlePick, battlePlan, battleSides, bodiesOf, canWaylay, createDerelictGun, derelictStandIn, smugglerEnd, smugglerLane, waylayChance, waylayPark } from './fights';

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

describe('a battle you can join', () => {
  it('sets the holder’s side, else the crew’s, against the next of the three', () => {
    expect(battleSides(SIDES.starwars).map((s) => s.id)).toEqual(['starwars', 'rickmorty']);
    expect(battleSides(SIDES.rickmorty).map((s) => s.id)).toEqual(['rickmorty', 'breakingbad']);
    expect(battleSides(SIDES.breakingbad).map((s) => s.id)).toEqual(['breakingbad', 'starwars']);
    // (whose space it is wins over the crew's; and either by its id)
    expect(battleSides(SIDES.starwars, SIDES.breakingbad).map((s) => s.id)).toEqual(['breakingbad', 'starwars']);
    expect(battleSides('rickmorty', null).map((s) => s.id)).toEqual(['rickmorty', 'breakingbad']);
    expect(battleSides(null, 'starwars').map((s) => s.id)).toEqual(['starwars', 'rickmorty']);
    expect(battleSides(null, null)).toBeNull();
  });

  it('puts the two fights 320 apart out ahead along the 3D nose, each side on the other’s, clear of what’s there', () => {
    const rand = seeded(17);
    const sides = battleSides(SIDES.starwars);
    for (let i = 0; i < 50; i++) {
      const ship = { x: (rand() - 0.5) * 2e5, y: (rand() - 0.5) * 2e4, z: (rand() - 0.5) * 2e5, heading: rand() * Math.PI * 2, pitch: i % 2 ? (rand() - 0.5) * 2.4 : 0, bank: 0 };
      const at = xyz(ship);
      const nose = noseOf(ship);
      const along = (p) => (p[0] - at[0]) * nose[0] + (p[1] - at[1]) * nose[1] + (p[2] - at[2]) * nose[2];
      const plan = battlePlan(ship, rand, [], sides);
      expect(plan).not.toBeNull();
      const [one, two] = [xyz(plan.one.at), xyz(plan.two.at)];
      expect(len(one, two)).toBeCloseTo(2 * BATTLE.apart, 6);
      expect(len(one, plan.at)).toBeCloseTo(BATTLE.apart, 6);
      for (const p of [plan.at, one, two]) {
        expect(along(p)).toBeGreaterThanOrEqual(BATTLE.ahead[0] - 1e-6);
        expect(along(p)).toBeLessThanOrEqual(BATTLE.ahead[1] + 1e-6);
      }
      // one: the holder's side's attackers on the other's freighter and its escort; two: the other way round
      expect(plan.one).toMatchObject({ faction: SIDES.starwars.skirmish.faction, civil: SIDES.rickmorty.skirmish.civil, escort: SIDES.rickmorty.skirmish.escort });
      expect(plan.two).toMatchObject({ faction: SIDES.rickmorty.skirmish.faction, civil: SIDES.starwars.skirmish.civil, escort: SIDES.starwars.skirmish.escort });
      for (const f of [plan.one, plan.two]) expect(BATTLE.size).toContain(f.size);
      // a moon where the first try's fight one would be: both clear of it, or none
      const moon = { id: 'moon', at: one, r: 40 };
      const round = battlePlan(ship, seeded(i + 1), [moon], sides);
      if (round) for (const f of [round.one, round.two]) expect(len(xyz(f.at), moon.at)).toBeGreaterThan(moon.r + 20);
    }
    const ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0 };
    expect(battlePlan(ship, seeded(), [{ id: 'wall', at: [0, 0, -750], r: 2000 }], sides)).toBeNull();
  });

  it('puts you with the side a fight’s attackers are on, once you’ve hit two of them and more there than the other', () => {
    expect(battlePick({ one: 0, two: 0 })).toBeNull();
    expect(battlePick({ one: 1, two: 0 })).toBeNull();
    expect(battlePick({ one: 2, two: 1 })).toBe('one');
    expect(battlePick({ one: 0, two: 2 })).toBe('two');
    expect(battlePick({ one: 3, two: 3 })).toBeNull();
  });
});

describe('a derelict’s guns', () => {
  // a ship crossing it at 30, at `d` off
  const crossing = (d) => ({ at: [d, 0, 0], vel: [0, 0, 30] });

  it('is silent while it wakes, then fires a shot led onto a ship crossing it within its range, and none past', () => {
    const gun = createDerelictGun({ at: [0, 0, 0], size: 80, rand: seeded() });
    expect(gun.phase).toBe('waking');
    const shots = [];
    for (let k = 0; k < 29; k++) shots.push(...gun.step(0.1, crossing(650)));
    expect(shots).toEqual([]);
    for (let k = 0; k < 2 && !shots.length; k++) shots.push(...gun.step(0.1, crossing(650)));
    expect(gun.phase).toBe('awake');
    expect(shots).toHaveLength(1);
    const [s] = shots;
    // led: where the bolt and the ship crossing meet, not where the ship is now
    const lead = intercept(s.from, DERELICT.speed, [650, 0, 0], [0, 0, 30]);
    expect(lead).not.toBeNull();
    const want = unit([lead.x - s.from[0], lead.y - s.from[1], lead.z - s.from[2]]);
    for (let k = 0; k < 3; k++) expect(s.dir[k]).toBeCloseTo(want[k], 6);
    expect(s.dir[2]).toBeGreaterThan(0.05);
    expect(len(s.from, [0, 0, 0])).toBeLessThanOrEqual(80);
    // then every 1.6 to 2.6 s
    const at = [];
    for (let k = 1; k <= 60; k++) if (gun.step(0.1, crossing(650)).length) at.push(k / 10);
    expect(at.length).toBeGreaterThanOrEqual(2);
    for (let k = 1; k < at.length; k++) {
      expect(at[k] - at[k - 1]).toBeGreaterThanOrEqual(DERELICT.fire[0] - 0.1 - 1e-9);
      expect(at[k] - at[k - 1]).toBeLessThanOrEqual(DERELICT.fire[1] + 0.1 + 1e-9);
    }
    // 800 off: none
    const far = createDerelictGun({ at: [0, 0, 0], size: 80, rand: seeded() });
    for (let k = 0; k < 100; k++) expect(far.step(0.1, crossing(800))).toEqual([]);
    expect(far.step(0.1, null)).toEqual([]);
  });

  it('goes down on the hit that takes its last of 30', () => {
    const gun = createDerelictGun({ at: [0, 0, 0], size: 80, rand: seeded() });
    expect(gun.hp).toBe(DERELICT.hp);
    expect([gun.hit(10), gun.hit(10)]).toEqual([false, false]);
    expect(gun.hit(10)).toBe(true);
    expect(gun.phase).toBe('down');
    expect(gun.hit(10)).toBe(false);
    for (let k = 0; k < 50; k++) expect(gun.step(0.1, crossing(100))).toEqual([]);
  });

  it('stands a hulk in 900 ahead along the 3D nose when there’s no wreck, clear of what’s there', () => {
    const rand = seeded(23);
    for (let i = 0; i < 50; i++) {
      const ship = { x: (rand() - 0.5) * 2e5, y: (rand() - 0.5) * 2e4, z: (rand() - 0.5) * 2e5, heading: rand() * Math.PI * 2, pitch: i % 2 ? (rand() - 0.5) * 2.4 : 0, bank: 0 };
      const at = xyz(ship);
      const nose = noseOf(ship);
      const h = derelictStandIn(ship, rand, []);
      expect(h).not.toBeNull();
      expect((h.at[0] - at[0]) * nose[0] + (h.at[1] - at[1]) * nose[1] + (h.at[2] - at[2]) * nose[2]).toBeCloseTo(900, 6);
      expect(h.size).toBeGreaterThanOrEqual(DERELICT.size[0]);
      expect(h.size).toBeLessThanOrEqual(DERELICT.size[1]);
      const moon = { id: 'moon', at: at.map((v, k) => v + nose[k] * 900), r: 60 };
      const round = derelictStandIn(ship, rand, [moon]);
      if (round) expect(len(round.at, moon.at)).toBeGreaterThan(moon.r + round.size);
    }
    expect(derelictStandIn({ x: 0, y: 0, z: 0, heading: 0, pitch: 0 }, seeded(), [{ id: 'wall', at: [0, 0, -900], r: 3000 }])).toBeNull();
  });
});

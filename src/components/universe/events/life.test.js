import { beforeAll, describe, expect, it } from 'vitest';
import { UNIVERSE, fullSector, orbitAt } from '../../expanse/shared/gen';
import { BUDGET, universeBudget } from '../budget';
import { SIDES, sideFor } from '../sides';
import { holderOf } from './holder';
import { LIFE, PORTS, trafficHere } from './life';
import { ZONE, zonesAround } from './zones';

const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const A = { id: 'A', what: 'system', at: [0, 0, 0], reach: 1000, faction: { id: 'empire' }, traffic: 1 };
const B = { id: 'B', what: 'system', at: [20000, 0, 0], reach: 1000, faction: { id: 'federation' }, traffic: 0.6 };
const here = (more = {}) => trafficHere({ zones: [A, B], at: A.at, holder: holderOf(A.faction), crew: 'rv', budget: BUDGET.mid, t: 0, ...more });

let s = null;
let sectors = null;
beforeAll(() => {
  s = fullSector(UNIVERSE, 1, 0, 0);
  sectors = new Map([[s.id, s]]);
}, 120000);

describe('the traffic a system keeps', () => {
  it('flies today’s gaps inside a busy system, slower in a quiet one, and a phone’s slower still', () => {
    expect(LIFE.gap).toEqual([1, 3]);
    expect(LIFE.small).toEqual([2.5, 6]);
    expect(here().gap).toEqual([1, 3]);
    expect(here({ small: true }).gap).toEqual([2.5, 6]);
    const quiet = trafficHere({ zones: [{ ...A, traffic: 0.05 }, B], at: A.at, holder: holderOf(A.faction), crew: 'rv', budget: BUDGET.mid });
    expect(quiet.gap).toEqual([1 / 0.15, 3 / 0.15]);
    expect(quiet.density).toBeCloseTo(0.05, 12);
  });

  it('between two systems flies the nearer one’s ships, thinning out, under the law still in force', () => {
    const between = here({ at: [13000, 0, 0] });
    expect(between.system.id).toBe('B');
    expect(between.side).toBe(SIDES.rickmorty);
    expect(between.density).toBeCloseTo(0.6 * (1 - 6000 / ZONE.near), 12);
    expect(between.gap[0]).toBeCloseTo(1 / between.density, 12);
    expect(between.law).toBe('empire');
  });

  it('flies the holder’s side and puts its law on you; nobody’s law in an independent system, the crew’s own in a faction of its own', () => {
    expect(here()).toMatchObject({ side: SIDES.starwars, law: 'empire' });
    const free = { ...A, faction: { id: 'independent' } };
    expect(sideFor('rv')).toBe(SIDES.breakingbad);
    expect(trafficHere({ zones: [free], at: free.at, holder: holderOf(free.faction), crew: 'rv', budget: BUDGET.mid })).toMatchObject({ side: SIDES.breakingbad, law: null });
    const own = { ...A, faction: { id: 'E:3,-2:f1', name: 'Vega Compact' } };
    expect(trafficHere({ zones: [own], at: own.at, holder: holderOf(own.faction), crew: 'rv', budget: BUDGET.mid })).toMatchObject({ side: SIDES.breakingbad, law: 'dea' });
  });

  it('is today’s traffic in the hand-made core and the Rick and Morty pocket', () => {
    expect(here({ core: true })).toBeNull();
  });

  it('flies at its thinnest past every system and before their sectors are in, the last holder’s ships under its law, never the core’s', () => {
    const thin = { system: null, side: SIDES.starwars, density: LIFE.least, gap: [1 / LIFE.least, 3 / LIFE.least], cap: BUDGET.mid.traffic, ports: [], law: 'empire' };
    expect(here({ at: [-(A.reach + ZONE.near + 10000), 0, 0] })).toEqual(thin);
    expect(here({ zones: [] })).toEqual(thin);
    expect(here({ zones: [], small: true }).gap).toEqual([2.5 / LIFE.least, 6 / LIFE.least]);
    // (as often as 30,000 out from the busiest system: no jump back to the core's every second or so)
    expect(here({ at: [-(A.reach + ZONE.near - 1), 0, 0] })).toMatchObject({ system: { id: 'A' }, gap: thin.gap });
    // (nobody's yet: the crew's own side's, under its law)
    expect(trafficHere({ zones: [], at: [0, 0, 0], crew: 'rv', budget: BUDGET.mid })).toMatchObject({ system: null, side: SIDES.breakingbad, law: sideFor('rv').law, ports: [] });
  });

  it('keeps as many groups up as the budget lets, never fewer than one', () => {
    for (const tier of ['low', 'mid', 'high', 'ultra']) expect(here({ budget: BUDGET[tier] }).cap, tier).toBe(BUDGET[tier].traffic);
    expect(here({ budget: universeBudget({ tier: 'mid' }, 2) }).cap).toBe(universeBudget({ tier: 'mid' }, 2).traffic);
    expect(here({ budget: universeBudget({ tier: 'mid' }, 3, true) }).cap).toBe(1);
  });

  it('flies between a system’s stations and its planets where they are now, the stations first', () => {
    expect(PORTS).toEqual(['station', 'port']);
    const st = s.stations[0];
    const sys = s.systems.find((x) => x.id === st.system);
    const zones = zonesAround(sectors, sys.at);
    const life = trafficHere({ zones, at: sys.at, holder: holderOf(sys.faction), crew: 'xwing', budget: BUDGET.mid, t: 777 });
    expect(life.system.id).toBe(sys.id);
    expect(life.ports[0]).toMatchObject({ id: st.id, what: 'station', at: st.at });
    expect(life.ports.length).toBeGreaterThan(1);
    expect(life.ports.length).toBeLessThanOrEqual(LIFE.ports);
    for (const p of life.ports) {
      if (p.what === 'port') continue; // (a rig sits out past the reach: below)
      expect(len(p.at, sys.at), p.id).toBeLessThanOrEqual(sys.reach);
    }
    const planets = life.ports.filter((p) => p.what === 'planet');
    expect(planets.length).toBe(Math.min(sys.planets.length, LIFE.ports - (life.ports.length - planets.length)));
    expect(planets.map((p) => p.id)).toEqual(sys.planets.slice(0, planets.length).map((p) => p.id));
    for (const [i, p] of planets.entries()) expect(p, p.id).toMatchObject({ at: orbitAt(sys.planets[i], 777), reach: 1.9 * sys.planets[i].radius });
    // (a system of many planets keeps to LIFE.ports of them)
    const crowd = { ...zones.find((z) => z.id === sys.id), row: { ...sys, planets: [...sys.planets, ...sys.planets].map((p, i) => ({ ...p, id: `${p.id}:${i}` })) } };
    expect(trafficHere({ zones: [crowd], at: sys.at, crew: 'xwing', budget: BUDGET.mid }).ports).toHaveLength(LIFE.ports);
  });

  it('takes a rig, a fleet at anchor and a shipyard for their own system’s ports, though a rig lies past its reach', () => {
    const rig = s.extras.rig[0];
    const sys = s.systems.find((x) => x.id === rig.system);
    expect(len(rig.at, sys.at)).toBeGreaterThan(sys.reach);
    const zones = zonesAround(sectors, rig.at);
    const own = trafficHere({ zones, at: sys.at, holder: holderOf(sys.faction), crew: 'xwing', budget: BUDGET.mid });
    expect(own.system.id).toBe(sys.id);
    expect(own.ports.map((p) => p.id)).toContain(rig.id);
    let others = 0;
    for (const z of zones) {
      if (z.what !== 'system' || z.id === sys.id) continue;
      const life = trafficHere({ zones, at: z.at, holder: holderOf(z.faction), crew: 'xwing', budget: BUDGET.mid });
      if (!life || life.system.id === sys.id) continue;
      others += 1;
      expect(life.ports.map((p) => p.id), z.id).not.toContain(rig.id);
    }
    expect(others).toBeGreaterThan(3);
    const withStation = (row) => s.stations.some((st) => st.system === row.system);
    for (const row of [s.extras.fleet.find(withStation), s.extras.shipyard.find(withStation)]) {
      const home = s.systems.find((x) => x.id === row.system);
      const life = trafficHere({ zones: zonesAround(sectors, home.at), at: home.at, holder: holderOf(home.faction), crew: 'xwing', budget: BUDGET.mid });
      expect(life.ports.map((p) => p.id), row.id).toContain(row.id);
      expect(life.ports[0].what, row.id).toBe('station');
    }
  });
});

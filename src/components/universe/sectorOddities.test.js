import { describe, expect, it } from 'vitest';
import { ODD, ZONES, createOddities } from './sectorOddities';
import { BEAM, RIFT } from './pull';
import { SHIPS, THINGS } from './portalSpillPlan';
import { POSITIONS } from './layout';
import { portalById } from './portals';

const at = (zone, far) => ({ x: zone.at[0] + far, y: zone.at[1], z: zone.at[2] });
const run = (odd, ship, seconds, dt = 0.1) => {
  const out = [];
  for (let t = 0; t < seconds; t += dt) {
    const e = odd.step(dt, ship);
    if (e) out.push({ ...e, t });
  }
  return out;
};
const seeded = () => {
  let s = 7;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
};

describe('the odd things near the two great gates', () => {
  it('starts before either gate has hold of the ship, and the two are nowhere near each other', () => {
    const [rift, gate] = ZONES;
    expect(rift.reach).toBeGreaterThan(RIFT.reach * 2);
    expect(gate.reach).toBeGreaterThan(BEAM.reach * 1.3);
    expect(Math.hypot(...rift.at.map((c, i) => c - gate.at[i]))).toBeGreaterThan(rift.reach + gate.reach);
  });

  it('does nothing out in the open, or with nobody flying', () => {
    const odd = createOddities({ rand: seeded() });
    expect(run(odd, { x: 0, y: 0, z: 0 }, 120)).toEqual([]);
    expect(run(odd, null, 120)).toEqual([]);
  });

  it('greets a ship that comes near with the gate’s first thing, a moment after', () => {
    for (const zone of ZONES) {
      const odd = createOddities({ rand: seeded() });
      const [first] = run(odd, at(zone, zone.reach * 0.9), 5);
      expect(first).toMatchObject({ zone: zone.id, event: zone.event, kind: zone.first });
      expect(first.t).toBeGreaterThanOrEqual(ODD.first - 0.11);
      expect(first.t).toBeLessThan(ODD.first + 0.2);
    }
  });

  it('goes through all a gate does, once each, a breath apart, then is done', () => {
    for (const zone of ZONES) {
      const odd = createOddities({ rand: seeded() });
      const all = run(odd, at(zone, 500), 400);
      expect(all.map((e) => e.kind).sort()).toEqual([zone.first, ...zone.kinds].sort());
      for (let i = 1; i < all.length; i++) {
        expect(all[i].t - all[i - 1].t).toBeGreaterThanOrEqual(ODD.gap[0] - 0.11);
        expect(all[i].t - all[i - 1].t).toBeLessThanOrEqual(ODD.gap[1] + 0.2);
      }
    }
  });

  it('picks up where it was after a short trip out, and starts over after a long one', () => {
    const [zone] = ZONES;
    const odd = createOddities({ rand: seeded() });
    const before = run(odd, at(zone, 500), 20);
    run(odd, at(zone, zone.reach * 2), ODD.away * 0.5);
    const after = run(odd, at(zone, 500), 400);
    expect([...before, ...after].map((e) => e.kind).sort()).toEqual([zone.first, ...zone.kinds].sort());
    run(odd, null, ODD.away + 1);
    expect(run(odd, at(zone, 500), 5)[0].kind).toBe(zone.first);
  });

  it('orders the rest by the dice, differently from one visit to the next', () => {
    const [zone] = ZONES;
    const orders = new Set();
    const rand = seeded();
    for (let i = 0; i < 6; i++) orders.add(run(createOddities({ rand }), at(zone, 500), 400).map((e) => e.kind).join());
    expect(orders.size).toBeGreaterThan(2);
  });

  it('names only things the portal can throw, and is where the map has the two gates', () => {
    const [rift, gate] = ZONES;
    // (what the scene does for each is oddityScene.js's; these are the ones that are a thing or a ship by name)
    for (const kind of ['couch', 'telly', 'pickle']) expect(THINGS).toContain(kind);
    for (const kind of ['meeseeks', 'zigerion']) expect(SHIPS).toContain(kind);
    expect(rift.kinds).toEqual(expect.arrayContaining(['couch', 'telly', 'pickle', 'meeseeks', 'zigerion']));
    expect(gate.at).toEqual(POSITIONS.starwars);
    expect(rift.at).toEqual(portalById('rmportal').at);
  });
});

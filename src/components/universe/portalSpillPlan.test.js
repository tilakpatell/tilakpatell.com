import { describe, expect, it } from 'vitest';
import { ALL_SHIPS, ALL_THINGS, HOME_SHIPS, HOME_THINGS, NEAR, REACH, RIFT_THINGS, SHIPS, SPILL, THINGS, TRICKLES, seedOf, shipAt, shipPath, thingPath, thingsAt } from './portalSpillPlan';
import { WONDERS, reachOf } from './deep';
import { POSITIONS } from './layout';
import { portalById } from './portals';
import { byId } from './universes';
import { BUILT_KINDS } from './trafficModels';

describe('what comes out of the Curve Rift’s portal', () => {
  it('sends only ships the fleet can build', () => {
    for (const kind of SHIPS) expect(BUILT_KINDS, kind).toContain(kind);
    expect(new Set(THINGS).size).toBe(THINGS.length);
  });

  it('is the same spill for everyone', () => {
    expect(thingsAt(123.4)).toEqual(thingsAt(123.4));
    expect(seedOf(5, 2)).toBe(seedOf(5, 2));
    expect(seedOf(5, 2)).not.toBe(seedOf(5, 3));
    for (let n = 0; n < 200; n++) {
      expect(seedOf(n, 1)).toBeGreaterThanOrEqual(0);
      expect(seedOf(n, 1)).toBeLessThan(1);
    }
  });

  it('keeps a trickle of things coming, never more than the pool holds, each seen out to its end', () => {
    for (const most of [SPILL.thing.most, SPILL.thing.mostSmall]) {
      const seen = new Map(); // slot → [place, last age]
      let live = 0;
      for (let t = 0; t < 200; t += 0.1) {
        const pool = thingsAt(t, most);
        expect(pool).toHaveLength(most);
        pool.forEach((x, j) => {
          if (!x) return;
          expect(RIFT_THINGS).toContain(x.kind); // (the rift's things and the nine models)
          const was = seen.get(x.slot);
          if (was) {
            expect(was[0]).toBe(j); // (it keeps its place in the pool)
            expect(x.age).toBeGreaterThan(was[1]);
          }
          seen.set(x.slot, [j, x.age]);
        });
        live = Math.max(live, pool.filter(Boolean).length);
      }
      expect(live).toBeGreaterThanOrEqual(most - 1);
      // every one that started well before the end was seen nearly all the way out
      const every = Math.max(SPILL.thing.every, SPILL.thing.life / most);
      for (const [slot, [, age]] of seen) if (slot * every + SPILL.thing.life < 199) expect(age).toBeGreaterThan(0.97);
      expect(new Set([...seen.keys()].map((s) => thingsAt(s * every + 0.01, most).find((x) => x?.slot === s).kind)).size).toBeGreaterThan(3);
    }
    expect(thingsAt(-5).every((x) => x === null)).toBe(true);
  });

  it('sends a ship now and then, one at a time, with a gap between', () => {
    let on = 0;
    let off = 0;
    const kinds = new Set();
    for (let t = 0; t < 600; t += 0.25) {
      const s = shipAt(t);
      if (s) {
        on++;
        kinds.add(s.kind);
        expect(SHIPS).toContain(s.kind);
      } else off++;
    }
    expect(on).toBeGreaterThan(off);
    expect(off).toBeGreaterThan(0);
    expect(kinds.size).toBeGreaterThan(2);
  });

  it('flings a thing out of the face and across, always in front of it, slowing, and fizzles it away', () => {
    for (let seed = 0; seed < 40; seed++) {
      let last = -1;
      let step = Infinity;
      for (let age = 0; age <= 1.0001; age += 0.02) {
        const p = thingPath(seed, Math.min(age, 1));
        expect(p.at[2]).toBeGreaterThan(0); // (in front of the face: it is never behind the goo)
        const far = Math.hypot(...p.at);
        expect(far).toBeGreaterThanOrEqual(last - 1e-9);
        if (last >= 0 && age > 0.1) {
          expect(far - last).toBeLessThanOrEqual(step + 1e-9); // (slowing)
          step = far - last;
        }
        last = far;
        expect(p.size).toBeGreaterThanOrEqual(SPILL.thing.size[0]);
        expect(p.size).toBeLessThanOrEqual(SPILL.thing.size[1]);
      }
      expect(thingPath(seed, 0).grown).toBe(0);
      expect(thingPath(seed, 0.07).grown).toBeGreaterThan(1); // (out with a pop)
      expect(thingPath(seed, 0.5).grown).toBeCloseTo(1, 3);
      expect(thingPath(seed, 1).grown).toBe(0);
      expect(thingPath(seed, 0).goo).toBe(1);
      expect(thingPath(seed, 0.2).goo).toBe(0);
      expect(Math.hypot(...thingPath(seed, 0).at)).toBeLessThan(0.3);
      expect(Math.hypot(...thingPath(seed, 1).at)).toBeGreaterThan(1.8);
      expect(Math.hypot(thingPath(seed, 1).at[0], thingPath(seed, 1).at[1])).toBeLessThanOrEqual(REACH);
    }
  });

  it('flings NEAR’s share of the things past the eye, a few ship lengths off, when the eye is near enough', () => {
    const r = 55;
    const eye = 12;
    let near = 0;
    for (let seed = 0; seed < 200; seed++) {
      const p = thingPath(seed, NEAR.at, eye, r);
      if (!p.near) {
        expect(thingPath(seed, NEAR.at)).toEqual(p); // (the rest as ever)
        continue;
      }
      near++;
      // at NEAR.at it is level with the eye, `miss` off it
      expect(p.at[2]).toBeCloseTo(eye, 6);
      const off = Math.hypot(p.at[0], p.at[1]) * r;
      expect(off).toBeGreaterThanOrEqual(NEAR.miss[0] - 1e-9);
      expect(off).toBeLessThanOrEqual(NEAR.miss[1] + 1e-9);
      // it comes out of the face and goes on past
      expect(Math.hypot(...thingPath(seed, 0, eye, r).at)).toBeLessThan(0.3);
      expect(thingPath(seed, 0.95, eye, r).at[2]).toBeGreaterThan(eye);
      // from too far off, none is flung at the eye
      expect(thingPath(seed, 0.5, NEAR.within + 1, r).near).toBeUndefined();
    }
    expect(near / 200).toBeGreaterThan(NEAR.share - 0.1);
    expect(near / 200).toBeLessThan(NEAR.share + 0.1);
  });

  it('noses a ship out, holds it a breath, then sends it away the way it points, out of the face', () => {
    for (let seed = 0; seed < 40; seed++) {
      const { dir } = shipPath(seed, 0.5);
      expect(Math.hypot(...dir)).toBeCloseTo(1);
      expect(dir[2]).toBeGreaterThan(0.3);
      let last = -1;
      for (let age = 0; age <= 1; age += 0.02) {
        const p = shipPath(seed, age);
        const far = Math.hypot(...p.at);
        expect(far).toBeGreaterThanOrEqual(last - 1e-9);
        last = far;
      }
      expect(Math.hypot(...shipPath(seed, 0.3).at)).toBeCloseTo(0.9);
      expect(Math.hypot(...shipPath(seed, 1).at)).toBeGreaterThan(10);
      expect(shipPath(seed, 0).grown).toBe(0);
      expect(shipPath(seed, 0.5).grown).toBe(1);
      expect(shipPath(seed, 1).grown).toBe(0);
      expect(shipPath(seed, 0.6).roll).toBeCloseTo(0);
    }
  });

  it('flings nothing across the face as far as the planet the portal stands beside', () => {
    const portal = portalById('rmportal');
    const planet = POSITIONS.rickmorty;
    const apart = Math.hypot(...portal.at.map((c, i) => c - planet[i]));
    expect(REACH * portal.show + SPILL.thing.size[1] * portal.show).toBeLessThan(apart - byId('rickmorty').size + 40);
    expect(REACH * portal.show).toBeLessThan(apart - byId('rickmorty').size);
  });

  it('leaks at the way home by the Citadel too: slower, the Citadel’s own things and traffic', () => {
    for (const kind of HOME_SHIPS) expect(BUILT_KINDS, kind).toContain(kind);
    expect(new Set(HOME_THINGS).size).toBe(HOME_THINGS.length);
    for (const k of [...THINGS, ...HOME_THINGS]) expect(ALL_THINGS).toContain(k);
    for (const k of [...SHIPS, ...HOME_SHIPS]) expect(ALL_SHIPS).toContain(k);
    expect(TRICKLES.home.thing).toBeGreaterThan(TRICKLES.rift.thing);
    expect(TRICKLES.home.ship).toBeGreaterThan(TRICKLES.rift.ship);
    // (its ships come one at a time, with a gap: a turn is longer than a ship is out)
    expect(TRICKLES.home.ship).toBeGreaterThan(SPILL.ship.life);
    const things = new Set();
    const ships = new Set();
    let n = 0;
    for (let t = 0; t < 900; t += 0.25) {
      for (const x of thingsAt(t, SPILL.thing.most, TRICKLES.home)) if (x) things.add(x.kind);
      const s = shipAt(t, TRICKLES.home);
      if (s) ships.add(s.kind);
      n += thingsAt(t, SPILL.thing.most, TRICKLES.home).filter(Boolean).length - thingsAt(t, SPILL.thing.most).filter(Boolean).length;
    }
    for (const k of things) expect(HOME_THINGS).toContain(k);
    for (const k of ships) expect(HOME_SHIPS).toContain(k);
    expect(things.size).toBeGreaterThan(3);
    expect(ships.size).toBeGreaterThan(1);
    expect(n).toBeLessThan(0); // (fewer out at once than the rift's)
    // and nothing it flings comes near the Citadel
    const back = portalById('rmportal-back');
    const citadel = WONDERS.find((w) => w.id === 'citadel');
    const r = back.show ?? back.r;
    expect(REACH * r + SPILL.thing.size[1] * r).toBeLessThan(Math.hypot(...back.at.map((c, i) => c - citadel.at[i])) - reachOf(citadel));
  });
});

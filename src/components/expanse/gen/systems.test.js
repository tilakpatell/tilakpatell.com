import { describe, expect, it } from "vitest";
import { SEEDED_EXPANSE } from "../../../lib/space/worldTables.js";
import { PRINTED, plainSector } from "./fixtures/fingerprint";
import { revsFor } from "./orbits";
import { UNIVERSE, hash64, moonSeed, sectorSeed, sectorSeedOf } from "./seed";
import { makeSector } from "./sector";
import { GIANT } from "./starlight";
import { lookup } from "../../../astra/expedition.js";
import { familyOf } from "../../../lib/space/worldProfile.js";
import { LAW, MINED, OUTER, WIDE_MAX, addBodies, lastReach, moonsOf, ringBandOf, systemClaim, systemReach } from "./systems";
import { extentOf } from "./extent";

const raw = PRINTED.map(([sx, sz]) => makeSector(UNIVERSE, sx, sz));
const made = raw.map(addBodies);
const systems = made.flatMap((s) => s.systems);
const planets = systems.flatMap((s) => s.planets.map((p) => [s, p]));

describe("seeds", () => {
  it("moonSeed and sectorSeedOf", () => {
    expect(moonSeed(5n, 2)).toBe(hash64(5n, "moon", 2));
    expect(sectorSeedOf(UNIVERSE, 3, 0, -2)).toBe(sectorSeed(UNIVERSE, 3, -2));
    expect(sectorSeedOf(UNIVERSE, 3, 1, -2)).not.toBe(
      sectorSeed(UNIVERSE, 3, -2),
    );
  });
});

describe("addBodies", () => {
  it("has planets to test", () => {
    expect(planets.length).toBeGreaterThan(100);
  });
  it("changes no existing field and does not touch its input", () => {
    made.forEach((m, n) => {
      expect(plainSector(m)).toEqual(plainSector(raw[n]));
    });
    expect(raw[0].systems[0].reach).toBeUndefined();
    expect(raw[0].systems[0].planets[0].moonList).toBeUndefined();
  });
  it("hands on the moons and the ring band the planets were spaced by, the same as made afresh", () => {
    for (const [, p] of planets) {
      // (a copy is a planet that came another way, a worker's: nothing is kept beside it)
      const bare = { ...p };
      expect(p.moonList).toEqual(moonsOf(bare));
      expect(p.ringBand).toEqual(ringBandOf(bare));
    }
    const copy = structuredClone(raw[0]);
    expect(plainSector(addBodies(copy))).toEqual(plainSector(made[0]));
    expect(addBodies(copy).systems.map((s) => s.planets.map((q) => q.moonList))).toEqual(made[0].systems.map((s) => s.planets.map((q) => q.moonList)));
  });
  it("gives every planet its centre and revs", () => {
    for (const [s, p] of planets) {
      expect(p.centre).toEqual(s.at);
      expect(p.revs).toBe(revsFor(p.orbit));
    }
  });
});

describe("moonsOf", () => {
  it("makes all and only the moons Astra formed, in their order", () => {
    let moons = 0;
    for (const [, p] of planets) {
      const original = lookup(p.address);
      expect(p.moons).toBe(original.moons.length);
      expect(p.moonList).toHaveLength(p.moons);
      moons += p.moons;
      p.moonList.forEach((m, k) => {
        expect(m.id).toBe(`${p.id}:${k}`);
        expect(m.address).toBe(original.moons[k].id);
        expect(m.k).toBe(k);
        expect(m.name).toBe(original.moons[k].name);
        expect(["rocky", "icy"]).toContain(m.type);
        expect(m.seed).toBe(moonSeed(p.seed, k));
        // (its own turns, or, in a lane too close to pass in, the lane's first moon's: moonLanes.js)
        expect(p.moonList.slice(0, k + 1).map((o) => revsFor(o.orbit))).toContain(m.revs);
        expect(m.phase).toBeGreaterThanOrEqual(0);
        expect(m.phase).toBeLessThan(2 * Math.PI);
        expect(Math.abs(m.tilt)).toBeLessThanOrEqual(0.35);
        expect(m.radius).toBeGreaterThanOrEqual(3);
        expect(m.radius).toBeLessThanOrEqual(0.25 * p.radius + 3);
      });
    }
    expect(moons).toBeGreaterThan(100);
  });
  it("holds the full satellite system in the flight grid", () => {
    for (const [, p] of planets) expect(p.moonList.slice(0, p.moons).every((m) => m.orbit <= 4.4 * p.radius)).toBe(true);
  });
  it("mines out about one moon in ten, from a stream of its own", () => {
    const all = planets.flatMap(([, p]) => p.moonList);
    const share = all.filter((m) => m.mined).length / all.length;
    expect(share).toBeGreaterThan(MINED / 2);
    expect(share).toBeLessThan(MINED * 2);
  });
  it("keeps the orbits rising, clear of the planet and its rings", () => {
    for (const [, p] of planets) {
      let last = Math.max(1.8 * p.radius, p.ringBand ? p.ringBand.outer : 0);
      for (const m of p.moonList) {
        expect(m.orbit).toBeGreaterThan(last);
        last = m.orbit;
      }
      expect(last).toBeLessThanOrEqual((p.type === "gas" || p.type === "ringed" ? OUTER.to : 4.4) * p.radius);
    }
  });
  it("is icier round cold planets", () => {
    const share = (types) => {
      const ms = planets
        .filter(([, p]) => types.includes(p.type))
        .flatMap(([, p]) => p.moonList);
      return ms.filter((m) => m.type === "icy").length / ms.length;
    };
    expect(share(["ice", "gas", "ringed"])).toBeGreaterThan(
      share(["rock", "lava", "desert"]),
    );
  });
  it("is pure", () => {
    const [, p] = planets.find(([, q]) => q.moons > 1);
    expect(moonsOf(p)).toEqual(moonsOf(p));
    expect(moonsOf(p)).toEqual(p.moonList);
  });
});

describe("ringBandOf", () => {
  it("is null unless the planet has rings, else within 1.3 to 2.4 radii", () => {
    for (const [, p] of planets) {
      const b = ringBandOf(p);
      if (!p.rings) expect(b).toBeNull();
      else {
        expect(b.inner).toBeGreaterThanOrEqual(1.3 * p.radius);
        expect(b.inner).toBeLessThan(b.outer);
        expect(b.outer).toBeLessThanOrEqual(2.4 * p.radius);
      }
    }
    expect(planets.some(([, p]) => p.rings)).toBe(true);
  });
});

describe("planets, formed by their star's light", () => {
  const ROSTER_SYSTEMS = new Set(SEEDED_EXPANSE.map(([id]) => id.slice(0, id.lastIndexOf(":"))));
  const wide = systems.filter((s) => !ROSTER_SYSTEMS.has(s.id.toLowerCase()) && !s.id.startsWith("E:0,0:"));
  // (a system too wide for WIDE_MAX even at its tightest is drawn in towards its slots, and its planets stand closer: a few in a thousand)
  const drawnIn = (s) => s.reach > WIDE_MAX - 1;
  const laid = wide.filter((s) => !drawnIn(s));
  const GIANTS = new Set(["gas", "ringed"]);

  it("stands each planet its whole reach, its neighbour's and 40 more clear of the one inside it, the first four or more star sizes out", () => {
    let pairs = 0;
    for (const s of wide) expect(s.reach, s.id).toBeLessThanOrEqual(WIDE_MAX + 1e-6);
    expect(laid.length).toBeGreaterThan(0.99 * wide.length);
    for (const s of laid) {
      const [first] = s.planets;
      if (first) {
        expect(first.orbit, first.id).toBeGreaterThanOrEqual(LAW.first[0] * s.star.size - 1e-6);
        expect(first.orbit, first.id).toBeGreaterThanOrEqual(s.star.size + extentOf(first) + LAW.clear - 1e-6);
      }
      for (let j = 1; j < s.planets.length; j++) {
        const [a, b] = [s.planets[j - 1], s.planets[j]];
        pairs++;
        expect(b.orbit - a.orbit, b.id).toBeGreaterThanOrEqual(extentOf(a) + extentOf(b) + 40 - 1e-6);
      }
    }
    expect(pairs).toBeGreaterThan(300);
  });
  it("lays out the physical orbits in order and reserves extra space for the widest systems", () => {
    const steps = [];
    for (const s of laid) {
      const host = lookup(s.address);
      expect(s.planets.length).toBe(host.planets.length);
      for (let j = 1; j < s.planets.length; j++) {
        expect(host.planets[j].axis).toBeGreaterThan(host.planets[j - 1].axis);
        steps.push(s.planets[j].orbit / s.planets[j - 1].orbit);
      }
    }
    expect(Math.min(...steps)).toBeGreaterThan(1);
    expect(Math.max(...steps)).toBeGreaterThan(1.5);
  });
  it("forms each world by its star’s physical light before compressing the orbits", () => {
    const fluxes = { lava: [], wet: [], ice: [] };
    for (const s of laid) {
      const host = lookup(s.address);
      for (const [i, p] of s.planets.entries()) {
        const body = host.planets[i];
        expect(p.type).toBe(familyOf(body));
        expect(body.flux).toBeCloseTo(host.luminosity / body.axis ** 2, 8);
        if (GIANTS.has(p.type)) expect(p.radius, p.id).toBeLessThanOrEqual(Math.round(GIANT.most * s.star.size));
        if (p.type === "lava") fluxes.lava.push(body.flux);
        if (body.k === 1) fluxes.wet.push(body.flux);
        if (body.k === 6) fluxes.ice.push(body.flux);
      }
    }
    const median = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
    expect(median(fluxes.lava)).toBeGreaterThan(median(fluxes.wet));
    expect(median(fluxes.wet)).toBeGreaterThan(median(fluxes.ice));
  });
  it("sets each system’s claim by its actual planets and moons", () => {
    for (const s of wide) {
      expect(s.claim).toBe(systemClaim(s));
      expect(s.claim).toBe(s.reach);
      for (const p of s.planets) {
        expect(p.slot).toBeUndefined();
        expect(Math.hypot(p.at[0] - s.at[0], p.at[2] - s.at[2])).toBeCloseTo(p.orbit, 6);
      }
    }
  });
  it("measures the reach of a planet by its rings and last moon", () => {
    for (const [, p] of planets) {
      const last = p.moonList.at(-1);
      expect(lastReach(p), p.id).toBe(Math.max(p.radius, p.ringBand ? p.ringBand.outer : 0, last ? last.orbit + last.radius : 0));
    }
  });
  it("gives the roster and the Core the same claim as their reach", () => {
    const kept = systems.filter((s) => ROSTER_SYSTEMS.has(s.id.toLowerCase()));
    expect(kept.length).toBe(ROSTER_SYSTEMS.size);
    for (const s of kept) {
      for (const p of s.planets) expect(p.slot, p.id).toBeUndefined();
      expect(s.claim).toBe(s.reach);
    }
    for (const s of addBodies(makeSector(UNIVERSE, 0, 0)).systems) for (const p of s.planets) expect(p.slot, p.id).toBeUndefined();
  });
});

describe("systemReach", () => {
  it("covers the star, every planet, its rings and its last moon", () => {
    for (const s of systems) {
      expect(s.reach).toBe(systemReach(s));
      expect(s.reach).toBeGreaterThanOrEqual(s.star.size * 3);
      for (const p of s.planets) {
        const last = p.moonList.at(-1);
        const out = Math.max(
          p.radius,
          p.ringBand ? p.ringBand.outer : 0,
          last ? last.orbit + last.radius : 0,
        );
        expect(s.reach).toBeGreaterThanOrEqual(p.orbit + out);
      }
    }
  });
});

describe("the roster's seeded planets", () => {
  it("keep their moons as they were: none added, none mined", () => {
    const sector = addBodies(makeSector(UNIVERSE, 1, 0));
    for (const s of sector.systems) for (const p of s.planets) {
      if (!["e:1,0:0:0", "e:1,0:0:1", "e:1,0:2:0"].includes(p.id.toLowerCase())) continue;
      expect(p.moonList).toHaveLength(p.moons);
      expect(p.moonList.some((m) => m.mined)).toBe(false);
    }
  });
});

describe("addBodies, handed the moons planetsOf made", () => {
  it("gives each planet the moons and ring moonsOf and ringBandOf would, and fresh ones a second time", () => {
    for (const [, p] of planets) {
      expect(p.moonList).toEqual(moonsOf(p));
      expect(p.ringBand).toEqual(ringBandOf(p));
    }
    const sector = makeSector(UNIVERSE, 2, -1);
    const once = addBodies(sector).systems.flatMap((s) => s.planets);
    const again = addBodies(sector).systems.flatMap((s) => s.planets);
    expect(again).toEqual(once);
    once.forEach((p, k) => expect(again[k].moonList).not.toBe(p.moonList));
  });
});

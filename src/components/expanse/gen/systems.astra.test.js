// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
import { vi } from 'vitest';
vi.mock('../../../lib/space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));

import { describe, expect, it } from "vitest";
import { SEEDED_EXPANSE } from "../../../lib/space/worldTables.js";
import { PRINTED, plainSector } from "./fixtures/fingerprint";
import { revsFor } from "./orbits";
import { UNIVERSE, hash64, moonSeed, sectorSeed, sectorSeedOf } from "./seed";
import { makeSector } from "./sector";
import { LAW, MINED, OUTER, WIDE_MAX, addBodies, lastReach, moonsOf, ringBandOf, systemClaim, systemReach } from "./systems";
import { extentOf } from "./extent";
import { lookup } from "../../../astra/expedition.js";
import { addressOf, worldOf } from "../../../lib/space/world.js";
import { moonRadiusOf, moonTypeOf, radiusOf, typeOf } from "./astraBodies";

const raw = PRINTED.map(([sx, sz]) => makeSector(UNIVERSE, sx, sz));
const made = raw.map(addBodies);
const systems = made.flatMap((s) => s.systems);
const planets = systems.flatMap((s) => s.planets.map((p) => [s, p]));
// (the old law's bodies a row keeps, unlisted, where its bodies are Astra's, made when first read: everything the
// generator places round a system is placed by these, since 2026-12-15)
const oldOf = (s) => s.oldPlanets ?? s.planets;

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
    // (by the old law's bodies a row keeps: the bodies it lists are Astra's, made when first read, 2026-12-15)
    made.forEach((m, n) => {
      expect(plainSector({ ...m, systems: m.systems.map((y) => ({ ...y, planets: oldOf(y) })) })).toEqual(plainSector(raw[n]));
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
  it("makes the moons Astra’s planet has, each Astra’s moon in name, kind and size, laid in the planet’s span", () => {
    // (rewritten 2026-12-15: the bodies are Astra's, the owner's “replace tilakpatells logic for astra for world
    // generation completely”: a planet has the moons its Astra world has, none more, where it had the old law's
    // count and a giant 0 to 3 outer ones; they are laid in the span they always were)
    let moons = 0;
    for (const [, p] of planets) {
      const world = lookup(p.astra);
      expect(p.moonList.length, p.id).toBe(world.moons?.length ?? 0);
      p.moonList.forEach((m, k) => {
        const w = world.moons[k];
        moons++;
        expect(m.id).toBe(`${p.id}:${k}`);
        expect(m.k).toBe(k);
        expect(m.astra).toBe(w.id);
        expect(m.name).toBe(w.name);
        expect(m.type).toBe(moonTypeOf(w));
        expect(m.radius).toBe(moonRadiusOf(w));
        expect(m.seed).toBe(moonSeed(p.seed, k));
        expect(p.moonList.slice(0, k + 1).map((o) => revsFor(o.orbit))).toContain(m.revs);
        expect(m.phase).toBeGreaterThanOrEqual(0);
        expect(m.phase).toBeLessThan(2 * Math.PI);
        expect(Math.abs(m.tilt)).toBeLessThanOrEqual(0.35);
        expect(m.radius).toBeGreaterThanOrEqual(3);
        expect(m.radius).toBeLessThanOrEqual(0.25 * p.radius + 3);
        expect(m.orbit).toBeLessThanOrEqual(4.4 * p.radius);
      });
    }
    expect(moons).toBeGreaterThan(50);
  });
  it("keeps the moons it had before a giant's outer ones, as they were", () => {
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

  it("stands each planet its whole reach, its neighbour's and 40 more clear of the one inside it, the first four or more star sizes out", () => {
    // (rewritten 2026-12-15: a system's Astra planets are laid by the law within the room round it; where the law's
    // step can't fit them, a system is packed, every body its whole reach and the law's least clear of the next,
    // its moons drawn in where even that is too wide: those keep clear of each other, not the law's first orbit)
    let pairs = 0;
    const byLaw = wide.filter((s) => !s.planets.some((p) => p.packed));
    expect(byLaw.length).toBeGreaterThan(0.5 * wide.length);
    for (const s of byLaw) {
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
    // and every system's planets clear of each other, packed or not, within the room it is held to: all but a few
    // (measured 1.5 in a hundred over eight sectors: an Astra system of many planets where the old law left little
    // room, packed as close as its bodies go, its moons drawn in to the least, and wider still)
    let over = 0;
    for (const s of wide) {
      if (s.planets.some((p) => p.orbit + extentOf(p) > Math.max(s.reach, s.room ?? 0) + 1e-6)) over++;
      for (let j = 1; j < s.planets.length; j++) expect(s.planets[j].orbit - s.planets[j - 1].orbit, s.planets[j].id).toBeGreaterThan(extentOf(s.planets[j]) + extentOf(s.planets[j - 1]));
    }
    // (these rows are makeSector's with addBodies alone, no room measured round them, so held to the old reach: 3.3 in
    // a hundred past it; a sector's rows, room and all, 1.5: astraLazy.test.js)
    expect(over).toBeLessThanOrEqual(0.04 * wide.length);
    expect(pairs).toBeGreaterThan(300);
  });
  it("widens the gaps outward, by the law's step: each orbit a share further than the one inside it", () => {
    const steps = laid.flatMap((s) => s.planets.slice(1).map((p, j) => p.orbit / s.planets[j].orbit));
    const at = (f) => [...steps].sort((x, y) => x - y)[Math.floor(f * steps.length)];
    expect(at(0.1)).toBeGreaterThan(LAW.least - 0.05);
    expect(at(0.5)).toBeGreaterThan(LAW.spread[0]);
    expect(at(0.5)).toBeLessThan(LAW.spread[1]);
    // (and so the gaps grow: a system's last gap is wider than its first)
    const grows = laid.filter((s) => s.planets.length >= 4).map((s) => {
      const o = s.planets.map((p) => p.orbit);
      return o.at(-1) - o.at(-2) > o[1] - o[0];
    });
    // (not every one: a giant's moons can hold the gap past it wider than the law's)
    expect(grows.filter(Boolean).length).toBeGreaterThan(0.75 * grows.length);
  });
  it("makes each planet the world Astra makes at its address: its kind, its size by the map's law, its name and rings", () => {
    // (rewritten 2026-12-15: a planet was the kind that forms where the site's law lays it, by its star's light;
    // it is Astra's world now, formed by Astra's own physics at its real orbit, and the map draws that world)
    let n = 0;
    for (const s of systems) {
      expect(s.planets.length, s.id).toBe(lookup(addressOf(s.id)).planets.length);
      s.planets.forEach((p, j) => {
        const world = lookup(p.astra);
        n++;
        expect(p.astra).toBe(`${addressOf(s.id)}:${j}`);
        expect(worldOf(p.id)).toBe(world);
        expect(p.type).toBe(typeOf(world));
        expect(p.radius).toBe(radiusOf(world));
        expect(p.name).toBe(world.name);
        expect(p.rings).toBe(!!world.rings);
      });
    }
    expect(n).toBeGreaterThan(300);
  });
  it("keeps the old law's bodies on the row, and a system's claim is its reach by those, every planet its slot", () => {
    // (rewritten 2026-12-15: the old law's bodies, which the claim, the station's pole and everything round a system
    // are placed by, stay on the row where its listed bodies are Astra's)
    let moved = 0;
    for (const s of wide) {
      expect(s.claim).toBe(systemClaim(s));
      let claim = 3 * s.star.size;
      oldOf(s).forEach((p, j) => {
        moved++;
        if (!j) expect(p.slot).toBe(3 * s.star.size);
        else expect(p.slot).toBeGreaterThan(oldOf(s)[j - 1].slot);
        expect(p.slot).toBeLessThanOrEqual(2600);
        expect(p.slotReach).toBeGreaterThanOrEqual(18);
        claim = Math.max(claim, p.slot + p.slotReach);
      });
      expect(s.claim).toBe(claim);
      for (const p of s.planets) expect(Math.hypot(p.at[0] - s.at[0], p.at[2] - s.at[2])).toBeCloseTo(p.orbit, 6);
    }
    expect(moved).toBeGreaterThan(200);
  });
  it("measures the old law's planet by its last moon's draws as systemReach measures it with all its moons made", () => {
    for (const [, p] of planets) {
      const last = p.moonList.at(-1);
      expect(lastReach(p), p.id).toBe(Math.max(p.radius, p.ringBand ? p.ringBand.outer : 0, last ? last.orbit + last.radius : 0));
    }
  });
  it("makes the roster's systems and the Core's own sector Astra's too, their claims the old law's reach as it was", () => {
    // (rewritten 2026-12-15: these kept the old law's planets whole, so the hand-made places and the arrival's sight
    // stood clear of the reach they had; their listed planets are Astra's now, like every generated world, and their
    // claim and reach are their old law's bodies', which they keep on the row: no slot, the claim the reach)
    const kept = systems.filter((s) => ROSTER_SYSTEMS.has(s.id.toLowerCase()));
    expect(kept.length).toBe(ROSTER_SYSTEMS.size);
    const core = addBodies(makeSector(UNIVERSE, 0, 0)).systems;
    for (const s of [...kept, ...core]) {
      for (const p of oldOf(s)) expect(p.slot, p.id).toBeUndefined();
      expect(s.claim).toBe(s.reach);
      for (const p of s.planets) expect(p.astra, p.id).toBe(`${addressOf(s.id)}:${p.id.split(":").at(-1)}`);
    }
  });
});

describe("systemReach", () => {
  it("covers the star, every planet, its rings and its last moon", () => {
    // (rewritten 2026-12-15: a row's reach is its old law's bodies', which everything round it is placed by; its
    // Astra planets are laid within it, or within the room round it where that is further: astraLazy.test.js)
    let over = 0;
    for (const s of systems) {
      expect(s.reach).toBe(systemReach({ ...s, planets: oldOf(s) }));
      expect(s.reach).toBeGreaterThanOrEqual(s.star.size * 3);
      let past = false;
      for (const p of s.planets) {
        const last = p.moonList.at(-1);
        const out = Math.max(p.radius, p.ringBand ? p.ringBand.outer : 0, last ? last.orbit + last.radius : 0);
        if (p.orbit + out > Math.max(s.reach, s.room ?? 0) + 1e-6) past = true;
      }
      if (past) over++;
    }
    // (all but a few: see the law's test above)
    expect(over).toBeLessThanOrEqual(0.04 * systems.length);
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
  it("gives each planet the moons and ring moonsOf and ringBandOf would; the old law's fresh a second time, Astra's the same", () => {
    for (const [, p] of planets) {
      expect(p.moonList).toEqual(moonsOf(p));
      expect(p.ringBand).toEqual(ringBandOf(p));
    }
    const sector = makeSector(UNIVERSE, 2, -1);
    const a = addBodies(sector).systems;
    const b = addBodies(sector).systems;
    const once = a.flatMap(oldOf);
    const again = b.flatMap(oldOf);
    expect(again).toEqual(once);
    once.forEach((p, k) => expect(again[k].moonList).not.toBe(p.moonList));
    // (rewritten 2026-12-15: a system's Astra bodies are made once, by its address and seed, the orchestrator's
    // ruling: read again, they are the same)
    a.forEach((s, k) => expect(b[k].planets).toBe(s.planets));
  });
});

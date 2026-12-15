import { describe, expect, it } from "vitest";
import * as THREE from "three";
import {
  DIRECT_FROM,
  REFLECT_FROM,
  TRACE,
  TRACED,
  TRACE_DIRECT,
  TRACE_PARS,
  TRACE_REFLECT,
  castersFor,
  cover,
  keyFix,
  lobeOf,
  reflectAt,
  shadeAt,
} from "./traced";

const near = (a, b, eps = 1e-9) => a.every((v, i) => Math.abs(v - b[i]) < eps);

describe("a disc over a disc", () => {
  it("hides none apart, all behind a bigger one, its own area inside a smaller", () => {
    expect(cover(0.1, 0.1, 0.25)).toBe(0);
    expect(cover(0.1, 0.3, 0.05)).toBe(1);
    expect(cover(0.2, 0.1, 0.02)).toBeCloseTo(0.25, 12);
  });
  it("hides more as the two come together, and never leaves 0 … 1", () => {
    let last = -1;
    for (let d = 0.3; d >= 0; d -= 0.01) {
      const k = cover(0.1, 0.12, d);
      expect(k).toBeGreaterThanOrEqual(last - 1e-12);
      expect(k).toBeGreaterThanOrEqual(0);
      expect(k).toBeLessThanOrEqual(1);
      last = k;
    }
  });
});

describe("the key’s shadow, traced from a point", () => {
  const star = { at: [0, 0, 0], r: 10 };
  const moon = { at: [1000, 0, 0], r: 40, air: null, ring: 0 };
  it("is dark straight behind a world that hides the whole star, and whole beside it", () => {
    expect(near(shadeAt([1100, 0, 0], star, [moon]), [0, 0, 0])).toBe(true);
    expect(near(shadeAt([1100, 200, 0], star, [moon]), [1, 1, 1])).toBe(true);
    expect(near(shadeAt([900, 0, 0], star, [moon]), [1, 1, 1])).toBe(true); // (between the star and the world)
  });
  it("lets a world with air bend its ring of sunsets into its umbra", () => {
    const aired = { ...moon, air: [1, 0.4, 0.2], ring: 0.06 };
    expect(
      near(shadeAt([1100, 0, 0], star, [aired]), [0.06, 0.024, 0.012]),
    ).toBe(true);
  });
  it("falls off across the penumbra, every channel a share", () => {
    let last = -1;
    for (let y = 0; y <= 80; y += 4) {
      const [g] = shadeAt([1400, y, 0], star, [moon]);
      expect(g).toBeGreaterThanOrEqual(last - 1e-12);
      expect(g).toBeLessThanOrEqual(1);
      last = g;
    }
    expect(last).toBe(1);
  });
  it("takes the deepest of the worlds, and leaves out one past the star, an empty slot and one the point is in", () => {
    const far = { at: [-500, 0, 0], r: 400, air: null, ring: 0 };
    expect(
      near(
        shadeAt([1100, 0, 0], star, [far, null, { at: [0, 0, 0], r: 0 }, moon]),
        [0, 0, 0],
      ),
    ).toBe(true);
    expect(near(shadeAt([1010, 0, 0], star, [moon]), [1, 1, 1])).toBe(true);
  });
});

describe("the key at the ship, made whole again", () => {
  it("undoes the shadow found there, never by more than TRACE.most", () => {
    expect(keyFix([0.5, 0.25, 1])).toEqual([2, 4, 1]);
    expect(keyFix([0, 0, 0])).toEqual([TRACE.most, TRACE.most, TRACE.most]);
    for (const s of [0.06, 0.3, 0.99])
      expect(keyFix([s, s, s])[0] * s).toBeCloseTo(1, 12);
  });
});

describe("a world traced into a reflection", () => {
  const world = {
    at: [0, 0, -100],
    r: 20,
    sun: [0, 0, 1],
    tone: [0.2, 0.4, 0.6],
  };
  const env = [0.01, 0.01, 0.01];
  it("a mirror looking at its lit side sees it, and its night side all but dark", () => {
    expect(
      near(
        reflectAt(env, [0, 0, 0], [0, 0, -1], 0, [world]),
        world.tone.map((t) => t * (1 + TRACE.night)),
      ),
    ).toBe(true);
    const night = reflectAt(env, [0, 0, 0], [0, 0, -1], 0, [
      { ...world, sun: [0, 0, -1] },
    ]);
    expect(
      near(
        night,
        world.tone.map((t) => t * TRACE.night),
      ),
    ).toBe(true);
  });
  it("a ray past it sees what the probe saw, and a rough face the probe alone", () => {
    expect(reflectAt(env, [0, 0, 0], [0, 1, 0], 0, [world])).toEqual(env);
    expect(
      reflectAt(env, [0, 0, 0], [0, 0, -1], TRACE.rough + 0.01, [world]),
    ).toBe(env);
  });
  it("blurs by the roughness: a wider cone takes a smaller share of the world", () => {
    const k = (rough) =>
      reflectAt([0, 0, 0], [0, 0, 0], [0, 0, -1], rough, [
        { ...world, r: 5 },
      ])[2];
    expect(k(0.3)).toBeLessThan(k(0.05));
    expect(k(0.6)).toBeLessThan(k(0.3));
    expect(lobeOf(0)).toBe(TRACE.lobe.least);
  });
  it("lays a nearer world over a further one", () => {
    const nearer = { at: [0, 0, -50], r: 20, sun: [0, 0, 1], tone: [1, 0, 0] };
    expect(
      reflectAt(env, [0, 0, 0], [0, 0, -1], 0, [nearer, world])[0],
    ).toBeCloseTo(1 + TRACE.night, 12);
  });
});

describe("the GLSL", () => {
  it("hangs on lines this three has, and carries TRACE’s numbers", () => {
    expect(THREE.ShaderChunk.lights_fragment_begin).toContain(DIRECT_FROM);
    expect(THREE.ShaderChunk.lights_fragment_maps).toContain(REFLECT_FROM);
    expect(TRACE_DIRECT).toContain("uSlKeyFix * slEclipse( geometryPosition )");
    expect(TRACE_REFLECT).toContain("slTraced( iblRadiance");
    expect(TRACE_PARS).toContain(`#define SL_CASTERS ${TRACE.casters}`);
    expect(TRACE_PARS).toContain(TRACE.rough.toFixed(3));
    expect(TRACE_PARS).toContain(TRACE.night.toFixed(4));
  });
  it("declares a uniform for each it reads, as many worlds as TRACE says, off till turned on", () => {
    for (const name of Object.keys(TRACED))
      expect(TRACE_PARS).toContain(` ${name}`);
    expect(TRACED.uSlWorld.value).toHaveLength(TRACE.casters);
    expect(TRACED.uSlTrace.value.toArray()).toEqual([0, 0]);
  });
});

describe("how many worlds a point is traced against", () => {
  it("every level traces, fewer on a weaker one, by touch and down the pace, never none", () => {
    expect(["low", "mid", "high", "ultra"].map((d) => castersFor(d))).toEqual([1, 2, 3, 3]);
    expect(castersFor("unknown")).toBe(TRACE.tier.low);
    expect(castersFor("ultra", { touch: true })).toBe(TRACE.touch);
    expect([0, 1, 2, 3, 9].map((step) => castersFor("ultra", { step }))).toEqual([3, 2, 1, 1, 1]);
    expect(castersFor("low", { touch: true, step: 5 })).toBe(1);
    for (const d of Object.keys(TRACE.tier)) expect(castersFor(d)).toBeLessThanOrEqual(TRACE.casters);
  });
});

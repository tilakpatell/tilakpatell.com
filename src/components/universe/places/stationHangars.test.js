import { describe, expect, it } from "vitest";
import { createHull } from "../../../lib/three/hull/build";
import { HANGARS, hangarBay } from "./stationHangars";
import { TILE } from "./stationLook";
import { PLANS, buildStation, planMouth } from "./stationPlans";

const OPTS = { w: 20, hgt: 9, depth: 24, wall: 3 };
const built = (kind, detail = 1) => {
  const h = createHull({ detail, texel: 1 / TILE, seed: "hangar" });
  const mouth = hangarBay(h, kind, OPTS);
  return { mouth, ...h.done() };
};

describe("each station kind has a hangar of its own", () => {
  const bare = built(null);
  const kinds = Object.keys(HANGARS);

  it("covers the eight kinds of station", () => {
    expect(kinds.sort()).toEqual([
      "farming",
      "frontier",
      "grave",
      "haven",
      "industry",
      "military",
      "mining",
      "research",
    ]);
  });

  it("keeps the mouth where the bare bay has it, so docking is unchanged", () => {
    for (const kind of kinds) {
      const { mouth } = built(kind);
      expect(mouth.at).toEqual(bare.mouth.at);
      expect(mouth.face).toEqual(bare.mouth.face);
      expect(mouth.r).toBe(bare.mouth.r);
      expect(Object.keys(mouth).sort()).toEqual(["at", "face", "r"]);
    }
  });

  it("fits out the room: each kind adds its own parts, and no two are alike", () => {
    const counts = new Set();
    for (const kind of kinds) {
      const one = built(kind);
      expect(one.slots.bay.position.length, kind).toBeGreaterThan(
        bare.slots.bay.position.length,
      );
      counts.add(one.triangles);
    }
    expect(counts.size).toBe(kinds.length);
  });

  it("stays light: a fit-out is under a fifth of a hangar again, and the light cut leaves the small parts out", () => {
    for (const kind of kinds) {
      const whole = built(kind);
      expect(whole.triangles - bare.triangles, kind).toBeLessThan(
        bare.triangles * 0.2 + 6000,
      );
      expect(built(kind, 0.5).triangles, kind).toBeLessThan(whole.triangles);
    }
  });

  it("stays in the shell’s box: nothing reaches past its sides, only the hood and the door’s drum out over the mouth", () => {
    for (const kind of kinds) {
      const { bounds } = built(kind);
      expect(bounds.max[0], kind).toBeLessThanOrEqual(
        bare.bounds.max[0] + 1e-6,
      );
      expect(bounds.min[0], kind).toBeGreaterThanOrEqual(
        bare.bounds.min[0] - 1e-6,
      );
      expect(bounds.min[1], kind).toBeGreaterThanOrEqual(
        bare.bounds.min[1] - 1e-6,
      );
      expect(bounds.min[2], kind).toBeGreaterThanOrEqual(
        bare.bounds.min[2] - 1e-6,
      );
      expect(bounds.max[2], kind).toBeLessThanOrEqual(4.5);
      expect(bounds.max[1], kind).toBeLessThanOrEqual(8.7); // (the roller door's drum over the lintel)
    }
  });

  it("leaves every planned station whole: a mouth, and its plan in the hero budget", () => {
    for (const model of Object.keys(PLANS)) {
      const s = buildStation(model);
      expect(s.mouth, model).toEqual(planMouth(model));
      expect(s.triangles, model).toBeLessThanOrEqual(200000);
    }
  });
});

import { describe, expect, it } from "vitest";
import { FINISH, roleOf } from "./dress.mjs";

describe("a soldier’s finishes", () => {
  it("reads what each of build.py’s materials is", () => {
    expect(roleOf("UpperBody_M_Plastic")).toEqual({
      maps: "UpperBody_M",
      finish: "plastic",
    });
    expect(roleOf("UpperBody_M")).toEqual({
      maps: "UpperBody_M",
      finish: null,
    });
    expect(roleOf("M_body_Plastic_Bend")).toEqual({
      maps: "M_body",
      finish: "plastic",
    });
    expect(roleOf("Lens_Glass")).toEqual({ maps: null, finish: "glass" });
    expect(roleOf("Recess_Dark")).toEqual({ maps: null, finish: "recess" });
  });

  it("puts a clear coat on the plastic and the glass, none on the cloth, and draws the plastic’s inside", () => {
    expect(FINISH.plastic).toMatchObject({ clearcoat: 1, doubleSided: true });
    expect(FINISH.plastic.clearcoatRoughness).toBeLessThan(0.1);
    expect(FINISH.glass.clearcoat).toBe(1);
    expect(FINISH.glass.color.slice(0, 3).every((c) => c < 0.02)).toBe(true);
    expect(FINISH.recess.clearcoat).toBeUndefined();
  });
});

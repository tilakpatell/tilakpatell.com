import { describe, expect, it } from "vitest";
import { CUTS, cutArgs, FINISH, LADDER, pickError, roleOf } from "./dress.mjs";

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

  it("cuts for distance at four sizes, each with its maps made smaller", () => {
    expect(CUTS.map((c) => [c.name, c.triangles, c.maps])).toEqual([
      ["lod1", 40000, 2048],
      ["lod2", 15000, 1024],
      ["lod3", 5000, 512],
      ["lod4", 1200, 256],
    ]);
    const a = cutArgs("in.png.glb", "out/stormtrooper.glb", 88501, CUTS[1]);
    expect(a.slice(0, 4)).toEqual([
      "-i",
      "in.png.glb",
      "-o",
      "out/stormtrooper.lod2.glb",
    ]);
    expect(a[a.indexOf("-si") + 1]).toBe((15000 / 88501).toFixed(4));
    // (never the sloppy simplifier: it ignores the seams and smears the black cloth across the white plates)
    for (const c of CUTS)
      expect(cutArgs("a", "b.glb", 88501, c)).not.toContain("-sa");
    // (below 40,000: a seam crossed only where the maps on its two sides agree, with a looser error)
    expect(a).toContain("-sp");
    expect(a[a.indexOf("-se") + 1]).toBe("0.05"); // (the error found for it, 0.05 when none is given)
    expect(cutArgs("a", "b.glb", 88501, CUTS[3], 0.3)).toContain("0.3");
    expect(a[a.indexOf("-tl") + 1]).toBe("1024");
    expect(cutArgs("a", "b.glb", 88501, CUTS[0])).not.toContain("-sp");
  });

  it("finds each cut the error that lands nearest its mark, keeping every part where it can", () => {
    expect(LADDER[0]).toBeLessThan(LADDER.at(-1));
    // (a fixed error landed the stormtrooper's 5k cut on 8,934 and its 1.2k on 246)
    const trials = [
      { error: 0.05, triangles: 17800, parts: 9 },
      { error: 0.2, triangles: 5917, parts: 9 },
      { error: 0.3, triangles: 4700, parts: 7 },
      { error: 0.5, triangles: 2622, parts: 7 },
    ];
    expect(pickError(trials, 5000, 9)).toBe(0.2); // (4,700 is nearer, but loses the lenses)
    expect(pickError(trials, 2600, 9)).toBe(0.5); // (none with every part within reach: the nearest)
  });
});

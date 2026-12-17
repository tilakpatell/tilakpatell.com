import { describe, expect, it } from "vitest";
import { BODIES } from "../../src/lib/cast/bodies.js";
import {
  BUCKET,
  PREFIX,
  importOpts,
  problems,
  readLibrary,
  sha256,
} from "./library.mjs";

describe("the soldiers’ library", () => {
  it("its rows are good: kinds of their own, manifest names, nothing of the sequel era, none the site has", () => {
    expect(
      problems(readLibrary(), { taken: new Set(Object.keys(BODIES)) }),
    ).toEqual([]);
  });

  it("finds a twice-named kind, a sequel-era part, a taken kind and a name the manifest lacks", () => {
    const rows = [
      {
        kind: "a",
        as: "x",
        body: "characters/x_mesh",
        parts: ["characters/d_assault_newera_01_mesh"],
      },
      { kind: "a", as: "x", body: "characters/y_mesh" },
      { kind: "stormtrooper", as: "x", body: "characters/z_mesh" },
    ];
    expect(
      problems(rows, {
        taken: new Set(["stormtrooper"]),
        known: new Set([
          "characters/x_mesh",
          "characters/d_assault_newera_01_mesh",
          "characters/z_mesh",
        ]),
      }),
    ).toEqual([
      "a: characters/d_assault_newera_01_mesh is sequel-era",
      "a: twice",
      "a: characters/y_mesh is not in the manifest",
      "stormtrooper: the site has it already (bodies.js)",
    ]);
  });

  it("imports at full fidelity, rigged, joined, its credits beside the files and no catalogue row", () => {
    const o = importOpts(
      {
        kind: "arctrooper",
        as: "ARC",
        body: "b",
        parts: ["p1", "p2"],
        far: true,
      },
      { root: "/r", out: "/o" },
    );
    expect(o).toMatchObject({
      kind: "arctrooper",
      rig: true,
      crew: true,
      full: true,
      join: true,
      far: true,
      parts: "p1,p2",
      root: "/r",
      out: "/o",
      catalog: false,
    });
    expect(o.credits.replace(/\\/g, "/")).toBe("/o/credits.json");
    expect(
      importOpts(
        { kind: "x", as: "x", body: "b", parts: [] },
        { root: "/r", out: "/o" },
      ),
    ).not.toHaveProperty("parts");
  });

  it("goes to the private bucket only, under a prefix of its own", () => {
    expect(BUCKET).toBe("bf2017-assets");
    expect(PREFIX).toBe("characters/library/v1/");
    expect(sha256(Buffer.from("abc"))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});

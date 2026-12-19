import { describe, expect, it } from "vitest";
import { servedAt } from "./sheet.mjs";

describe("the sheet’s files", () => {
  const roots = { game: "C:/x/web", library: "C:/lib" };
  it("serves a file under a root at that root’s name", () => {
    expect(servedAt("C:/x/web/models/a/b.glb", roots)).toBe(
      "/game/models/a/b.glb",
    );
    expect(servedAt("C:/lib/work/s.glb", roots)).toBe("/library/work/s.glb");
  });
  it("serves nothing outside the roots", () => {
    expect(servedAt("C:/x/other.glb", roots)).toBeNull();
    expect(servedAt("C:/x/web/../secret.env", roots)).toBeNull();
    expect(servedAt("D:/web/a.glb", roots)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import {
  SCANS,
  SCAN_SIZE,
  cardBytes,
  costOf,
  isScanned,
  pxPerMetre,
  scanRepeats,
  scanUrl,
  scanUrls,
} from "./scanned";
import * as THREE from "three";
import { SURFACES, createMaps } from "./maps";
import { createLibrary } from "./library";

describe("the scanned surfaces", () => {
  it("each stands in for a painted surface, keeps its layout and lays its scan a whole number of times", () => {
    for (const [name, s] of Object.entries(SCANS)) {
      expect(SURFACES[s.from], name).toBeTruthy();
      // (his layout repeats a whole number of times in the bake's tile)
      expect(
        Number.isInteger(Math.round((s.tile / s.his) * 1e6) / 1e6),
        name,
      ).toBe(true);
      const n = scanRepeats(s);
      expect(n, name).toBeGreaterThanOrEqual(1);
      // (laid at its stated size, or within a quarter of it, said so in the row)
      expect(
        Math.abs(s.tile / n / s.source.metres - 1),
        name,
      ).toBeLessThanOrEqual(0.25);
      expect(s.source.licence).toBe("CC0");
      expect(s.source.native).toBeGreaterThanOrEqual(4096);
    }
  });

  it("a name is scanned only when it is a row", () => {
    expect(isScanned("sDeck")).toBe(true);
    expect(isScanned("deck")).toBe(false);
  });

  it("every level takes the same set, at the hull’s sizes", () => {
    expect(SCAN_SIZE).toEqual({
      low: "1k",
      mid: "2k",
      high: "4k",
      ultra: "4k",
    });
    expect(scanUrl("sDeck", "color", "low", "https://b.example/")).toBe(
      "https://b.example/station-kit/surfaces/v1/sDeck-color-1k.ktx2",
    );
    expect(scanUrl("sDeck", "arm", "ultra", "")).toBe(
      "/station-kit/surfaces/v1/sDeck-arm-4k.ktx2",
    );
    expect(scanUrls(["sDeck"], "mid", "")).toEqual(
      ["color", "normal", "arm"].map(
        (r) => `/station-kit/surfaces/v1/sDeck-${r}-2k.ktx2`,
      ),
    );
  });

  it("says its pixels a metre at each level: a walked floor or wall 512 and up on Ultra", () => {
    expect(pxPerMetre("sDeck", "ultra")).toBe(512);
    expect(pxPerMetre("sDeck", "low")).toBe(128);
    expect(pxPerMetre("sWall", "ultra")).toBe(1024);
    for (const name of Object.keys(SCANS))
      expect(pxPerMetre(name, "ultra"), name).toBeGreaterThanOrEqual(512);
  });

  it("costs a set on the card its three maps with their mips, one byte a texel", () => {
    expect(cardBytes(1024)).toBe(Math.round((1024 * 1024 * 4) / 3));
    const c = costOf(["sDeck"], "low", {
      sDeck: { "1k": { color: 100, normal: 200, arm: 300 } },
    });
    expect(c.wire).toBe(600);
    expect(c.card).toBe(3 * cardBytes(1024));
  });

  it("a scanned surface shows his painted one until its set comes, then the set, its tile his times its scale", async () => {
    const paint = () => ({ colour: {}, normal: {}, orm: {} });
    const asked = [];
    const load = (url) => (
      asked.push(url),
      Promise.resolve(new THREE.Texture())
    );
    const maps = createMaps({
      paint,
      load,
      scanLevel: "low",
      scanBase: "https://b.example",
    });
    const before = maps.of("sDeck");
    expect(before).toBe(maps.of("deck"));
    expect(before.tile).toBe(4);
    const L = createLibrary(maps);
    expect(
      L.roomSet("wall", "sDeck", 0xffffff, { floorTile: 4 }).floor.userData
        .tile,
    ).toBe(4);
    expect(await maps.scan(["sDeck", "deck"])).toEqual(["sDeck"]);
    expect(asked).toEqual(
      ["color", "normal", "arm"].map(
        (r) => `https://b.example/station-kit/surfaces/v1/sDeck-${r}-1k.ktx2`,
      ),
    );
    const after = maps.of("sDeck");
    expect(after.scanned).toBe(true);
    expect(after.map.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(after.map.wrapS).toBe(THREE.RepeatWrapping);
    expect(
      L.roomSet("wall", "sDeck", 0xffffff, { floorTile: 4 }).floor.userData
        .tile,
    ).toBe(8);
    expect(L.sDeck.userData.tile).toBe(8);
    expect(maps.scanned()).toEqual(["sDeck"]);
  });

  it("a set that fails to come is left out, and his painted surface stays", async () => {
    const paint = () => ({ colour: {}, normal: {}, orm: {} });
    const maps = createMaps({
      paint,
      load: () => Promise.reject(new Error("404")),
    });
    expect(await maps.scan(["sWall"])).toEqual([]);
    expect(maps.of("sWall")).toBe(maps.of("wall"));
  });

  it("with nothing to load with, nothing is asked and his surfaces stand", async () => {
    const maps = createMaps({
      paint: () => ({ colour: {}, normal: {}, orm: {} }),
    });
    expect(await maps.scan(["sWalnut"])).toEqual([]);
    expect(maps.of("sWalnut")).toBe(maps.of("planks"));
  });
});

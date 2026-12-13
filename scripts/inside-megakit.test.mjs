import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CUTS, FAMILIES, piecesOf, SHARED } from './inside-megakit.mjs';
import { MEGA } from '../src/components/universe/places/insideDress.js';

const at = (path) => fileURLToPath(new URL(`../public/models/universe/inside/${path}`, import.meta.url));

// a GLB's JSON, and each image's width as its KTX2 header says (bytes 20 to 24), without decoding a map
function glb(file) {
  const buf = readFileSync(file);
  const jsonLength = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLength).toString('utf8'));
  const bin = buf.subarray(20 + jsonLength + 8);
  const widths = json.images.map((img) => {
    const view = json.bufferViews[img.bufferView];
    return bin.readUInt32LE((view.byteOffset ?? 0) + 20);
  });
  return { json, widths };
}

describe("a station inside's kit from the MegaKit", () => {
  it('has, for every family, exactly the pieces the dresser takes from its file', () => {
    for (const family of Object.keys(FAMILIES)) expect(Object.keys(piecesOf(family)).sort(), family).toEqual([...MEGA].sort());
    expect(() => piecesOf('nobody')).toThrow();
  });

  it('gives each family its own wall, row and floor, and every family the same rest', () => {
    const walls = Object.values(FAMILIES).map((f) => f.wall);
    expect(new Set(walls).size).toBe(walls.length);
    for (const family of Object.keys(FAMILIES)) for (const piece of Object.keys(SHARED)) expect(piecesOf(family)[piece]).toBe(SHARED[piece]);
  });

  it('is committed a file a family and cut, a node a piece in its scene, its maps KTX2 at the cut’s size at most', () => {
    for (const family of Object.keys(FAMILIES))
      for (const [cut, size] of Object.entries(CUTS)) {
        const { json, widths } = glb(at(`kit-${family}${cut}.glb`));
        const scene = json.scenes[json.scene ?? 0];
        expect(scene.nodes.map((i) => json.nodes[i].name).sort(), `${family}${cut}`).toEqual([...MEGA].sort());
        expect(json.extensionsRequired).toContain('KHR_texture_basisu');
        expect(json.images.every((img) => img.mimeType === 'image/ktx2')).toBe(true);
        expect(Math.max(...widths)).toBe(size);
        expect(Math.min(...widths)).toBe(size / 2);
      }
  });
});

import { describe, expect, it } from 'vitest';
import { ClampToEdgeWrapping, LinearFilter, NoColorSpace } from 'three';
import { vec3 } from 'three/tsl';
import {
  AGX_OCIO_LUT,
  agxMediumHighContrastNode,
  agxOcioLutNode,
  barreBriseboisSssNode,
  createAgxOcioLutTexture,
  diskPlanetShineNode,
  loadAgxOcioLut,
  velvetMilkyWayNode,
} from './spaceShadingNodes.js';

describe('spaceShadingNodes pure-TSL graph construction', () => {
  it('constructs backlit ice wrap-SSS, velvet Milky Way, disk planet-shine, and AgX grade nodes', () => {
    const sss = barreBriseboisSssNode({ viewDir: vec3(0, 0, 1), lightDir: vec3(0, 0, -1), normal: vec3(0, 1, 0) });
    const mw = velvetMilkyWayNode(vec3(0.15, 0.1, 0.06), 0.88);
    const shine = diskPlanetShineNode({
      normalWorld: vec3(0, -1, 0),
      toPlanetDir: vec3(0, -1, 0),
      bounceRadiance: vec3(0.09, 0.07, 0.05),
    });
    const graded = agxMediumHighContrastNode(vec3(0.4, 0.35, 0.3));
    expect(sss.isNode).toBe(true);
    expect(mw.isNode).toBe(true);
    expect(shine.isNode).toBe(true);
    expect(graded.isNode).toBe(true);
  });

  it('wraps baked Blender 5.2 OCIO AgX 33^3 RGBA8 LUTs into a Data3DTexture and TSL node', async () => {
    const n = AGX_OCIO_LUT.size;
    expect(n).toBe(33);
    const raw = new Uint8Array(n * n * n * 4);
    const tex = createAgxOcioLutTexture(raw, n);
    expect(tex.isData3DTexture).toBe(true);
    expect(tex.colorSpace).toBe(NoColorSpace);
    expect(tex.minFilter).toBe(LinearFilter);
    expect(tex.wrapS).toBe(ClampToEdgeWrapping);
    const node = agxOcioLutNode(vec3(0.18, 0.18, 0.18), tex, { exposure: 0.966 });
    expect(node.isNode).toBe(true);

    let fetchedUrl = '';
    const loaded = await loadAgxOcioLut('punchy', async (url) => {
      fetchedUrl = url;
      return { ok: true, arrayBuffer: async () => raw.buffer };
    });
    expect(fetchedUrl).toBe(AGX_OCIO_LUT.paths.punchy);
    expect(loaded.isData3DTexture).toBe(true);
    await expect(loadAgxOcioLut('mediumHigh', async () => ({ ok: false, status: 404 }))).rejects.toThrow(/404/);
  });
});

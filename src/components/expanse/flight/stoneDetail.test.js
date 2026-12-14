import { describe, expect, it, vi } from 'vitest';
import { MeshStandardMaterial, MeshLambertMaterial, ShaderLib } from 'three';
import { stoneDetail } from './stoneDetail';

const spec = { round: {}, astra: {} };
const desktop = { spec, tier: 'ultra' };
function shaderFor(mat, type = 'standard') {
  const sh = { ...ShaderLib[type], uniforms: {} };
  mat.onBeforeCompile(sh);
  return sh;
}

describe('close rock and landmark grain', () => {
  it('keeps the atlas on lighter devices and authored worlds with no scan requests', () => {
    const load = vi.fn();
    const mat = new MeshStandardMaterial();
    for (const opt of [{ touch: true }, { tier: 'mid' }, { tier: 'low' }, { spec: {} }]) {
      expect(stoneDetail(mat, { ...desktop, ...opt, load })).toBeNull();
    }
    expect(load).not.toHaveBeenCalled();
    mat.dispose();
  });

  it('keeps the original shader and activates both scans together on both lighting paths', async () => {
    for (const [type, mat] of [['standard', new MeshStandardMaterial()], ['lambert', new MeshLambertMaterial()]]) {
      const load = vi.fn(async url => url);
      const before = mat.onBeforeCompile = vi.fn();
      const grain = stoneDetail(mat, { ...desktop, load });
      const sh = shaderFor(mat, type);
      expect(before).toHaveBeenCalled();
      expect(sh.uniforms.uStoneReady.value).toBe(0);
      expect(sh.vertexShader).toContain('vStoneMetres = transformed * rockScale');
      expect(sh.fragmentShader).toContain('textureGrad(uStoneNormal');
      expect(sh.fragmentShader).toContain('#include <normal_fragment_maps>');
      await grain.ready;
      expect(sh.uniforms.uStoneReady.value).toBe(1);
      expect(sh.uniforms.uStoneColour.value).toBe('/astra/strata.webp');
      expect(sh.uniforms.uStoneNormal.value).toBe('/astra/stratanormal.webp');
      expect(load).toHaveBeenCalledTimes(2);
      mat.dispose();
    }
  });

  it('leaves the original model intact after failure or late completion', async () => {
    for (const fail of [true, false]) {
      const mat = new MeshStandardMaterial();
      const load = async url => {
        if (fail && url.includes('normal')) throw Error('offline');
        return url;
      };
      const grain = stoneDetail(mat, { ...desktop, load });
      const sh = shaderFor(mat);
      if (!fail) mat.dispose();
      await grain.ready;
      expect(sh.uniforms.uStoneReady.value).toBe(0);
      expect(sh.uniforms.uStoneColour.value).toBeNull();
      if (fail) mat.dispose();
    }
  });
});

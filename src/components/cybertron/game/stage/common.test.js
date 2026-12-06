import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PLATED_COLOR, PLATED_COMMON, PLATED_GLOW, platedMaterial, platedShader } from './common';

const standard = () => ({ uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader });

describe('the plating', () => {
  it('goes into three’s standard shaders at every place it needs', () => {
    const out = platedShader(standard());
    expect(out.vertexShader).toContain('vCySeed = color.r;');
    expect(out.fragmentShader).toContain('cyFace(fuv, ffw);');
    expect(out.fragmentShader).toContain('totalEmissiveRadiance += lamp');
  });

  it('fails loudly when a chunk it hangs on is gone', () => {
    expect(() => platedShader({ vertexShader: 'void main() {}', fragmentShader: 'void main() {}' })).toThrow(/no #include <common>/);
  });

  it('hashes the seed flat, never the interpolated colour (interpolation’s last bits were the static)', () => {
    expect(PLATED_COMMON).toContain('flat varying float vCySeed;');
    for (const src of [PLATED_COLOR, PLATED_GLOW]) expect(src).not.toMatch(/vColor/);
  });

  it('filters every pattern by the pixel’s footprint', () => {
    // each hash that picks a cell is faded to its average by cyDrawn, each
    // thin band drawn through cyPulse or widened to a pixel
    expect(PLATED_COMMON).toMatch(/dFdx\(vPW\)/);
    expect(PLATED_COLOR.match(/cyDrawn\(/g).length).toBeGreaterThanOrEqual(2);
    expect(PLATED_GLOW.match(/cyPulse\(/g).length).toBe(4);
    expect(PLATED_GLOW).not.toMatch(/step\(0\.\d+, wf\./);
  });

  it('makes one program a kind of light, with its uniforms kept for the stage', () => {
    const slits = platedMaterial({ lights: 'slits', panel: [6, 3.6] });
    const town = platedMaterial();
    expect(slits.customProgramCacheKey()).not.toBe(town.customProgramCacheKey());
    expect(slits.defines).toHaveProperty('CY_SLITS');
    expect(slits.userData.plating.uPanel.value.toArray()).toEqual([6, 3.6]);
    const sh = standard();
    slits.onBeforeCompile(sh);
    expect(sh.uniforms.uPanel).toBe(slits.userData.plating.uPanel);
    expect(sh.fragmentShader).toContain('cyPulse');
  });
});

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

  it('a deck knows its roads: six rectangles and three discs, the ones not given far away', () => {
    const deck = platedMaterial({ roads: { rects: [[-30, -190, 30, 1200]], discs: [[0, -300, 110]], yard: [0, 50, 77] } });
    const u = deck.userData.plating;
    expect(deck.defines).toHaveProperty('CY_ROADS');
    expect(u.uRoadRect.value.length).toBe(6);
    expect(u.uRoadDisc.value.length).toBe(3);
    expect(u.uRoadRect.value[0].toArray()).toEqual([-30, -190, 30, 1200]);
    expect(u.uRoadRect.value[5].x).toBeGreaterThan(1e5);
    expect(u.uRoadDisc.value[2].z).toBeLessThan(-1e5);
    expect(u.uYard.value.toArray()).toEqual([0, 50, 77]);
    expect(deck.customProgramCacheKey()).not.toBe(platedMaterial().customProgramCacheKey());
    const sh = standard();
    deck.onBeforeCompile(sh);
    expect(sh.fragmentShader).toContain('cyRoad(vPW.xz)');
  });

  it('gives back no light of its own unless asked', () => {
    expect(platedMaterial().userData.plating.uLift.value.toArray()).toEqual([0, 0, 0]);
    const lit = platedMaterial({ lift: ['#ffffff', 0.5] }).userData.plating.uLift.value;
    expect(lit.r).toBeCloseTo(0.5);
    expect(PLATED_GLOW).toContain('diffuseColor.rgb * uLift');
  });
});

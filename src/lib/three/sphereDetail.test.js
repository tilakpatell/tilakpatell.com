import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SPHERE_DETAIL, SphereDetailMaterial, sphereDetailCost } from './sphereDetail';

// the standard material's own shader, as three hands it to onBeforeCompile
const shaderOf = () => ({ uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms), vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader });
const maps = () => ({ color: Object.assign(new THREE.Texture(), { userData: { mean: 0.42 } }), normal: new THREE.Texture(), arm: new THREE.Texture() });

describe('a very large sphere’s layered material', () => {
  it('costs less at each level down, the macro map alone on Low', () => {
    expect(sphereDetailCost('low')).toBe(0);
    expect(sphereDetailCost('mid')).toBe(6);
    expect(sphereDetailCost('high')).toBe(9);
    expect(sphereDetailCost('ultra')).toBe(18);
    expect(Object.keys(SPHERE_DETAIL)).toEqual(['low', 'mid', 'high', 'ultra']);
  });

  it('is a standard lit material that keeps the body’s own map as its macro layer', () => {
    const body = new THREE.Texture();
    const m = new SphereDetailMaterial({ map: body, detail: maps(), panel: 0.002, level: 'ultra' });
    expect(m).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect(m.map).toBe(body);
    expect(m.panel).toBe(0.002);
    m.panel = 0.004;
    expect(m.uniformsDetail.uSpherePanel.value).toBe(0.004);
    expect(m.uniformsDetail.uDetailMean.value).toBe(0.42);
  });

  it('lays the detail on three planes in the sphere’s space, faded where a repeat is too small to read', () => {
    const m = new SphereDetailMaterial({ detail: maps(), level: 'ultra' });
    const s = shaderOf();
    m.onBeforeCompile(s);
    expect(s.vertexShader).toContain('vSphereAt = position;');
    for (const name of ['sphereTri', 'sphereHold', 'uDetailColor', 'uDetailNormal', 'uDetailArm', 'toView * bent']) expect(s.fragmentShader).toContain(name);
    // (two octaves on Ultra, the second eight times finer)
    expect(s.fragmentShader).toContain('* 8.0');
    expect(s.uniforms.uSpherePanel).toBe(m.uniformsDetail.uSpherePanel);
    // (every include it hangs on is still there: three's chunks run as before)
    for (const inc of ['#include <map_fragment>', '#include <metalnessmap_fragment>', '#include <normal_fragment_maps>']) expect(s.fragmentShader).toContain(inc);
  });

  it('reads only what its level and its maps allow, and leaves Low’s shader as three wrote it', () => {
    const low = new SphereDetailMaterial({ detail: maps(), level: 'low' });
    const s = shaderOf();
    const before = s.fragmentShader;
    low.onBeforeCompile(s);
    expect(s.fragmentShader).toBe(before);
    const mid = new SphereDetailMaterial({ detail: maps(), level: 'mid' });
    const t = shaderOf();
    mid.onBeforeCompile(t);
    expect(t.fragmentShader).not.toContain('uDetailArm');
    expect(t.fragmentShader).not.toContain('* 8.0');
    const bare = new SphereDetailMaterial({ detail: { normal: new THREE.Texture() }, level: 'ultra' });
    expect(bare.row).toEqual({ octaves: 2, color: false, normal: true, arm: false });
    expect(new Set([low, mid, bare].map((m) => m.customProgramCacheKey())).size).toBe(3);
  });

  it('copies with its own uniforms, so a clone’s panel is its own', () => {
    const a = new SphereDetailMaterial({ detail: maps(), panel: 0.01, level: 'high' });
    const b = a.clone();
    b.panel = 0.05;
    expect(a.panel).toBe(0.01);
    expect(b.level).toBe('high');
  });
});

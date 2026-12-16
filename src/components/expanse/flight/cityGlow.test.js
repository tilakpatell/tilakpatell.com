import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { litWindows } from './cityGlow';

const compiled = (material) => {
  const lib = THREE.ShaderLib.standard;
  const shader = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  material.onBeforeCompile(shader, null);
  return shader;
};

describe('a city building’s windows lit from inside', () => {
  it('adds the light as emission, where the model’s maps say glass is, a cell at a time', () => {
    const m = litWindows(new THREE.MeshStandardMaterial(), { share: 0.3, gain: 4 });
    const s = compiled(m);
    expect(s.uniforms.cityShare.value).toBe(0.3);
    expect(s.uniforms.cityGain.value).toBe(4);
    // (emission, so the film chain's bloom takes it: never a colour added after the light)
    expect(s.fragmentShader).toContain('totalEmissiveRadiance += cityTone * cityGlass * cityLit * cityGain');
    expect(s.fragmentShader).toContain('roughnessFactor');
    // (the cell is in the model's own metres and the building's lot: the same window from every ring)
    expect(s.vertexShader).toContain('vCityAt = position;');
    expect(s.vertexShader).toContain('instanceMatrix[ 3 ].xz');
    expect(s.fragmentShader.indexOf('#include <emissivemap_fragment>')).toBeGreaterThan(-1);
  });

  it('keeps what the material was already taught, and is its own program', () => {
    const m = new THREE.MeshStandardMaterial();
    let asked = 0;
    m.onBeforeCompile = () => asked++;
    m.customProgramCacheKey = () => 'was';
    litWindows(m);
    compiled(m);
    expect(asked).toBe(1);
    expect(m.customProgramCacheKey()).toBe('was|cityGlow');
  });
});

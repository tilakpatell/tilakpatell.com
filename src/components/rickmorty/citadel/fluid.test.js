import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BUBBLES, FLUID_FRAG, FLUID_PALETTE, fluidMaterial } from './fluid';

const linear = (hex) => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

describe('the Citadel’s portal fluid', () => {
  it('is one material with the uniforms its scenes drive', () => {
    const m = fluidMaterial({ dark: 0.8, scale: [9, 11] });
    expect(m.isShaderMaterial).toBe(true);
    expect(m.toneMapped).toBe(false);
    expect(Object.keys(m.uniforms).sort()).toEqual(['uAgitate', 'uDark', 'uScale', 'uTime']);
    expect(m.uniforms.uDark.value).toBe(0.8);
    expect(m.uniforms.uScale.value.toArray()).toEqual([9, 11]);
    expect(m.uniforms.uAgitate.value).toBe(0);
    for (const u of Object.keys(m.uniforms)) expect(m.fragmentShader).toMatch(new RegExp(`\\b${u}\\b`));
    for (const v of ['vUv', 'vN', 'vV']) {
      expect(m.vertexShader).toContain(v);
      expect(m.fragmentShader).toContain(v);
    }
  });

  it('keeps the show’s greens, from the abyss to the chartreuse crest, in linear light', () => {
    expect(FLUID_PALETTE).toEqual({ abyss: '#08240c', pocket: '#133d12', lime: '#97ce4c', ridge: '#ccff00' });
    for (const hex of Object.values(FLUID_PALETTE)) expect(FLUID_FRAG).toContain(linear(hex));
    // darkest first: each step up the ramp is brighter than the last
    const lum = Object.values(FLUID_PALETTE).map((hex) => {
      const c = new THREE.Color(hex);
      return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    });
    expect([...lum].sort((a, b) => a - b)).toEqual(lum);
  });

  it('is whole GLSL: balanced, one main, a fixed count of bubbles', () => {
    const count = (re) => (FLUID_FRAG.match(re) ?? []).length;
    expect(count(/\{/g)).toBe(count(/\}/g));
    expect(count(/\(/g)).toBe(count(/\)/g));
    expect(count(/void main\(\)/g)).toBe(1);
    expect(count(/gl_FragColor\s*=/g)).toBe(1);
    expect(FLUID_FRAG).toContain(`i < ${BUBBLES};`);
    expect(FLUID_FRAG).not.toMatch(/\$\{|undefined|NaN/);
  });

  it('draws a bubble as a rim, a caustic and a glint, and sharpens its arcs when stirred', () => {
    for (const part of ['float rim', 'float caustic', 'float glint']) expect(FLUID_FRAG).toContain(part);
    // the arcs’ width falls as uAgitate rises
    const [, calm, stirred] = FLUID_FRAG.match(/float aw = mix\(([\d.]+), ([\d.]+), uAgitate\)/);
    expect(Number(stirred)).toBeLessThan(Number(calm));
  });
});

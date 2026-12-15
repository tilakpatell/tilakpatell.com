import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createPalette } from './palette';
import { skinShader, withSkin } from './skin';

const shaderOf = (lib) => ({ vertexShader: THREE.ShaderLib[lib].vertexShader, fragmentShader: THREE.ShaderLib[lib].fragmentShader, uniforms: {} });

describe('skinShader', () => {
  it('skins a lit material’s positions and normals, its matrix made once at the top of main', () => {
    const s = skinShader(shaderOf('lambert'));
    expect(s.vertexShader).toContain('uniform highp sampler2D uFigBones;');
    expect(s.vertexShader).toMatch(/void main\(\) \{\n {2}mat4 figM = figSkin\(\);/);
    expect(s.vertexShader).toContain('objectNormal = (figM * vec4(objectNormal, 0.0)).xyz;');
    expect(s.vertexShader).toContain('transformed = (figM * vec4(transformed, 1.0)).xyz;');
    expect(s.vertexShader.match(/figSkin\(\);/g)).toHaveLength(1);
    expect(s.vertexShader).toContain('#ifdef USE_TANGENT\nobjectTangent = (figM * vec4(objectTangent, 0.0)).xyz;');
  });

  it('skins the depth and distance materials (their normal is behind an #ifdef)', () => {
    for (const lib of ['depth', 'distance']) {
      const s = skinShader(shaderOf(lib));
      expect(s.vertexShader).toContain('transformed = (figM * vec4(transformed, 1.0)).xyz;');
    }
  });

  it('refuses a shader with nowhere to skin', () => {
    expect(() => skinShader({ vertexShader: 'void main() {}' })).toThrow();
  });

  it('skins after the morphs, where three’s own skin goes', () => {
    const v = skinShader(shaderOf('lambert')).vertexShader;
    expect(v.indexOf('#include <morphtarget_vertex>')).toBeLessThan(v.indexOf('transformed = (figM'));
    expect(v.indexOf('#include <morphnormal_vertex>')).toBeLessThan(v.indexOf('objectNormal = (figM'));
  });
});

describe('withSkin', () => {
  it('patches through onBeforeCompile, keeping the material’s own, and caches its program apart', () => {
    const palette = createPalette({ bones: 2, max: 2 });
    const m = new THREE.MeshLambertMaterial();
    let own = 0;
    m.onBeforeCompile = () => own++;
    withSkin(m, palette);
    const s = { ...shaderOf('lambert'), uniforms: {} };
    m.onBeforeCompile(s);
    expect(own).toBe(1);
    expect(s.uniforms.uFigBones).toBe(palette.uniform);
    expect(m.customProgramCacheKey()).toMatch(/^gpuFigures\|/);
  });
});

describe('createPalette', () => {
  it('is a row a figure, three texels a bone, and moves a row over another', () => {
    const p = createPalette({ bones: 4, max: 3 });
    expect(p.texture.image.width).toBe(12);
    expect(p.texture.image.height).toBe(3);
    expect(p.at(2)).toBe(96);
    p.data.fill(1, p.at(2), p.at(3));
    p.moveRow(2, 0);
    expect(p.data[0]).toBe(1);
    expect(p.data[p.at(1)]).toBe(0);
    expect(() => createPalette({ bones: 0, max: 1 })).toThrow();
  });
});

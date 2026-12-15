import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SPIN, spinHook, spinOf } from './beltSpin';
import { farSmaller } from './beltFines';
import { createBelt } from './belt';

const length = (v) => Math.hypot(...v);

describe('the belt’s rocks turn', () => {
  it('each about its own axis, the small ones quicker, at a few minutes a turn', () => {
    const small = [];
    const big = [];
    for (let i = 0; i < 400; i++) {
      const x = 400 + i * 1.7;
      const z = -300 + i * 2.3;
      const a = spinOf(x, 3, z, 0.5, 15);
      const b = spinOf(x, 3, z, 15, 15);
      expect(length(a.axis)).toBeCloseTo(1, 6);
      for (const s of [a, b]) {
        expect(s.period).toBeGreaterThanOrEqual(SPIN.shortest * 0.75);
        expect(s.period).toBeLessThanOrEqual(SPIN.longest * 1.25);
        expect(s.phase).toBeGreaterThanOrEqual(0);
        expect(s.phase).toBeLessThan(2 * Math.PI);
      }
      small.push(a.period);
      big.push(b.period);
    }
    const mean = (v) => v.reduce((s, x) => s + x, 0) / v.length;
    expect(mean(small)).toBeLessThan(mean(big) / 2);
    // and the axes go every way, not one
    const axes = Array.from({ length: 50 }, (_, i) => spinOf(i * 13.1, i * 0.7, i * 7.3, 1, 15).axis);
    expect(Math.max(...axes.map((a) => a[1])) - Math.min(...axes.map((a) => a[1]))).toBeGreaterThan(1);
  });

  it('turns a rock in its own space, before it is placed: its point, its normal and its tangent alike', () => {
    const mat = new THREE.MeshStandardMaterial();
    const u = { uBeltSpinT: { value: 0 }, uBeltSpinLargest: { value: 15 } };
    spinHook(mat, u);
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: '' };
    mat.onBeforeCompile(shader);
    const v = shader.vertexShader;
    expect(shader.uniforms.uBeltSpinT).toBe(u.uBeltSpinT);
    expect(v.indexOf('objectNormal = beltSpinM * objectNormal')).toBeGreaterThan(v.indexOf('#include <beginnormal_vertex>'));
    expect(v.indexOf('objectNormal = beltSpinM * objectNormal')).toBeLessThan(v.indexOf('#include <defaultnormal_vertex>'));
    expect(v).toContain('objectTangent = beltSpinM * objectTangent');
    expect(v.indexOf('transformed = beltSpinM * transformed')).toBeGreaterThan(v.indexOf('#include <begin_vertex>'));
    expect(mat.customProgramCacheKey()).toContain('belt-spin');
  });

  it('keeps the earlier material patch and keys each band by the distances in its shader', () => {
    function compile(inner) {
      const mat = new THREE.MeshStandardMaterial();
      mat.customProgramCacheKey = () => 'rock';
      mat.onBeforeCompile = function (shader, renderer) {
        expect(this).toBe(mat);
        shader.uniforms.earlier = renderer;
      };
      farSmaller(mat, { inner, outer: inner + 20 });
      spinHook(mat, {});
      const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader };
      mat.onBeforeCompile(shader, 'renderer');
      expect(shader.uniforms.earlier).toBe('renderer');
      expect(shader.vertexShader).toContain('beltAway');
      expect(shader.vertexShader).toContain('beltSpinM');
      expect(mat.customProgramCacheKey()).toMatch(/^rock\|far-smaller.*\|belt-spin$/);
      return mat.customProgramCacheKey();
    }
    expect(compile(200)).not.toBe(compile(100));
    expect(compile(200)).toBe(compile(200));
  });

  it('is held by the belt’s clock: still at a held pose, turning as it runs', () => {
    const belt = createBelt({ count: 200 });
    const mesh = belt.group.children[0];
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    mesh.material.onBeforeCompile(shader, {});
    belt.update(42);
    expect(shader.uniforms.uBeltSpinT.value).toBe(42);
    belt.update(0);
    expect(shader.uniforms.uBeltSpinT.value).toBe(0);
    belt.dispose();
  });
});

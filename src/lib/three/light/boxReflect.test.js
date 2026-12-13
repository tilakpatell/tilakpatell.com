import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BOX_FADE, BOX_VIEW, boxRay, boxReflect, boxed, boxUniforms } from './boxReflect';

const half = [2, 1, 3];
const len = (v) => Math.hypot(...v);
const unit = (v) => v.map((x) => x / len(v));

describe('a cube read as the box round it', () => {
  it('follows a ray from a point inside to the box’s wall, and nowhere out of it before', () => {
    for (const [p, d] of [
      [[0, 0, 0], unit([1, 0.2, -0.4])],
      [[1.5, -0.5, 2], unit([-0.3, -1, 0.6])],
      [[-1.9, 0.9, -2.9], unit([0.1, 0.1, -1])],
    ]) {
      const { t } = boxRay({ p, d, half, at: [0, 0, 0], roughness: 0 });
      expect(t).toBeGreaterThanOrEqual(0);
      const hit = p.map((x, i) => x + d[i] * t);
      // (on the wall: as far out as the box on one axis, and not past it on any)
      expect(Math.max(...hit.map((x, i) => Math.abs(x) / half[i]))).toBeCloseTo(1, 9);
      for (let s = 0; s <= 1; s += 0.125) expect(Math.max(...p.map((x, i) => Math.abs(x + d[i] * t * s) / half[i]))).toBeLessThanOrEqual(1 + 1e-9);
    }
  });

  it('gives back the plain ray from where the cube was taken, and bends one from elsewhere toward what it meets', () => {
    const d = unit([0.3, 0.4, -0.8]);
    expect(boxRay({ p: [0, 0, 0], d, half, at: [0, 0, 0], roughness: 0 }).dir.map((v, i) => v - d[i]).every((v) => Math.abs(v) < 1e-12)).toBe(true);
    // (a point beside the seat looking at the near wall sees that wall's patch as the seat would: further round)
    const bent = boxRay({ p: [1.5, 0, 0], d: [1, 0, 0], half, at: [0, 0, -2], roughness: 0 });
    expect(bent.k).toBe(1);
    expect(bent.dir[2]).toBeGreaterThan(0.3);
  });

  it('takes all of the boxed way deep inside on a mirror, none at full roughness or outside the box, and between near its walls', () => {
    const d = unit([1, 0, 0]);
    const at = [0, 0, 0];
    expect(boxRay({ p: [0, 0, 0], d, half, at, roughness: 0 }).k).toBe(1);
    expect(boxRay({ p: [0, 0, 0], d, half, at, roughness: 1 }).k).toBe(0);
    expect(boxRay({ p: [2.5, 0, 0], d, half, at, roughness: 0 }).k).toBe(0);
    const near = boxRay({ p: [2 - BOX_FADE / 2, 0, 0], d, half, at, roughness: 0 }).k;
    expect(near).toBeGreaterThan(0);
    expect(near).toBeLessThan(1);
    for (const r of [0, 0.3, 0.6, 0.9, 1]) {
      const { k, dir } = boxRay({ p: [0.4, -0.2, 1], d: unit([0.2, 1, 0.1]), half, at: [0.1, 0, 0], roughness: r });
      expect(k).toBeGreaterThanOrEqual(0);
      expect(k).toBeLessThanOrEqual(1);
      expect(len(dir)).toBeCloseTo(1, 12);
    }
  });

  it('writes the same fade into its GLSL, and a lit material’s reflection through it', () => {
    expect(boxReflect).toContain(`- ( probeHalf - ${BOX_FADE.toFixed(2)} )`);
    expect(boxReflect).toContain('vec3 boxReflectAt(');
    expect(BOX_VIEW).toContain('boxReflectAt( cameraPosition');
    const m = new THREE.MeshStandardMaterial();
    boxed(m, boxUniforms());
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: THREE.ShaderLib.physical.fragmentShader };
    m.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain('reflectVec = boxReflect( transformDirectionByInverseViewMatrix( reflectVec, viewMatrix ), roughness );');
    expect(shader.fragmentShader).not.toContain('#include <envmap_physical_pars_fragment>');
    expect(Object.keys(shader.uniforms).sort()).toEqual(['probeAt', 'probeBoxed', 'probeHalf', 'probeToBox']);
  });

  it('keeps a material’s own hook, run first, and its programs apart from the unboxed one’s', () => {
    const m = new THREE.MeshStandardMaterial();
    let ran = 0;
    m.onBeforeCompile = () => (ran += 1);
    m.customProgramCacheKey = () => 'livery';
    boxed(m, boxUniforms());
    m.onBeforeCompile({ uniforms: {}, vertexShader: '', fragmentShader: '' });
    expect(ran).toBe(1);
    expect(m.customProgramCacheKey()).toBe('livery|boxed');
    expect(m.userData.boxed).toBe(true);
  });

  it('keeps a material safe for a depth mask if it was, and no other', () => {
    const plain = new THREE.MeshStandardMaterial();
    const said = new THREE.MeshStandardMaterial();
    said.onBeforeCompile = () => {};
    said.userData.maskSafe = true;
    const own = new THREE.MeshStandardMaterial();
    own.onBeforeCompile = () => {};
    for (const m of [plain, said, own]) boxed(m, boxUniforms());
    expect([plain, said, own].map((m) => m.userData.maskSafe === true)).toEqual([true, true, false]);
  });
});

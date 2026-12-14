import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ROCK_FILL, ROCK_RELIEF, rock, rockHook, rockMaterial } from './rock';

describe('rock', () => {
  it('the rock material has relief on every tier, low too', () => {
    const high = rockMaterial({ tier: 'high' });
    expect(high.customProgramCacheKey()).toBe('rock');
    expect(high.flatShading).toBe(false);
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    high.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain('rockPits(vRockObj)');
    expect(shader.vertexShader).toContain('vRockObj = position');
    expect(shader.uniforms.uSeed.value.isVector3).toBe(true);
    // (one switch for every rock's relief: the pace's step 3)
    expect(shader.uniforms.uRockRelief).toBe(ROCK_RELIEF);
    expect(shader.fragmentShader).toContain('* uRockRelief');
    // (the pace's step 3 flattens the light on the pits, not their colour: seen in software GL too)
    expect(shader.fragmentShader).toMatch(/float rockShow = smoothstep\(0\.6, 0\.2, rockPx\);/);
    expect(shader.fragmentShader).toMatch(/float h = .*\* uRockRelief;/);
    // (but the cracks and grit, and their two noises a pixel, still go at step 3: a struggling device's saving)
    expect(shader.fragmentShader).toMatch(/float rockFine = smoothstep\(0\.6, 0\.2, rockPx \* 3\.1\) \* uRockRelief;/);
    expect(shader.fragmentShader).toMatch(/float rockGrain = smoothstep\(0\.6, 0\.2, rockPx \* 8\.3\) \* uRockRelief;/);
    expect(rockMaterial({ tier: 'mid' }).customProgramCacheKey()).toBe('rock');
    const low = rockMaterial({ tier: 'low' });
    expect(low.customProgramCacheKey()).toBe('rock');
    expect(low.flatShading).toBe(false);
    expect(low.roughness).toBe(0.92);
    const lowShader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    low.onBeforeCompile(lowShader);
    expect(lowShader.fragmentShader).toBe(shader.fragmentShader);
    expect(lowShader.uniforms.uRockRelief).toBe(ROCK_RELIEF);
  });

  it('gives stone flown up to its layers, ledges and rifts, a program of its own', () => {
    const mat = rockMaterial({ tier: 'mid', stone: true });
    expect(mat.customProgramCacheKey()).toBe('rock-stone');
    const shader = { uniforms: {}, defines: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    mat.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain('#define ROCK_STONE');
    expect(shader.fragmentShader).toContain('rockLedge');
    expect(shader.fragmentShader).toContain('rockRift');
    // (its layers each their own thickness: the axis warped along itself)
    expect(shader.fragmentShader).toMatch(/float layer = along \* 9\.0 \+ .*noise\(vec3\(along/);
    // (a rock not asked for stone compiles none of it)
    const plain = { uniforms: {}, defines: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    rockMaterial({ tier: 'mid' }).onBeforeCompile(plain);
    expect(plain.fragmentShader).not.toContain('#define ROCK_STONE');
    // (and the low tier's stone is the same program)
    expect(rockMaterial({ tier: 'low', stone: true }).customProgramCacheKey()).toBe('rock-stone');
  });

  it('keeps a moving rock’s grain on it when asked to be still (no instance offset, its own program)', () => {
    const mat = rockMaterial({ tier: 'mid', stone: true, still: true });
    expect(mat.customProgramCacheKey()).toBe('rock-stone-still');
    const shader = { uniforms: {}, defines: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    mat.onBeforeCompile(shader);
    expect(shader.vertexShader).toContain('#define ROCK_STILL');
    expect(shader.vertexShader).toMatch(/#ifndef ROCK_STILL[\s\S]*instanceMatrix\[3\]/);
    // (a rock not asked keeps its offset by where it is)
    const plain = { uniforms: {}, defines: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    rockMaterial({ tier: 'mid', stone: true }).onBeforeCompile(plain);
    expect(plain.vertexShader).not.toContain('#define ROCK_STILL');
  });

  it('pits a rock material of your own, after the hook it has', () => {
    const mat = new THREE.MeshStandardMaterial({ flatShading: true });
    let before = 0;
    mat.onBeforeCompile = (sh) => {
      before++;
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = vec3(position);');
    };
    mat.customProgramCacheKey = () => 'deep-debris';
    rockHook(mat, { tier: 'mid' });
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    mat.onBeforeCompile(shader);
    expect(before).toBe(1);
    expect(shader.vertexShader).toContain('vRockObj = position');
    expect(mat.customProgramCacheKey()).toBe('rock-deep-debris');
    expect(mat.flatShading).toBe(false);
  });

  it('is stone on every tier: no metal in it, and lit in its shade by what is round it', () => {
    for (const tier of ['low', 'mid', 'high']) {
      const m = rockMaterial({ tier });
      expect(m.metalness).toBe(0);
      expect(m.userData.fill).toBe(ROCK_FILL);
    }
    const own = rockHook(new THREE.MeshStandardMaterial({ metalness: 0.04 }), { tier: 'low' });
    expect(own.metalness).toBe(0);
    expect(own.userData.fill).toBe(ROCK_FILL);
    expect(ROCK_FILL).toBeGreaterThan(0);
  });

  it('a boulder is finer, shared and cratered; a rock is as it was', () => {
    const plain = rock(11);
    expect(plain.index).toBeNull();
    expect(plain.attributes.position.count).toBe(240); // (an icosphere of 80 faces, as the belt always drew)
    const boulder = rock(53, { craters: true });
    expect(boulder.index).not.toBeNull();
    expect(boulder.index.count / 3).toBe(180);
    // pressed in: some of its points well inside the sphere it was
    const p = boulder.attributes.position;
    let inside = 0;
    for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i), p.getY(i), p.getZ(i)) < 0.8) inside++;
    expect(inside).toBeGreaterThan(3);
  });
});

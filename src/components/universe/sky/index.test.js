import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../lib/three/renderer', () => ({ precompile: vi.fn(() => Promise.resolve()) }));
const { LOOK, createBand, fieldSize } = await import('./index');
const { fakeRenderer } = await import('./fixtures/renderer');

const band = (over = {}) => createBand({ small: true, seed: 12, noise: '', ...over });

describe('the map’s sky', () => {
  it('is black until its shapes are made, twelve faces, and leaves the renderer as it was', () => {
    const r = fakeRenderer();
    const b = band({ renderer: r });
    const u = b.mesh.material.uniforms;
    expect(u.uLit.value).toBe(0);
    expect(u.uSeed.value).toBe(12);
    expect(u.uTexel.value).toBeCloseTo(2 / fieldSize({ small: true }), 10);
    b.bake([1, 0, 2]);
    expect(r.render).toHaveBeenCalledTimes(12);
    expect(r.scene.children[0].material.uniforms.uDrift.value).toEqual([1, 0, 2]);
    expect(u.uLit.value).toBe(1);
    expect(r.target).toBe(r.before);
    expect(r.autoClear).toBe(false);
    expect(r.toneMapping).toBe(THREE.ACESFilmicToneMapping);
    b.dispose();
  });

  it('makes a strip of a face on a cruise, by the tier’s parts, which lights nothing by itself', () => {
    const r = fakeRenderer();
    const b = band({ renderer: r });
    expect(b.parts).toBe(1);
    expect(band({ small: false, level: 'high' }).live).toBe(true);
    for (let i = 0; i < 12; i++) b.bakeFace(i, [0, 0, 0], undefined, [0, 2]);
    expect(r.render).toHaveBeenCalledTimes(12);
    expect(r.strips.every((s) => s && s[3] === fieldSize({ small: true }) / 2)).toBe(true);
    expect(b.mesh.material.uniforms.uLit.value).toBe(0);
    b.dispose();
  });

  it('makes a face at a time, lit only once the twelfth is there', () => {
    const r = fakeRenderer();
    const b = band({ renderer: r });
    for (let i = 0; i < 11; i++) b.bakeFace(i);
    expect(r.render).toHaveBeenCalledTimes(11);
    expect(b.mesh.material.uniforms.uLit.value).toBe(0);
    b.bakeFace(11);
    expect(b.mesh.material.uniforms.uLit.value).toBe(1);
    // (made again behind a jump: it stays lit, the old shapes showing till the new are in)
    b.bakeFace(0, [3, 0, 0]);
    expect(b.mesh.material.uniforms.uLit.value).toBe(1);
    b.dispose();
  });

  it('is told where it is seen from, its gas and how deep its dark is', () => {
    const b = band();
    const u = b.mesh.material.uniforms;
    b.setVantage({ core: [0, 0, -1], near: 0.6, side: 0.2, inside: 0.5 });
    expect(u.uCore.value.toArray()).toEqual([0, 0, -1]);
    expect([u.uNear.value, u.uSide.value, u.uInside.value]).toEqual([0.6, 0.2, 0.5]);
    const a = new THREE.CubeTexture();
    const c = new THREE.CubeTexture();
    b.setGas(a, c, 0.25);
    expect([u.uGasA.value, u.uGasB.value, u.uGasMix.value, u.uGas.value]).toEqual([a, c, 0.25, 1]);
    b.setGas(null, null, 0);
    expect([u.uGasA.value, u.uGas.value]).toEqual([null, 0]);
    b.setDeep(5);
    expect(u.uDeep.value).toBe(2);
    b.setDeep(-1);
    expect(u.uDeep.value).toBe(0);
    b.dispose();
  });

  it('is the band of the galaxy the ship is in: its colours, how much of it there is, and turned as its disc is', () => {
    const b = band();
    const u = b.mesh.material.uniforms;
    // (none given: home's, whole, on the map's level)
    b.setVantage({ core: [0, 0, -1], near: 0.6, side: 0.2, inside: 0.5 });
    expect(u.uBand.value).toBe(1);
    expect(b.mesh.quaternion.toArray()).toEqual([0, 0, 0, 1]);
    b.setVantage({ core: [1, 0, 0], near: 0.6, side: 0.2, inside: 0.5, band: 0.25, old: [1, 0.5, 0.25], young: [0.5, 0.75, 1], axis: [1, 0, 0] });
    expect(u.uBand.value).toBe(0.25);
    expect(u.uOld.value.toArray()).toEqual([1, 0.5, 0.25]);
    expect(u.uYoung.value.toArray()).toEqual([0.5, 0.75, 1]);
    // (the sphere's own up is the galaxy's axis now, and the way to the heart, back in the world, is the way given)
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(b.mesh.quaternion);
    expect(up.toArray().map((v) => Math.round(v * 1e6) / 1e6 + 0)).toEqual([1, 0, 0]);
    const core = u.uCore.value.clone().applyQuaternion(b.mesh.quaternion);
    expect(core.toArray().map((v) => Math.round(v * 1e6) / 1e6 + 0)).toEqual([1, 0, 0]);
    b.dispose();
  });

  it('rides behind everything, never culled, its finer grain off on the weakest tier', () => {
    const small = band();
    expect(small.mesh.renderOrder).toBe(-20);
    expect(small.mesh.frustumCulled).toBe(false);
    expect(small.mesh.material.side).toBe(THREE.BackSide);
    expect(small.mesh.material.defines.SKY_FINE).toBeUndefined();
    const fallback = band({ small: false, level: null });
    expect(fallback.mesh.material.defines.SKY_FINE).toBe(1);
    expect(Number(fallback.mesh.material.defines.FINE_EDGE)).toBe(LOOK.fineEdge);
    expect(fallback.mesh.material.defines.FINE_EDGE).toMatch(/\./); // (a float in GLSL)
    // (the octaves its cubes hold, and the noise that adds the rest: on the weakest tier, neither)
    expect(fallback.mesh.material.defines.HELD_A).toBe(4);
    expect(fallback.mesh.material.defines.HELD_B).toBe(3);
    expect(fallback.mesh.material.uniforms.uFine.value.isData3DTexture).toBe(true);
    expect(small.mesh.material.defines.HELD_A).toBeUndefined();
    expect(small.mesh.material.uniforms.uFine).toBeUndefined();
    expect(fallback.mesh.material.defines.GAS_EDGE).toBe('6.0');
    // (the thin scatter of stars over the dark, at the Star Wars galaxy's strength, on every tier)
    expect(LOOK.scatter).toBe(0.16);
    for (const b of [small, fallback]) expect(b.mesh.material.defines.SCATTER).toBe(`${LOOK.scatter}`);
    small.dispose();
    fallback.dispose();
  });

  it('does nothing once disposed, or with no renderer', async () => {
    const r = fakeRenderer();
    const b = band({ renderer: r });
    const spy = vi.spyOn(b.mesh.material, 'dispose');
    b.dispose();
    b.dispose();
    expect(spy).toHaveBeenCalledTimes(1);
    b.bake();
    b.bakeFace(0);
    await b.prepare();
    b.setVantage({ core: [0, 1, 0], near: 1, side: 1, inside: 1 });
    b.setGas(new THREE.CubeTexture(), null, 1);
    expect(r.render).not.toHaveBeenCalled();
    expect(b.mesh.material.uniforms.uNear.value).toBe(0.3);
    expect(b.mesh.material.uniforms.uGas.value).toBe(0);
    const none = band();
    none.bake();
    await none.prepare();
    expect(none.mesh.material.uniforms.uLit.value).toBe(0);
    none.dispose();
  });
});

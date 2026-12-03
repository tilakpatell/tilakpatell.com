import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../lib/three/renderer', () => ({ precompile: vi.fn(() => Promise.resolve()) }));
const { precompile } = await import('../../../lib/three/renderer');
const { LIGHT, createGasPass } = await import('./gasPass');
const { GAS_MOST } = await import('./gas');
const { fakeRenderer } = await import('./fixtures/renderer');
const { EMIT } = await import('../nebula/tone');

const body = (over = {}) => ({ centre: [2, 0.1, -1], r: 1.5, colours: ['#ff0000', '#00ff00', '#0000ff'], seed: 'G:1,1:0', form: 'nursery', fine: 2, dust: 0.4, glow: 0.9, ...over });
const gas = (key, n = 1) => ({ key, bodies: Array.from({ length: n }, (_, i) => body({ seed: `G:${i}` })) });
const pass = (r) => createGasPass({ renderer: r, small: true });
const uniformsOf = (r) => r.scene.children[0].material.uniforms;

describe('the gas pass', () => {
  it('makes a sky a face a step into the cube not shown, and shows it only when it is whole', () => {
    const r = fakeRenderer();
    const p = pass(r);
    const before = p.textures();
    expect(before.a).toBe(before.b);
    expect(before.mix).toBe(1);
    expect(p.shown()).toBe(null);
    expect(p.step(0.016)).toBe(false); // (nothing wanted: nothing drawn)
    p.want(gas('a'));
    for (let i = 0; i < 5; i++) expect(p.step(0.016)).toBe(true);
    expect(r.render).toHaveBeenCalledTimes(5);
    expect(p.textures().b).toBe(before.b);
    p.step(0.016);
    expect(r.render).toHaveBeenCalledTimes(6);
    expect(r.faces.map((f) => f.face)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(new Set(r.faces.map((f) => f.target)).size).toBe(1);
    const after = p.textures();
    expect(after.a).toBe(before.b);
    expect(after.b).toBe(r.faces[0].target.texture);
    expect(after.b).not.toBe(before.b);
    expect(after.mix).toBe(0);
    expect(p.shown()).toBe('a');
    p.dispose();
  });

  it('eases across over a second, then rests until the key changes', () => {
    const r = fakeRenderer();
    const p = pass(r);
    p.want(gas('a'));
    for (let i = 0; i < 6; i++) p.step(0.016);
    expect(p.step(0.25)).toBe(true);
    expect(p.textures().mix).toBeCloseTo(0.25, 6);
    p.want(gas('b')); // (asked for mid-ease: it waits its turn)
    for (let i = 0; i < 3; i++) p.step(0.25);
    expect(p.textures().mix).toBe(1);
    expect(r.render).toHaveBeenCalledTimes(6);
    p.step(0.016);
    expect(r.render).toHaveBeenCalledTimes(7);
    for (let i = 0; i < 5; i++) p.step(0.016);
    for (let i = 0; i < 80; i++) p.step(0.016);
    p.want(gas('b'));
    expect(p.step(0.016)).toBe(false);
    expect(r.render).toHaveBeenCalledTimes(12);
    p.dispose();
  });

  it('writes the bodies as the march reads them, and leaves the renderer as it was', () => {
    const r = fakeRenderer();
    const p = pass(r);
    p.want(gas('a', 2));
    p.step(0.016);
    const u = uniformsOf(r);
    expect(u.uCount.value).toBe(2);
    expect(u.uBody.value[0].toArray()).toEqual([2, 0.1, -1, 1.5]);
    expect(u.uKind.value[0].w).toBe(2); // (a nursery)
    expect(u.uTraits.value[0].toArray().slice(0, 3)).toEqual([2, 0.4, 0.9]);
    expect(u.uC0.value[0].getHexString()).toBe('ff0000');
    expect(u.uKind.value[0].x).not.toBe(u.uKind.value[1].x);
    expect(u.uTime.value).toBe(0);
    expect(u.uEmit.value).toBeCloseTo(EMIT * LIGHT, 10);
    expect(u.uBody.value).toHaveLength(GAS_MOST);
    expect(r.drew).toEqual({ autoClear: true, toneMapping: THREE.NoToneMapping, xr: false });
    expect(r.target).toBe(r.before);
    expect(r.toneMapping).toBe(THREE.ACESFilmicToneMapping);
    p.dispose();
  });

  it('finishes what is left at once, with no ease', () => {
    const r = fakeRenderer();
    const p = pass(r);
    p.want(gas('a'));
    p.step(0.016);
    p.step(0.016);
    p.finish();
    expect(r.render).toHaveBeenCalledTimes(6);
    expect(p.textures().mix).toBe(1);
    expect(p.textures().a).toBe(p.textures().b);
    expect(p.step(0.016)).toBe(false);
    // (a jump's: wanted and finished in one go, the making under way dropped for it)
    p.want(gas('b'));
    p.step(0.016);
    p.want(gas('c', 3));
    p.finish();
    expect(r.render).toHaveBeenCalledTimes(13);
    expect(uniformsOf(r).uCount.value).toBe(3);
    expect(p.textures().mix).toBe(1);
    p.finish();
    expect(r.render).toHaveBeenCalledTimes(13);
    p.dispose();
  });

  it('drops a sky no longer wanted for the one that is', () => {
    const r = fakeRenderer();
    const p = pass(r);
    p.want(gas('a'));
    p.step(0.016);
    p.step(0.016);
    p.want(gas('b', 2));
    for (let i = 0; i < 6; i++) p.step(0.016);
    expect(r.render).toHaveBeenCalledTimes(8);
    expect(r.faces.slice(2).map((f) => f.face)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(uniformsOf(r).uCount.value).toBe(2);
    expect(p.textures().mix).toBe(0);
    p.dispose();
  });

  it('clears to nothing where there is no gas', () => {
    const r = fakeRenderer();
    const p = pass(r);
    p.want(gas('a'));
    p.finish();
    p.want({ key: 'none', bodies: [] });
    p.finish();
    expect(r.render).toHaveBeenCalledTimes(12);
    expect(uniformsOf(r).uCount.value).toBe(0);
    p.dispose();
  });

  it('frees both cubes mid-making, and does nothing after', async () => {
    const r = fakeRenderer();
    const p = pass(r);
    await p.prepare();
    expect(precompile).toHaveBeenCalledTimes(1);
    p.want(gas('a'));
    p.step(0.016);
    const freed = vi.spyOn(THREE.RenderTarget.prototype, 'dispose');
    p.dispose();
    p.dispose();
    expect(freed.mock.contexts.map((t) => t.isWebGLCubeRenderTarget)).toEqual([true, true]);
    expect(new Set(freed.mock.contexts).size).toBe(2);
    freed.mockRestore();
    p.want(gas('b'));
    expect(p.step(0.016)).toBe(false);
    p.finish();
    await p.prepare();
    expect(r.render).toHaveBeenCalledTimes(1);
    expect(precompile).toHaveBeenCalledTimes(1);
    const none = createGasPass({ small: true });
    none.want(gas('a'));
    expect(none.step(0.016)).toBe(false);
    none.finish();
    none.dispose();
  });
});

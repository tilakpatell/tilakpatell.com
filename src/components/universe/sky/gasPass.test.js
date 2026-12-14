import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../lib/three/renderer', () => ({ precompile: vi.fn(() => Promise.resolve()) }));
const { precompile } = await import('../../../lib/three/renderer');
const { LIGHT, createGasPass, gasParts } = await import('./gasPass');
const { GAS_MOST, gasSize } = await import('./gas');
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
    expect(p.drew()).toBe(false);
    p.want(gas('a'));
    for (let i = 0; i < 5; i++) {
      expect(p.step(0.016)).toBe(true);
      expect(p.drew()).toBe(true); // (so the frame has had its making: ../mapSky.js)
    }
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
    // (easing is no draw)
    expect(p.step(0.016)).toBe(true);
    expect(p.drew()).toBe(false);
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

  it('in a jump’s dark, drops a sky no longer wanted for the one that is', () => {
    const r = fakeRenderer();
    const p = pass(r);
    p.want(gas('a'));
    p.step(0.016, r, true);
    p.step(0.016, r, true);
    p.want(gas('b', 2));
    for (let i = 0; i < 6; i++) p.step(0.016, r, true);
    expect(r.render).toHaveBeenCalledTimes(8);
    expect(r.faces.slice(2).map((f) => f.face)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(uniformsOf(r).uCount.value).toBe(2);
    expect(p.textures().mix).toBe(0);
    p.dispose();
  });

  it('in a jump’s dark, ends an ease still going and begins the sky wanted since, a face a step', () => {
    const r = fakeRenderer();
    const p = pass(r);
    p.want(gas('a'));
    p.finish();
    p.want(gas('b'));
    for (let i = 0; i < 6; i++) p.step(0.016);
    expect(p.textures().mix).toBe(0); // (b whole, easing in)
    const before = r.render.mock.calls.length;
    p.want(gas('c', 2));
    p.step(0.016, r, true);
    expect(p.textures().mix).toBe(1);
    expect(p.textures().a).toBe(p.textures().b);
    expect(r.render.mock.calls.length).toBe(before + 1); // (c’s first face, not the ease’s end)
    p.finish();
    expect(r.render.mock.calls.length).toBe(before + 6); // (five left for the finish, not six)
    expect(uniformsOf(r).uCount.value).toBe(2);
    // in the open, the ease runs on as before
    p.want(gas('d'));
    for (let i = 0; i < 6; i++) p.step(0.016);
    p.want(gas('e'));
    expect(p.step(0.016)).toBe(true);
    expect(p.textures().mix).toBeGreaterThan(0);
    expect(p.textures().mix).toBeLessThan(1);
    p.dispose();
  });

  it('in the open, finishes the sky it began before it begins the one wanted since', () => {
    // (a slow chip at speed wants a new sky before the last is made: dropping it each time would show none)
    const r = fakeRenderer();
    const p = pass(r);
    p.want(gas('a'));
    p.step(0.016);
    p.step(0.016);
    p.want(gas('b', 2));
    for (let i = 0; i < 4; i++) p.step(0.016);
    expect(p.shown()).toBe('a');
    expect(uniformsOf(r).uCount.value).toBe(1);
    // (eased across, then the next)
    p.step(1.1);
    for (let i = 0; i < 6; i++) p.step(0.016);
    expect(p.shown()).toBe('b');
    expect(r.render).toHaveBeenCalledTimes(12);
    p.dispose();
  });

  it('makes a face in strips where a face is too dear for a frame, and whole faces in a jump’s dark', () => {
    expect(['low', 'mid', 'high', 'ultra'].map((level) => gasParts(gasSize({ level })))).toEqual([1, 5, 12, 21]);
    const r = fakeRenderer();
    const p = createGasPass({ renderer: r, level: 'mid' });
    expect(p.parts).toBe(5);
    p.want(gas('a'));
    for (let i = 0; i < 29; i++) {
      expect(p.step(0.016)).toBe(true);
      expect(p.drew()).toBe(true);
    }
    expect(p.shown()).toBe(null);
    expect(r.faces.map((f) => f.face)).toEqual(Array.from({ length: 29 }, (_, i) => Math.floor(i / 5)));
    const rows = Math.ceil(gasSize({ level: 'mid' }) / 5);
    expect(r.strips.slice(0, 6)).toEqual([0, 1, 2, 3, 4, 0].map((k) => [0, k * rows, gasSize({ level: 'mid' }), rows]));
    p.step(0.016);
    expect(p.shown()).toBe('a');
    // (a jump's: a face part made is drawn again whole, and the rest a face a step)
    p.step(1.1);
    p.want(gas('b'));
    p.step(0.016);
    p.step(0.016);
    const before = r.render.mock.calls.length;
    for (let i = 0; i < 6; i++) p.step(0.016, r, true);
    expect(r.render).toHaveBeenCalledTimes(before + 6);
    expect(r.strips.slice(before)).toEqual([null, null, null, null, null, null]);
    expect(r.faces.slice(before).map((f) => f.face)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(p.shown()).toBe('b');
    // (the pace stepped down: twice the strips, from the next sky on)
    p.step(1.1);
    p.want(gas('d'));
    p.step(0.016);
    p.setSlow(2);
    expect(p.parts).toBe(5);
    for (let i = 0; i < 29; i++) p.step(0.016);
    expect(p.shown()).toBe('d');
    expect(p.parts).toBe(5);
    p.step(1.1);
    p.want(gas('e'));
    p.step(0.016);
    expect(p.parts).toBe(10);
    expect(r.strips.at(-1)).toEqual([0, 0, gasSize({ level: 'mid' }), Math.ceil(gasSize({ level: 'mid' }) / 10)]);
    p.setSlow(1);
    // (and finish leaves nothing in strips)
    p.want(gas('c'));
    p.finish();
    expect(r.strips.slice(-6)).toEqual([null, null, null, null, null, null]);
    expect(p.shown()).toBe('c');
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

  it.each(['cloud', 'shell', 'nursery'].flatMap(form =>
    ['between faces', 'after all faces'].map(timing => [form, timing])
  ))('refreshes a stationary %s once when its worker finishes %s', (form, timing) => {
    let worker;
    vi.stubGlobal('Worker', class {
      constructor() { worker = this; }
      postMessage() {}
      terminate() {}
    });
    const r = fakeRenderer();
    const p = createGasPass({ renderer: r, level: 'high' });
    try {
      p.want({ key: form, bodies: [body({ form })] });
      p.step(.016, r, true);
      const u = uniformsOf(r);
      const initial = u.uNurseryNoise.value;
      expect(u.uNurseryReady.value).toBe(0);
      if (timing === 'after all faces') p.finish();
      worker.onmessage({ data: new Uint8Array(64 ** 3 * 4) });
      expect(u.uNurseryNoise.value).toBe(initial);
      expect(u.uNurseryReady.value).toBe(0);
      if (timing === 'between faces') p.finish();
      expect(r.render).toHaveBeenCalledTimes(6);
      for (let i = 0; i < 6; i++) {
        expect(p.step(.016, r, true)).toBe(true);
        expect(u.uNurseryReady.value).toBe(1);
        expect(u.uNurseryNoise.value).not.toBe(initial);
      }
      expect(r.faces.map((f) => f.face)).toEqual([0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5]);
      p.step(1);
      expect(p.step(.016)).toBe(false);
      expect(p.shown()).toBe(form);
    } finally {
      p.dispose();
      vi.unstubAllGlobals();
    }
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

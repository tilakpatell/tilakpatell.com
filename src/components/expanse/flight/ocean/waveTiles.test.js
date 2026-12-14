import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LINGER, PACK, breakOf, thresholdOf, waveTiles } from './waveTiles';
import { SEA_ASTRA, SEA_OWN } from './switches';
import { OCEAN_LEVELS } from './levels';
import { seaState } from './seaState';
import { CASCADES, heightAt } from './spectrum';

const state = seaState({ seed: 9.5, g: 9.81, pressure: 1 }, 11);
function fakeRenderer({ float = true } = {}) {
  let target = null;
  const drawn = [];
  return {
    drawn,
    extensions: { has: (n) => float && n === 'EXT_color_buffer_float' },
    capabilities: { getMaxAnisotropy: () => 16 },
    xr: { enabled: true },
    info: { autoReset: true },
    shadowMap: { autoUpdate: true },
    getRenderTarget: () => target,
    setRenderTarget: (t) => { target = t; },
    render: (scene) => drawn.push({ target, u: { ...Object.fromEntries(Object.entries(scene.children[0].material.uniforms).map(([k, v]) => [k, v.value?.isTexture ? v.value : ArrayBuffer.isView(v.value) ? v.value.slice() : v.value?.clone?.() ?? v.value])) } }),
  };
}

describe('the sea’s wave tiles', () => {
  it('draws nothing until it is told the sea, then one tile a cascade at the level’s size', () => {
    const tiles = waveTiles(OCEAN_LEVELS.mid);
    const r = fakeRenderer();
    expect(tiles.draw(r)).toBe(false);
    tiles.update(state, 4);
    expect(tiles.draw(r)).toBe(true);
    expect(r.drawn).toHaveLength(3);
    for (const [i, t] of tiles.textures.entries()) {
      expect(r.drawn[i].target.width).toBe(256);
      expect(t.wrapS).toBe(THREE.RepeatWrapping);
      expect(t.generateMipmaps).toBe(true);
      expect(t.type).toBe(THREE.HalfFloatType);
    }
    // (and leaves the renderer as it found it)
    expect(r.getRenderTarget()).toBeNull();
    expect(r.xr.enabled).toBe(true);
    expect(r.shadowMap.autoUpdate).toBe(true);
    expect(r.info.autoReset).toBe(true);
    // (the same frame asked for twice, as a second pass of the scene does: drawn once)
    expect(tiles.draw(r)).toBe(false);
    tiles.dispose();
  });

  it('keeps every phase wrapped however long the flight, and the same waves ./spectrum.js sums', () => {
    const tiles = waveTiles(OCEAN_LEVELS.low);
    const r = fakeRenderer();
    tiles.update(state, 86400.25);
    tiles.draw(r);
    for (const d of r.drawn) for (let j = 2; j < d.u.uModes.length; j += 4) expect(Math.abs(d.u.uModes[j])).toBeLessThan(2 * Math.PI);
    expect(tiles.sea.map((s) => s.cascade)).toEqual([...CASCADES]);
    expect(Number.isFinite(heightAt(tiles.sea, 12, 34, 86400.25))).toBe(true);
    expect(tiles.metres[1]).toBeGreaterThan(tiles.metres[2] * 0.5);
    tiles.dispose();
  });

  it('lets foam linger from the frame before, fading, and forgets it across a gap', () => {
    const tiles = waveTiles(OCEAN_LEVELS.mid);
    const r = fakeRenderer();
    tiles.update(state, 10);
    tiles.draw(r);
    expect(r.drawn[1].u.uPersistence).toBe(0);
    tiles.update(state, 10.1);
    tiles.draw(r);
    // (in this breeze: LINGER, a little longer for the little that breaks)
    expect(r.drawn[4].u.uPersistence).toBeGreaterThanOrEqual(Math.exp(-0.1 / LINGER.sea));
    expect(r.drawn[4].u.uPersistence).toBeLessThan(Math.exp(-0.1 / (3 * LINGER.sea)) + 1e-9);
    // (it reads the tile it drew the frame before, never the one it is drawing)
    expect(r.drawn[4].u.uPrevious).toBe(r.drawn[1].target.texture);
    expect(r.drawn[4].target).not.toBe(r.drawn[1].target);
    tiles.update(state, 60);
    tiles.draw(r);
    expect(r.drawn[7].u.uPersistence).toBe(0);
    tiles.dispose();
  });

  it('sets how readily a crest breaks from the wind: nothing in a calm, sooner the harder it blows', () => {
    expect(thresholdOf(0, 0.01)).toBe(1e6);
    expect(thresholdOf(0.2, 0)).toBe(1e6);
    expect(thresholdOf(0.01, 0.01)).toBeCloseTo(2.1 * 0.1 * 2.326348, 4);
    expect(thresholdOf(0.2, 0.01)).toBeLessThan(thresholdOf(0.01, 0.01));
    expect(thresholdOf(0.01, 0.01, true)).toBeCloseTo(0.64 * thresholdOf(0.01, 0.01), 9);
    const at = (wind) => {
      const tiles = waveTiles(OCEAN_LEVELS.low), r = fakeRenderer();
      tiles.update(seaState({ seed: 9.5, g: 9.81, pressure: 1 }, wind), 1);
      tiles.draw(r);
      tiles.dispose();
      return r.drawn[1].u.uBreak.x / Math.sqrt(tiles.slopeVar[1]);
    };
    expect(at(0.5)).toBeGreaterThan(1e5);
    expect(at(20)).toBeLessThan(at(9));
  });

  it('at Astra’s switches draws Astra’s two tiles with Astra’s own breaking rule and plain lingering', () => {
    const tiles = waveTiles(OCEAN_LEVELS.mid, SEA_ASTRA), r = fakeRenderer();
    tiles.update(state, 10);
    tiles.draw(r);
    expect(r.drawn).toHaveLength(2);
    expect(tiles.metres[0]).toBe(0);
    expect(tiles.slopeVar[0]).toBe(0);
    // (the swell's sampler is still bound, to the sea's tile, weighted nothing)
    expect(tiles.textures[0]).toBe(tiles.textures[1]);
    const threshold = 0.443 - 0.194 * state.breaking;
    expect(r.drawn[0].u.uBreak.x).toBeCloseTo(threshold - 0.072, 6);
    expect(r.drawn[0].u.uBreak.y).toBeCloseTo(threshold + 0.087, 6);
    tiles.update(state, 10.1);
    tiles.draw(r);
    expect(r.drawn[2].u.uPersistence).toBeCloseTo(Math.exp(-0.1 / LINGER.sea), 6);
    expect(breakOf(SEA_OWN, state, 0.01, 0.01, false)).toEqual([0.86 * thresholdOf(0.01, 0.01), 1.16 * thresholdOf(0.01, 0.01)]);
    tiles.dispose();
  });

  it('redraws every other frame on Low, every frame above', () => {
    const count = (level) => {
      const tiles = waveTiles(level), r = fakeRenderer();
      for (let f = 0; f < 6; f++) { tiles.update(state, f / 60); tiles.draw(r); }
      tiles.dispose();
      return r.drawn.length / 3;
    };
    expect(count(OCEAN_LEVELS.low)).toBe(3);
    expect(count(OCEAN_LEVELS.high)).toBe(6);
  });

  it('packs into bytes where no float target is to be had, and says how to unpack', () => {
    const tiles = waveTiles(OCEAN_LEVELS.low);
    const r = fakeRenderer({ float: false });
    tiles.update(state, 1);
    tiles.draw(r);
    expect(tiles.textures[0].type).toBe(THREE.UnsignedByteType);
    expect(tiles.bias).toBe(0.5);
    expect(tiles.unpackH[1]).toBeCloseTo(1 / PACK.sea[0]);
    expect(r.drawn[2].u.uPack.toArray()).toEqual([PACK.chop[0], PACK.chop[1], 0.5]);
    tiles.dispose();
  });

  it('re-weights the waves only when the weather has moved them', () => {
    const tiles = waveTiles(OCEAN_LEVELS.low);
    tiles.update(state, 0);
    const before = tiles.sea[1].modes.slice();
    tiles.update(state, 1);
    expect(tiles.sea[1].modes).toEqual(before);
    tiles.update(seaState({ seed: 9.5, g: 9.81, pressure: 1 }, 24), 2);
    expect(tiles.sea[1].modes).not.toEqual(before);
    expect(tiles.slopeVar[1]).toBeGreaterThan(0);
    tiles.dispose();
  });
});

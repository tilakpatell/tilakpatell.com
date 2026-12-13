import { describe, expect, it } from 'vitest';
import { leafLight, ringOf, skyOpen, sunSeen } from './horizon';
import { makeLeaf } from '../../../lib/land/flight/leafMesh';
import { leafOf } from '../../../lib/land/flight/quadtree';

const flatField = { heightAt: () => 0 };
// a leaf of a field, made the way the worker makes it
const leafWith = (heightAt, { d = 6, ix = 0, iz = 0, n = 17 } = {}) => {
  const leaf = leafOf(d, ix, iz);
  const out = makeLeaf({ id: 't', clutter: [] }, leaf, { n, field: { heightAt } });
  return { leaf, n, out };
};
const sunOf = (el, az = 0) => [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];

describe('the sun over the horizon', () => {
  it('is all there well over it, none well under it, half at it', () => {
    expect(sunSeen(Math.tan(0.4), Math.tan(0.1))).toBe(1);
    expect(sunSeen(Math.tan(0.1), Math.tan(0.4))).toBe(0);
    expect(sunSeen(0.3, 0.3)).toBeCloseTo(0.5, 6);
    expect(sunSeen(1, -Infinity)).toBe(1);
  });
  it('comes in as the sun climbs past the horizon, never going back', () => {
    let last = -1;
    for (let el = -0.2; el <= 0.4; el += 0.005) {
      const s = sunSeen(Math.tan(el), Math.tan(0.1));
      expect(s).toBeGreaterThanOrEqual(last);
      last = s;
    }
  });
});

describe('the sky seen', () => {
  it('is all of it on open ground or a crest, less in a hollow', () => {
    expect(skyOpen([0, 0, 0, 0])).toBe(1);
    expect(skyOpen([-1, -0.5, -2])).toBe(1);
    expect(skyOpen([1, 1, 1, 1])).toBeCloseTo(1 - Math.SQRT1_2, 6);
    expect(skyOpen([1e9, 1e9])).toBeCloseTo(0, 6);
    expect(skyOpen([])).toBe(1);
  });
});

describe('a leaf’s light', () => {
  it('walks the ring as makeLeaf hangs the skirt', () => {
    const { n, out } = leafWith(() => 0);
    const step = out.step;
    ringOf(n).forEach(([ix, iz], k) => {
      const v = n * n + k;
      expect([out.positions[v * 3], out.positions[v * 3 + 2]]).toEqual([ix * step, iz * step]);
    });
  });
  it('is full sun and full sky on flat ground under a high sun', () => {
    const { leaf, n, out } = leafWith(() => 0);
    const light = leafLight({ leaf, n, heights: out.heights, heightAt: flatField.heightAt, sun: sunOf(0.6) });
    expect(light.length).toBe((out.positions.length / 3) * 2);
    expect(Math.min(...light)).toBe(255);
  });
  it('puts the foot of a wall that faces from the sun in its shadow, and leaves the far side lit', () => {
    // a ridge 60 m high along z, at x = 128; the sun low in the +x (az π/2)
    const ridge = (x) => 60 * Math.exp(-(((x - 128) / 10) ** 2));
    const { leaf, n, out } = leafWith((x) => ridge(x), { n: 33 });
    const light = leafLight({ leaf, n, heights: out.heights, heightAt: (x) => ridge(x), sun: sunOf(0.2, Math.PI / 2) });
    const sunAtX = (x) => {
      const ix = Math.round(x / out.step), iz = 16;
      return light[(iz * n + ix) * 2];
    };
    // west of the ridge, away from the sun in +x: shadowed for 60 / tan(0.2) ≈ 300 m
    expect(sunAtX(96)).toBe(0);
    // east of it, facing the sun: lit
    expect(sunAtX(200)).toBe(255);
  });
  it('is darker in the sky at the bottom of a pit than on the plain round it', () => {
    const pit = (x, z) => -40 * Math.exp(-((x - 128) ** 2 + (z - 128) ** 2) / 900);
    const { leaf, n, out } = leafWith(pit, { n: 33 });
    const light = leafLight({ leaf, n, heights: out.heights, heightAt: pit, sun: sunOf(1.2) });
    const sky = (ix, iz) => light[(iz * n + ix) * 2 + 1];
    expect(sky(16, 16)).toBeLessThan(sky(2, 2) - 40);
  });
  it('agrees with a neighbour of its depth along the edge they share', () => {
    const wave = (x, z) => 30 * Math.sin(x / 37) * Math.cos(z / 53);
    const a = leafWith(wave, { ix: 3, iz: 4, n: 33 });
    const b = leafWith(wave, { ix: 4, iz: 4, n: 33 });
    const sun = sunOf(0.3, 1);
    const la = leafLight({ leaf: a.leaf, n: 33, heights: a.out.heights, heightAt: wave, sun });
    const lb = leafLight({ leaf: b.leaf, n: 33, heights: b.out.heights, heightAt: wave, sun });
    let worst = 0;
    for (let iz = 0; iz < 33; iz++) worst = Math.max(worst, Math.abs(la[(iz * 33 + 32) * 2] - lb[(iz * 33) * 2]));
    expect(worst).toBe(0);
  });
});

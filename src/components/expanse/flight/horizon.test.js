import { describe, expect, it } from 'vitest';
import { CODE, SOFT, angleOf, codeOf, leafLight, ringOf, seenFrom, skyOpen, sunSeen } from './horizon';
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

describe('a leaf’s horizon, for a sun that moves', () => {
  it('codes the horizon’s angle a byte and reads it back within a step', () => {
    expect(codeOf(-2)).toBe(0);
    expect(codeOf(2)).toBe(255);
    for (let a = CODE.from; a <= CODE.from + CODE.span; a += 0.013) expect(Math.abs(angleOf(codeOf(a)) - a)).toBeLessThanOrEqual(CODE.span / 255 / 2 + 1e-9);
    // (a step well under the sun's soft edge)
    expect(CODE.span / 255).toBeLessThan(SOFT / 4);
    // the shader's line is the baked rule's: the sun over the horizon, by their angles
    for (const [el, top] of [[0.2, 0.1], [0.1, 0.2], [0.3, 0.3], [0.31, 0.3]]) expect(seenFrom(el, top)).toBeCloseTo(sunSeen(Math.tan(el), Math.tan(top)), 12);
  });
  it('keeps three a vertex: the horizon toward each way, and the sky', () => {
    const { leaf, n, out } = leafWith(() => 0);
    const light = leafLight({ leaf, n, heights: out.heights, heightAt: flatField.heightAt, ways: [[1, 0], [-1, 0]] });
    expect(light.length).toBe((out.positions.length / 3) * 3);
    // flat ground: the horizon level both ways, the whole sky
    for (let v = 0; v < light.length / 3; v++) {
      expect(angleOf(light[v * 3])).toBeCloseTo(0, 2);
      expect(angleOf(light[v * 3 + 1])).toBeCloseTo(0, 2);
      expect(light[v * 3 + 2]).toBe(255);
    }
  });
  it('shades the foot of a ridge from a low sun beyond it and lights it once the sun clears it, with no new bake', () => {
    const ridge = (x) => 60 * Math.exp(-(((x - 128) / 10) ** 2));
    const { leaf, n, out } = leafWith((x) => ridge(x), { n: 33 });
    // the sun rises in +x and sets in −x
    const light = leafLight({ leaf, n, heights: out.heights, heightAt: (x) => ridge(x), ways: [[1, 0], [-1, 0]] });
    const top = (x, way) => angleOf(light[(16 * n + Math.round(x / out.step)) * 3 + way]);
    // west of the ridge the morning's horizon stands high, the evening's is level; east of it the other way round
    expect(top(96, 0)).toBeGreaterThan(0.5);
    expect(top(96, 1)).toBeLessThan(0.05);
    expect(top(160, 1)).toBeGreaterThan(0.5);
    expect(top(160, 0)).toBeLessThan(0.05);
    // a morning sun 0.2 up leaves the west foot dark, one a radian up lights it; the east foot is lit by both
    expect(seenFrom(0.2, top(96, 0))).toBe(0);
    expect(seenFrom(1.2, top(96, 0))).toBe(1);
    expect(seenFrom(0.2, top(160, 0))).toBe(1);
  });
  it('agrees with a neighbour along the edge they share, and reads one way once when both are the same', () => {
    const wave = (x, z) => 30 * Math.sin(x / 37) * Math.cos(z / 53);
    const a = leafWith(wave, { ix: 3, iz: 4, n: 33 });
    const b = leafWith(wave, { ix: 4, iz: 4, n: 33 });
    const ways = [[Math.cos(1), Math.sin(1)], [Math.cos(4), Math.sin(4)]];
    const la = leafLight({ leaf: a.leaf, n: 33, heights: a.out.heights, heightAt: wave, ways, contact: true });
    const lb = leafLight({ leaf: b.leaf, n: 33, heights: b.out.heights, heightAt: wave, ways, contact: true });
    let worst = 0;
    for (let iz = 0; iz < 33; iz++) for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(la[(iz * 33 + 32) * 3 + c] - lb[iz * 33 * 3 + c]));
    expect(worst).toBe(0);
    const one = leafLight({ leaf: a.leaf, n: 33, heights: a.out.heights, heightAt: wave, ways: [ways[0], ways[0]] });
    for (let v = 0; v < one.length / 3; v++) expect(one[v * 3]).toBe(one[v * 3 + 1]);
  });
});

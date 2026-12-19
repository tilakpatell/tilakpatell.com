import { existsSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { NEAR_BAND, FADE, FPS, HALF_MAX, RATE, bonesTexture, closeOf, cutOf, crowdShader, fadeAt, layerSpan, frameAt, packRows, recolourWeight, strideRate } from './crowd';
import { FOLK } from './folk';

describe('crowd', () => {
  it('keeps the bones in half floats when they fit, to a few millimetres', () => {
    const data = new Float32Array([0.5, -1.25, 1.7342, 0.0011, 0.9999, -0.3, 2.5, 1]);
    const tex = bonesTexture(data, 2, 1);
    expect(tex.type).toBe(THREE.HalfFloatType);
    const back = [...tex.image.data].map((h) => THREE.DataUtils.fromHalfFloat(h));
    back.forEach((v, i) => expect(Math.abs(v - data[i])).toBeLessThan(0.004));
    // (a number too big for that: floats, as it was)
    const big = bonesTexture(new Float32Array([0, HALF_MAX * 2, 0, 0]), 1, 1);
    expect(big.type).toBe(THREE.FloatType);
  });

  it('has every body’s far model beside its whole one', () => {
    for (const s of Object.values(FOLK)) expect(existsSync(join('public', s.url.replace(/\.glb$/, '.lo.glb'))), s.url).toBe(true);
  });

  it('finds the frames a copy is between, round the loop', () => {
    expect(frameAt(0, 30)).toEqual([0, 1, 0]);
    const [f0, f1, a] = frameAt(0.5 / FPS, 30);
    expect([f0, f1]).toEqual([0, 1]);
    expect(a).toBeCloseTo(0.5);
    expect(frameAt(29.5 / FPS, 30).slice(0, 2)).toEqual([29, 0]); // (the last frame runs into the first)
    expect(frameAt(1, 30)[0]).toBe(0); // (a second of a second-long clip: its start again)
    expect(frameAt(0, 30, FPS, 1, -0.5 / FPS)[0]).toBe(29); // (a phase before the start)
    expect(frameAt(1 / FPS, 30, FPS, 2)[0]).toBe(2); // (twice as fast)
  });

  it('eases a copy into a new clip, from nothing to all of it, never back', () => {
    expect(fadeAt(10, 10)).toBe(0);
    expect(fadeAt(10 + FADE, 10)).toBe(1);
    expect(fadeAt(10 + FADE / 2, 10)).toBeCloseTo(0.5);
    expect(fadeAt(99, 10)).toBe(1); // (long done)
    expect(fadeAt(5, 10)).toBe(1); // (the clock gone back past the switch: no fade, not a stuck one)
    expect(fadeAt(10, 10, 0)).toBe(1); // (no fade asked)
    let was = -1;
    for (let i = 0; i <= 100; i++) {
      const w = fadeAt(10 + (i / 100) * FADE, 10);
      expect(w).toBeGreaterThanOrEqual(was);
      expect(w).toBeGreaterThanOrEqual(0);
      expect(w).toBeLessThanOrEqual(1);
      was = w;
    }
    // (eased at both ends: it leaves and arrives slowly)
    expect(fadeAt(10 + FADE * 0.05, 10)).toBeLessThan(0.05);
    expect(fadeAt(10 + FADE * 0.95, 10)).toBeGreaterThan(0.95);
  });

  it('plays a walk at the rate its stride keeps to the ground', () => {
    expect(strideRate(1.25, 1.25)).toBe(1);
    expect(strideRate(0.9, 1.2)).toBeCloseTo(0.75);
    expect(strideRate(1.25, 0)).toBe(1); // (a clip that goes nowhere: as made)
    expect(strideRate(undefined, 1.2)).toBe(1);
    expect(strideRate(0, 1.2)).toBe(RATE[0]); // (stood still in a walk: the slowest amble, not a frozen one)
    expect(strideRate(20, 1.2)).toBe(RATE[1]);
  });

  it('loops both parts of a layered clip whole in one length', () => {
    expect(layerSpan(1.2, 1.2)).toEqual({ total: 1.2, lowerLoops: 1, upperLoops: 1 });
    const a = layerSpan(1.1, 3.3); // (a walk under a longer hold: the walk three times)
    expect(a.lowerLoops).toBe(3);
    expect(a.total).toBeCloseTo(3.3);
    expect(a.upperLoops).toBe(1);
    const b = layerSpan(1.1, 0.5); // (a quick strike: twice in a stride, a little slower)
    expect(b.lowerLoops).toBe(1);
    expect(b.upperLoops).toBe(2);
    for (const [l, u] of [[1, 7.3], [0.9, 0.31], [2.2, 1.7]]) {
      const s = layerSpan(l, u);
      expect(s.total / l).toBeCloseTo(Math.round(s.total / l));
      // (the arms played within a third of their own speed)
      expect(Math.abs((s.upperLoops * u) / s.total - 1)).toBeLessThan(0.34);
    }
  });

  it('packs a matrix’s top three rows, translation last', () => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(1, 2, 3), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.7), new THREE.Vector3(2, 2, 2));
    const out = new Float32Array(16);
    packRows(m, out, 4);
    const e = m.elements;
    expect([...out.slice(4, 8)].map((x) => +x.toFixed(5))).toEqual([e[0], e[4], e[8], e[12]].map((x) => +x.toFixed(5)));
    expect(out[4 + 3]).toBeCloseTo(1);
    expect(out[8 + 3]).toBeCloseTo(2);
    expect(out[12 + 3]).toBeCloseTo(3);
    expect(out[0]).toBe(0);
  });

  it('recolours silk and a blouse, and leaves skin, gold, white and black alone', () => {
    expect(recolourWeight([0.7, 0.06, 0.32])).toBeGreaterThan(0.95); // magenta silk
    expect(recolourWeight([0.8, 0.08, 0.12])).toBeGreaterThan(0.95); // a red blouse
    expect(recolourWeight([0.12, 0.55, 0.2])).toBeGreaterThan(0.95); // parrot green
    expect(recolourWeight([0.78, 0.55, 0.42])).toBe(0); // light brown skin
    expect(recolourWeight([0.55, 0.33, 0.2])).toBe(0); // brown skin
    expect(recolourWeight([0.88, 0.69, 0.24])).toBe(0); // gold zari
    expect(recolourWeight([0.95, 0.94, 0.92])).toBe(0); // white
    expect(recolourWeight([0.08, 0.06, 0.05])).toBe(0); // black hair
  });

  it('skins a standard material’s shader from the texture of bones, and dresses it', () => {
    const { vertexShader, fragmentShader } = crowdShader(THREE.ShaderLib.standard);
    expect(vertexShader).toContain('uniform sampler2D uBones;');
    expect(vertexShader).toContain('attribute vec4 skinIndex;');
    expect(vertexShader).toMatch(/objectNormal = \(crowdSkin \* vec4\(objectNormal, 0\.0\)\)\.xyz;/);
    expect(vertexShader).toMatch(/transformed = \(crowdSkin \* vec4\(transformed, 1\.0\)\)\.xyz;/);
    // (the normal's skin is worked out before the place's: both use it)
    expect(vertexShader.indexOf('mat4 crowdSkin')).toBeLessThan(vertexShader.indexOf('transformed = (crowdSkin'));
    expect(fragmentShader).toContain('varying vec4 vCloth;');
    expect(fragmentShader.indexOf('#include <map_fragment>')).toBeLessThan(fragmentShader.indexOf('vShirt.w > 0.5'));
  });
});

describe('the near cut', () => {
  it('swaps a copy only once it is past the cut by the band, either way', () => {
    const near = 10;
    const d2 = (d) => d * d;
    expect(closeOf(d2(9.9), near)).toBe(true); // (first seen: the cut itself)
    expect(closeOf(d2(10.1), near)).toBe(false);
    // (near: stays near until past near + BAND)
    expect(closeOf(d2(10 + NEAR_BAND * 0.9), near, true)).toBe(true);
    expect(closeOf(d2(10 + NEAR_BAND * 1.1), near, true)).toBe(false);
    // (far: stays far until inside near − BAND)
    expect(closeOf(d2(10 - NEAR_BAND * 0.9), near, false)).toBe(false);
    expect(closeOf(d2(10 - NEAR_BAND * 1.1), near, false)).toBe(true);
  });
  it('holds a copy steady when the eye bobs across the cut', () => {
    let was;
    const seen = [9.8, 10.2, 9.8, 10.2, 9.8].map((d) => (was = closeOf(d * d, 10, was)));
    expect(new Set(seen).size).toBe(1);
  });
});

describe('a shorter reach (a weak machine\'s draw distance)', () => {
  const d2 = (d) => d * d;
  it('draws a body with a far cut near, then far, whatever the reach', () => {
    expect(cutOf(d2(5), 10, 20, true)).toBe('near');
    expect(cutOf(d2(15), 10, 20, true)).toBe('far');
    expect(cutOf(d2(40), 10, 20, true)).toBe('far');
  });
  it('draws a body with no far cut whole within the reach, and not at all past it', () => {
    expect(cutOf(d2(15), 10, 20, false)).toBe('near');
    expect(cutOf(d2(25), 10, 20, false)).toBe(null);
  });
  it('holds a copy steady when the eye bobs across the reach', () => {
    let was;
    const seen = [19.8, 20.2, 19.8, 20.2].map((d) => (was = cutOf(d * d, 10, 20, false, was)));
    expect(new Set(seen).size).toBe(1);
  });
  it('changes nothing with no reach given (Infinity)', () => {
    expect(cutOf(d2(500), 10, Infinity, false)).toBe('near');
  });
});

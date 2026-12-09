import { existsSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FPS, HALF_MAX, bonesTexture, crowdShader, frameAt, packRows, recolourWeight } from './crowd';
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

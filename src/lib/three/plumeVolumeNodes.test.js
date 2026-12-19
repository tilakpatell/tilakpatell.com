import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as glsl from './plumeVolume';
import * as nodes from './plumeVolumeNodes';

// a bake as loadPlumeBake gives it, without the pictures: a mean and a detail of the right kinds
const bakeOf = (medium, length, width) => ({
  meta: { kind: 'ion', medium, length, width, mean: { s: 4, r: 2 }, detail: { theta: 2, r: 2, s: 2, rMax: 1.6, from: 1, window: 4.8, cols: 2, rows: 1 } },
  mean: new THREE.DataTexture(new Uint8Array(4 * 4 * 6), 4, 6),
  detail: new THREE.Data3DTexture(new Uint8Array(2 * 2 * 2 * 2), 2, 2, 2),
});

describe('plumeVolumeNodes, the twin of plumeVolume', () => {
  const vacuum = bakeOf('vacuum', 8, 5);
  const air = bakeOf('air', 8, 3);

  it('the same uniforms by name, the same values, and the same blend', () => {
    const a = glsl.createPlumeMaterial({ vacuum, air, steps: 20 });
    const n = nodes.createPlumeMaterial({ vacuum, air, steps: 20 });
    expect(n.isNodeMaterial).toBe(true);
    expect(Object.keys(n.uniforms).sort()).toEqual(Object.keys(a.uniforms).sort());
    for (const k of ['uSizeV', 'uSizeA', 'uMoreV', 'uMoreA']) expect(n.uniforms[k].value.toArray()).toEqual(a.uniforms[k].value.toArray());
    for (const k of ['uMeanV', 'uMeanA', 'uDetailV', 'uDetailA', 'uBody']) expect(n.uniforms[k].value).toBe(a.uniforms[k].value);
    for (const k of ['transparent', 'depthWrite', 'side', 'blending', 'blendSrc', 'blendDst', 'toneMapped']) expect(n[k]).toBe(a[k]);
  });

  it('driven alike: time, gain and the key set through the same names', () => {
    for (const m of [glsl.createPlumeMaterial({ vacuum, air }), nodes.createPlumeMaterial({ vacuum, air })]) {
      m.uniforms.uTime.value = 3;
      m.uniforms.uGain.value = 2;
      m.uniforms.uKey.value.set(1, 0, 0);
      expect([m.uniforms.uTime.value, m.uniforms.uGain.value, m.uniforms.uKey.value.x]).toEqual([3, 2, 1]);
    }
  });

  it('shares the steps, the box and the loader', () => {
    expect(nodes.PLUME_STEPS).toBe(glsl.PLUME_STEPS);
    expect(nodes.plumeBox).toBe(glsl.plumeBox);
    expect(nodes.loadPlumeBake).toBe(glsl.loadPlumeBake);
  });
});

describe('plumeVolume', () => {
  it('a box every bake of a kind fits in', () => {
    expect(glsl.plumeBox({ length: 8, width: 5 }, { length: 6, width: 3 })).toEqual({ width: 5, length: 8 });
    expect(glsl.plumeBox(null, undefined)).toEqual({ width: 1, length: 1 });
  });

  it('the march has the steps it is given, and a gas drive reads the blackbody table', () => {
    expect(glsl.plumeFrag(14)).toMatch(/#define STEPS 14\b/);
    expect(glsl.plumeFrag(2)).toMatch(/#define STEPS 4\b/);
    expect(glsl.plumeFrag(20, true)).toMatch(/texture2D\(uBody/);
    expect(glsl.plumeFrag(20, false)).not.toMatch(/texture2D\(uBody/);
  });

  it('the blackbody table runs from red to near white, its brightest channel 1', () => {
    const t = glsl.bodyTexture();
    expect(t).toBe(glsl.bodyTexture());
    const d = t.image.data;
    const at = (i) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]];
    const cold = at(0);
    const hot = at(t.image.width - 1);
    expect(Math.max(...cold)).toBeCloseTo(1, 5);
    expect(cold[0]).toBeGreaterThan(cold[2]);
    expect(hot[2] / hot[0]).toBeGreaterThan(cold[2] / cold[0]);
  });
});

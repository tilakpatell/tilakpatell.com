import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildElephants } from './heroelephants';
import { LEG, herd } from './elephantplan';

// a canvas that takes every stroke and draws nothing (there's none under node)
function fakeDocument() {
  const ctx = new Proxy(
    { measureText: () => ({ width: 10 }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) },
    {
      get: (o, k) => (k in o ? o[k] : () => ({ addColorStop() {} })),
      set: (o, k, v) => ((o[k] = v), true),
    },
  );
  return { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
}

const beatAt = (t, drop = false) => ({ bpm: 120, beat: t * 2, phase: (t * 2) % 1, hit: 1 - ((t * 2) % 1), bar: Math.floor(t / 2), barPhase: (t / 2) % 1, section: drop ? 'drop' : 'groove', u: 0, drop, level: 0.8 });
const elementCount = (g) => g.index?.count ?? g.attributes.position.count;
const at = (im, i) => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(im.instanceMatrix.array, i * 16));

describe('the temple elephants', () => {
  afterEach(() => {
    delete globalThis.document;
  });

  it('builds the herd as a few instanced draws, the same few for two as for four, fewer and lighter on low', () => {
    const cost = (detail) => {
      const scene = new THREE.Scene();
      const herdOf = buildElephants(scene, { detail });
      const ims = herdOf.group.children.filter((o) => o.isInstancedMesh);
      const tris = ims.reduce((n, im) => n + (elementCount(im.geometry) / 3) * im.count, 0);
      herdOf.dispose();
      expect(scene.children).toHaveLength(0);
      return { draws: ims.length, tris, each: tris / herd(detail).length };
    };
    const high = cost('high');
    const mid = cost('mid');
    const low = cost('low');
    expect(high.draws).toBe(mid.draws);
    expect(high.draws).toBeLessThan(45);
    expect(low.draws).toBeLessThan(high.draws);
    // (an elephant on low in well under half the triangles)
    expect(low.each).toBeLessThan(high.each * 0.45);
  });

  it('walks them in beside him, and stands them at their places at the party', () => {
    const scene = new THREE.Scene();
    const fx = [];
    const h = buildElephants(scene, { detail: 'high', fx: (o) => (fx.push(o), scene.add(o.points), o) });
    expect(fx).toHaveLength(8); // (a burst and a spray each)
    const body = h.group.children.find((o) => o.isInstancedMesh && o.count === 4 && elementCount(o.geometry) > 5000);
    h.update(0.016, 1, { phase: 'slowmo', u: 0.3 }, undefined);
    const walking = at(body, 0);
    expect(Math.abs(walking.x)).toBeGreaterThan(6);
    h.update(0.016, 2, { phase: 'party', u: 1 }, beatAt(2));
    herd('high').forEach((e, i) => {
      const p = at(body, i);
      expect(p.x).toBeCloseTo(e.spot.x, 3);
      expect(p.z).toBeCloseTo(e.spot.z, 3);
    });
    h.dispose();
  });

  it('stands on its feet, and walks on them: a planted foot on the ground', () => {
    const scene = new THREE.Scene();
    const h = buildElephants(scene, { detail: 'high' });
    // (the legs' draws: four to an elephant, the thighs' first, then the shins')
    const shins = h.group.children.filter((o) => o.isInstancedMesh && o.count === 16).at(-1);
    const sole = (im, i) => new THREE.Vector3(0, -LEG.lower, 0).applyMatrix4(new THREE.Matrix4().fromArray(im.instanceMatrix.array, i * 16));
    h.update(0.016, 5, { phase: 'party', u: 1 }, beatAt(5));
    for (let i = 0; i < 16; i++) expect(Math.abs(sole(shins, i).y)).toBeLessThan(0.08);
    h.update(0.016, 5, { phase: 'slowmo', u: 0.3 }, undefined);
    const heights = Array.from({ length: 16 }, (_, i) => sole(shins, i).y);
    expect(heights.filter((y) => Math.abs(y) < 0.08).length).toBeGreaterThanOrEqual(8); // (most feet down at once)
    expect(Math.max(...heights)).toBeLessThan(0.45);
    h.dispose();
  });

  it('lifts every trunk on a drop and sprays the petals from it', () => {
    const scene = new THREE.Scene();
    const fx = [];
    const h = buildElephants(scene, { detail: 'low', fx: (o) => (fx.push(o), o) });
    let t = 10;
    for (let i = 0; i < 90; i++, t += 1 / 60) h.update(1 / 60, t, { phase: 'party', u: 1 }, beatAt(t, true));
    const bursts = fx.filter((o) => o.uniforms.kind.value === 3);
    expect(bursts).toHaveLength(2);
    for (const b of bursts) {
      expect(b.uniforms.fired.value).toBeGreaterThan(10);
      expect(b.points.position.y).toBeGreaterThan(3.3); // (from the trunk's tip, up over its head)
    }
    // (and not again until the next drop)
    const first = bursts.map((b) => b.uniforms.fired.value);
    for (let i = 0; i < 60; i++, t += 1 / 60) h.update(1 / 60, t, { phase: 'party', u: 1 }, beatAt(t, true));
    expect(bursts.map((b) => b.uniforms.fired.value)).toEqual(first);
    h.dispose();
  });

  it('paints its cloth, its face and its trunk where there’s a canvas', () => {
    globalThis.document = fakeDocument();
    const scene = new THREE.Scene();
    const h = buildElephants(scene, { detail: 'mid' });
    const maps = new Set();
    h.group.traverse((o) => o.material?.map && maps.add(o.material.map));
    expect(maps.size).toBeGreaterThanOrEqual(4);
    h.update(0.016, 3, undefined, undefined);
    h.dispose();
  });
});

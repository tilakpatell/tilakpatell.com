import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createFxPool, makeFx } from './herofx';
import { ELEPHANT_HEIGHT, buildElephants, feetOf } from './heroelephants';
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
    const h = buildElephants(scene, { detail: 'high', fx: (spec) => { const o = makeFx(spec); fx.push(o); scene.add(o.points); return o; } });
    expect(fx).toHaveLength(8); // (a burst and a spray each)
    const body = (i) => new THREE.Vector3().setFromMatrixPosition(h.drawn(i, 'body'));
    h.update(0.016, 1, { phase: 'slowmo', u: 0.3 }, undefined);
    const walking = body(0);
    expect(Math.abs(walking.x)).toBeGreaterThan(6);
    h.update(0.016, 2, { phase: 'party', u: 1 }, beatAt(2));
    herd('high').forEach((e, i) => {
      const p = body(i);
      expect(p.x).toBeCloseTo(e.spot.x, 3);
      expect(p.z).toBeCloseTo(e.spot.z, 3);
    });
    h.dispose();
  });

  it('stands on its feet, and walks on them: a planted foot on the ground', () => {
    const scene = new THREE.Scene();
    const h = buildElephants(scene, { detail: 'high' });
    // (the shins as they're drawn: four to an elephant)
    const sole = (i) => new THREE.Vector3(0, -LEG.lower, 0).applyMatrix4(h.drawn(Math.floor(i / 4), 'shin', i % 4));
    h.update(0.016, 5, { phase: 'party', u: 1 }, beatAt(5));
    for (let i = 0; i < 16; i++) expect(Math.abs(sole(i).y)).toBeLessThan(0.08);
    h.update(0.016, 5, { phase: 'slowmo', u: 0.3 }, undefined);
    const heights = Array.from({ length: 16 }, (_, i) => sole(i).y);
    expect(heights.filter((y) => Math.abs(y) < 0.08).length).toBeGreaterThanOrEqual(8); // (most feet down at once)
    expect(Math.max(...heights)).toBeLessThan(0.45);
    h.dispose();
  });

  it('lifts every trunk on a drop and sprays the petals from it', () => {
    const scene = new THREE.Scene();
    const fx = [];
    const h = buildElephants(scene, { detail: 'low', fx: (spec) => { const o = makeFx(spec); fx.push(o); return o; } });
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

  it('fires the bursts through the party’s pool too, turned to each trunk (a pooled burst has no dir of its own)', () => {
    const scene = new THREE.Scene();
    const pool = createFxPool();
    const fx = [];
    const h = buildElephants(scene, { detail: 'low', fx: (spec) => { const o = pool.add(spec); fx.push([spec, o]); return o; } });
    let t = 10;
    expect(() => {
      for (let i = 0; i < 90; i++, t += 1 / 60) h.update(1 / 60, t, { phase: 'party', u: 1 }, beatAt(t, true));
    }).not.toThrow();
    const bursts = fx.filter(([spec]) => spec.kind === 'burst').map(([, o]) => o);
    expect(bursts).toHaveLength(2);
    for (const b of bursts) {
      expect(b.uniforms.fired.value).toBeGreaterThan(10);
      expect(b.points.position.y).toBeGreaterThan(3.3);
      expect(Number.isFinite(b.points.rotation.y)).toBe(true);
    }
    h.dispose();
    pool.dispose();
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

  it('finds a model’s four feet in its own vertices, clear of a trunk hanging down the middle', () => {
    const pts = [];
    const leg = (x, z) => {
      for (let a = 0; a < 6; a++) pts.push(x + Math.cos(a) * 0.2, 0.05, z + Math.sin(a) * 0.2, x, 1.2, z);
    };
    leg(0.6, 1.1); // (left fore)
    leg(-0.6, -1.0); // (right hind)
    leg(-0.6, 1.1); // (right fore)
    leg(0.6, -1.0); // (left hind)
    pts.push(0, 0.1, 1.9, 0.02, 0.12, 1.95); // (the trunk's tip, near the ground in front)
    pts.push(1.0, 2.5, 0, -1.0, 2.5, 0); // (the body, wide)
    const feet = feetOf(new Float32Array(pts), { height: ELEPHANT_HEIGHT });
    const want = [[0.6, 1.1], [-0.6, -1.0], [-0.6, 1.1], [0.6, -1.0]];
    feet.forEach(([x, z], k) => {
      expect(x).toBeCloseTo(want[k][0], 1);
      expect(z).toBeCloseTo(want[k][1], 1);
    });
  });
});

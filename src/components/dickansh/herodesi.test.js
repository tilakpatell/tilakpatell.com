import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { makeFx } from './herofx';
import { createKit } from './herokit';
import { buildDesi } from './herodesi';
import { DESI } from './partywalk';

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
const build = (detail = 'high') => {
  const kit = createKit();
  const scene = new THREE.Scene();
  const fx = [];
  const desi = buildDesi(kit, scene, { detail, fx: (spec) => { const o = makeFx(spec); fx.push(o); scene.add(o.points); return o; } });
  kit.build(scene);
  return { kit, scene, fx, desi };
};

describe('the Telugu festival at the party', () => {
  afterEach(() => {
    delete globalThis.document;
  });

  it('bakes its still things into the kit, a draw a material', () => {
    const { kit, scene, desi } = build();
    const meshes = scene.children.filter((o) => o.isMesh && !o.isInstancedMesh);
    expect(meshes.length).toBeLessThan(40);
    expect(new Set(meshes.map((m) => m.material)).size).toBe(meshes.length); // (the cutout's board and the kit's draws: each its own material)
    desi.dispose();
    kit.dispose();
  });

  it('pours the milk over the King for two bars from the top of each drop, and only at the party', () => {
    const { kit, fx, desi } = build('low');
    const [pour, drip] = fx;
    desi.update(0.016, 1, { phase: 'reveal', u: 0.5 }, beatAt(1, true));
    expect(pour.points.visible).toBe(false);
    desi.update(0.016, 2, { phase: 'party', u: 1 }, beatAt(2));
    expect(pour.points.visible).toBe(false);
    desi.update(0.016, 3, { phase: 'party', u: 1 }, beatAt(3, true));
    expect(pour.points.visible).toBe(true);
    expect(drip.points.visible).toBe(true);
    desi.update(0.016, 3 + 3.9, { phase: 'party', u: 1 }, beatAt(6.9, false));
    expect(pour.points.visible).toBe(true); // (two bars at 120 a minute: four seconds)
    desi.update(0.016, 3 + 4.1, { phase: 'party', u: 1 }, beatAt(7.1, false));
    expect(pour.points.visible).toBe(false);
    // (white milk, not light: drawn over, not added)
    expect(pour.points.material.blending).toBe(THREE.NormalBlending);
    // (from over his head, in front of the board)
    const c = DESI.cutout;
    const p = new THREE.Vector3().fromBufferAttribute(pour.points.geometry.attributes.aFrom, 0);
    expect(p.y).toBeGreaterThan(c.base + c.h * 0.75);
    expect(Math.hypot(p.x - c.x, p.z - c.z)).toBeLessThan(1);
    desi.dispose();
    kit.dispose();
  });

  it('nods the bulls’ heads on the beat', () => {
    const { kit, scene, desi } = build();
    const heads = scene.children.filter((o) => o.isInstancedMesh && o.count === DESI.bulls.length);
    expect(heads.length).toBeGreaterThan(3);
    const y = (t, b) => {
      desi.update(0.016, t, { phase: 'party', u: 1 }, b);
      return new THREE.Vector3(0, 0, 0.6).applyMatrix4(new THREE.Matrix4().fromArray(heads[0].instanceMatrix.array, 0)).y;
    };
    expect(y(5, { ...beatAt(5), hit: 1 })).toBeLessThan(y(5, { ...beatAt(5), hit: 0 }) - 0.05);
    desi.update(0.016, 6, undefined, undefined);
    desi.dispose();
    kit.dispose();
  });

  it('paints the King, the quilts and the flex where there’s a canvas', () => {
    globalThis.document = fakeDocument();
    const { kit, scene, desi } = build('mid');
    const maps = new Set();
    scene.traverse((o) => o.material?.map && maps.add(o.material.map));
    expect(maps.size).toBeGreaterThanOrEqual(3);
    desi.dispose();
    kit.dispose();
  });
});

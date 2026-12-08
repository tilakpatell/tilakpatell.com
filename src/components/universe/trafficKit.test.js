import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bake, exhaust, meshes, mirror, part, glowMaterial, standard } from './trafficKit';
import { BUILT_KINDS, buildModel, buildTraffic, makeKit } from './trafficModels';

// a canvas that takes any drawing and keeps none of it (the builders paint
// their plating on one; nothing here looks at the paint)
const anything = () => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : anything()), apply: () => anything(), set: () => true });
const had = globalThis.document;
beforeAll(() => {
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => anything() }) };
});
afterAll(() => {
  globalThis.document = had;
});

describe('a built ship’s exhausts', () => {
  it('a flame is no part of the mesh: its nozzle is said, half its old cone’s length ahead of the cone’s middle', () => {
    const k = makeKit('test');
    const list = [part(new THREE.BoxGeometry(0.2, 0.1, 1)), part(new THREE.CircleGeometry(0.02, 8), { at: [0, 0, -0.5], to: 'glow', color: [3, 1, 0.2] }), exhaust(0.03, 0.06, { at: [0.1, 0, -0.53], color: [4, 2, 1] }), ...mirror([exhaust(0.03, 0.06, { at: [0.1, 0, -0.53], color: [4, 2, 1] })])];
    const m = meshes(k, list, { paint: standard(k, {}), glow: glowMaterial(k) });
    // (only the disc is in the glow's mesh: a circle of 8 is 24 vertices)
    expect(m.glow.geometry.attributes.position.count).toBe(24);
    const jets = m.glow.userData.jets;
    expect(jets).toHaveLength(2);
    expect(jets[0].at.map((v) => +v.toFixed(3))).toEqual([0.1, 0, -0.5]);
    expect(jets[1].at.map((v) => +v.toFixed(3))).toEqual([-0.1, 0, -0.5]);
    expect(jets[0].r).toBeCloseTo(0.03);
    // (its hue alone: the engines say how bright)
    expect(jets[0].colour.toArray()).toEqual([1, 0.5, 0.25]);
    k.dispose();
  });

  it('a model hands on its nozzles in its own fitted space, at its stern', () => {
    const made = buildModel((k) => {
      const m = meshes(k, [part(new THREE.BoxGeometry(0.5, 0.2, 2)), exhaust(0.1, 0.2, { at: [0, 0, -1.1], color: [1, 1, 4] })], { paint: standard(k, {}), glow: glowMaterial(k) });
      return { root: Object.values(m) };
    }, 'test');
    // (2 long, fitted to 1: its nozzle at its stern, half the radius)
    expect(made.jets).toHaveLength(1);
    expect(made.jets[0].at.map((v) => +v.toFixed(3))).toEqual([0, 0, -0.5]);
    expect(made.jets[0].r).toBeCloseTo(0.05);
    made.dispose();
  });

  it('lights all five nozzles on the Federation cruiser', () => {
    const made = buildTraffic('fedcruiser');
    expect(made.jets).toHaveLength(5);
    made.dispose();
  });

  it('every built ship’s nozzles are inside its own box and behind its middle', () => {
    let withJets = 0;
    for (const kind of BUILT_KINDS) {
      const m = buildTraffic(kind);
      for (const j of m.jets) {
        expect(Math.abs(j.at[0]), kind).toBeLessThanOrEqual(m.size.x / 2 + 1e-6);
        expect(Math.abs(j.at[1]), kind).toBeLessThanOrEqual(m.size.y / 2 + 1e-6);
        expect(j.at[2], kind).toBeLessThan(0);
        expect(j.at[2], kind).toBeGreaterThanOrEqual(-0.5 - 1e-6);
        expect(j.r, kind).toBeGreaterThan(0);
        expect(j.r, kind).toBeLessThan(0.2);
      }
      if (m.jets.length) withJets++;
      m.dispose();
    }
    expect(withJets).toBeGreaterThanOrEqual(12);
  });
});

describe('a bake’s colours', () => {
  it('every vertex its part’s colour, shaded where the part says, as the float32s they were', () => {
    const shade = (x, y) => 0.5 + y * 0.25;
    const list = [part(new THREE.BoxGeometry(1, 1, 1), { color: '#336699' }), part(new THREE.SphereGeometry(0.5, 8, 6), { color: [0.2, 0.45, 0.7], at: [0, 1, 0], shade })];
    const counts = list.map((p) => (p.g.index ? p.g.index.count : p.g.attributes.position.count));
    const g = bake(list);
    const got = g.attributes.color.array;
    const pos = g.attributes.position;
    // (the way it was: an array a vertex copied in, then the shade multiplied through)
    const want = new Float32Array(got.length);
    let at = 0;
    for (const [k, c] of [new THREE.Color('#336699'), new THREE.Color(0.2, 0.45, 0.7)].entries()) {
      for (let i = at; i < at + counts[k]; i++) {
        want.set([c.r, c.g, c.b], i * 3);
        if (k === 1) for (let j = 0; j < 3; j++) want[i * 3 + j] *= shade(pos.getX(i), pos.getY(i), pos.getZ(i));
      }
      at += counts[k];
    }
    expect(at).toBe(pos.count);
    expect(Array.from(got)).toEqual(Array.from(want));
  });
});

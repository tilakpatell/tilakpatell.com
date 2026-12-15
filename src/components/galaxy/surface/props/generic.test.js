import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PROPS } from './generic';
import { flameMaterial } from '../nodes/props';
import { flameMaterial as classicFlame } from './shaders';

const kit = { own: (x) => x };

describe('a starfighter come down', () => {
  // (the ships' lights and panels are drawn on canvases; there isn't one here, so a canvas that takes any drawing)
  beforeEach(() => {
    const ctx = new Proxy(function draw() {}, { get: (_, k) => (k === 'canvas' ? null : ctx), set: () => true, apply: () => ctx });
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
  });
  afterEach(() => vi.unstubAllGlobals());
  for (const [ship, metres] of [
    ['xwing', 12.5],
    ['ywing', 23.4],
    ['tie', 6.3],
  ])
    it(`${ship}: the flight's own model at its length, dug in on a wing, solid over its body`, () => {
      const made = PROPS.downed(kit, { ship, metres, roll: 0.45 });
      const size = new THREE.Box3().setFromObject(made.object).getSize(new THREE.Vector3());
      expect(Math.max(size.x, size.z)).toBeGreaterThan(metres * 0.6);
      // (a TIE's panels stand taller than it's long: rolled, they reach out further)
      expect(Math.max(size.x, size.z)).toBeLessThan(metres * 1.6);
      // (its lowest point a twentieth of its length into the ground it stands on)
      made.object.updateMatrixWorld(true);
      expect(new THREE.Box3().setFromObject(made.object).min.y).toBeCloseTo(-metres * 0.05, 4);
      expect(made.solids[0].box[2]).toBeCloseTo(metres * 0.36, 6);
    });
});

describe('a campfire', () => {
  const k = { own: (x) => x, build: () => new THREE.Group(), looks: { flame: classicFlame } };
  const lights = (o) => o.children.filter((c) => c.isLight).length;
  const flameOf = (made) => made.object.children.find((c) => c.isMesh).material;

  it('burns with a shader the classic renderer can compile, and a node material on the node renderer', () => {
    // (the planet flight draws landmarks with WebGLRenderer and the classic kit: a node material has no shader source there)
    const classic = flameOf(PROPS.fire({ ...k, looks: { flame: classicFlame } }));
    expect(classic.isShaderMaterial).toBe(true);
    expect(classic.isNodeMaterial).toBeFalsy();
    expect(classic.vertexShader).toContain('gl_Position');
    expect(classic.fragmentShader).toContain('#include <colorspace_fragment>');
    const node = flameOf(PROPS.fire({ ...k, looks: { flame: flameMaterial } }));
    expect(node.isNodeMaterial).toBe(true);
    for (const m of [classic, node, flameMaterial('#ff8a30', 1.5)]) {
      expect([m.transparent, m.depthWrite, m.toneMapped, m.blending, m.side]).toEqual([true, false, false, THREE.AdditiveBlending, THREE.DoubleSide]);
    }
  });

  it('lights the ground round it, and flickers', () => {
    const made = PROPS.fire(k);
    expect(lights(made.object)).toBe(1);
    expect(() => made.update(1.3)).not.toThrow();
  });

  it('is its flame alone where it is asked for no light (the far land’s, put in as you walk)', () => {
    const made = PROPS.fire(k, { light: false });
    expect(lights(made.object)).toBe(0);
    expect(made.object.children.some((c) => c.isMesh)).toBe(true);
    expect(() => made.update(1.3)).not.toThrow();
  });
});

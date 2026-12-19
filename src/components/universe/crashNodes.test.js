import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as glsl from './crash';
import * as nodes from './crashNodes';

const FLAGS = ['transparent', 'blending', 'side', 'depthWrite', 'depthTest', 'premultipliedAlpha', 'forceSinglePass'];
const flags = (m) => Object.fromEntries(FLAGS.map((k) => [k, m[k]]));

// (a canvas to paint the spot on, in node: the test only needs it to take the calls)
beforeAll(() => {
  const g = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => g }) });
});
afterAll(() => vi.unstubAllGlobals());

const make = (C) => {
  const parent = new THREE.Group();
  const body = new THREE.Group();
  const crash = C.createCrash(parent);
  crash.hit({ point: new THREE.Vector3(0, 0, 1), normal: new THREE.Vector3(0, 0, 1), body, radius: 1 });
  crash.arrive({ point: new THREE.Vector3(1, 0, 0), kind: 'cruiser' });
  crash.update(0.1, new THREE.PerspectiveCamera());
  return { parent, body, crash };
};

describe('crashNodes, the twin of crash', () => {
  it('exports what crash exports', () => {
    expect(Object.keys(nodes).sort()).toEqual(Object.keys(glsl).sort());
  });

  it('makes the same things, each under a node material with the same flags', () => {
    const a = make(glsl);
    const n = make(nodes);
    const all = (w) => [...w.parent.children, ...w.body.children];
    expect(all(n).map((o) => o.type)).toEqual(all(a).map((o) => o.type));
    all(n).forEach((o, i) => {
      expect(o.material.isNodeMaterial).toBe(true);
      expect(flags(o.material)).toEqual(flags(all(a)[i].material));
      expect(o.visible).toBe(all(a)[i].visible);
    });
    // (the sparks streaks on both, two points a spark; the smoke's colour and alpha each instance's)
    const sparks = n.parent.children[1];
    expect(sparks.isLineSegments).toBe(true);
    expect(sparks.geometry.attributes.position.count).toBe(180);
    const smoke = (w) => w.parent.getObjectByName('crash-smoke');
    expect(smoke(n).geometry.attributes.color.itemSize).toBe(4);
    expect(smoke(n).geometry.attributes.color.isInstancedBufferAttribute).toBe(true);
    expect(smoke(n).count).toBe(smoke(a).count);
    n.crash.dispose();
    expect(n.parent.children).toHaveLength(0);
  });

  it('keeps the shaders’ uniforms by name, written as before', () => {
    const a = make(glsl);
    const n = make(nodes);
    const shell = (w) => w.body.children[0].material;
    const portal = (w) => w.parent.getObjectByName('crash-portal').material;
    expect(Object.keys(shell(n).uniforms).sort()).toEqual(Object.keys(shell(a).uniforms).sort());
    expect(Object.keys(portal(n).uniforms).sort()).toEqual(Object.keys(portal(a).uniforms).sort());
    expect(shell(n).uniforms.uAge.value).toBeCloseTo(shell(a).uniforms.uAge.value, 9);
    expect(shell(n).uniforms.uDir.value.toArray()).toEqual(shell(a).uniforms.uDir.value.toArray());
    expect(portal(n).uniforms.uOpen.value).toBeCloseTo(portal(a).uniforms.uOpen.value, 9);
    expect(portal(n).uniforms.uTime.value).toBeCloseTo(portal(a).uniforms.uTime.value, 9);
  });

  it('brings the cruiser back through Rick’s portal, the one fluid on its funnel and never a flat card, alike on both', () => {
    const a = make(glsl);
    const n = make(nodes);
    for (const w of [a, n]) {
      const door = w.parent.getObjectByName('crash-portal');
      // (a sculpted throat, its lip where the card it was drawn on had it: half the card, which reached 1.22 lip radii)
      expect(door.geometry.type).toBe('BufferGeometry');
      expect(door.geometry.userData.portal.lip).toBeCloseTo(0.5 / 1.22, 9);
      expect(Math.min(...door.geometry.attributes.position.array.filter((_, i) => i % 3 === 2))).toBeLessThan(-0.05);
      // (the drops it throws, a globule each, riding with it)
      const drops = door.children.find((o) => o.isInstancedMesh);
      expect(drops.geometry.type).toBe('SphereGeometry');
      expect(drops.material.uniforms.uFade).toBe(door.material.uniforms.uFade);
      // (opened a tenth of a second in: 0.1 of the 0.45 it takes, the clock the crash's)
      expect(door.material.uniforms.uOpen.value).toBeCloseTo(0.1 / 0.45, 9);
      expect(door.material.uniforms.uTime.value).toBeCloseTo(0.1, 9);
      expect(door.material.uniforms.uSeed.value).toBe(7);
      // (one pass, as a ShaderMaterial draws: the node twin's set so too, its drops with it)
      expect([door.material.forceSinglePass, drops.material.forceSinglePass]).toEqual([true, true]);
    }
    const shader = a.parent.getObjectByName('crash-portal').material;
    // (lib/three/portal/face.js's fluid, its light put through the output transform as the card's was)
    expect(shader.fragmentShader).toContain('sw_goo(luv, fr.x, fr.y, fr.z, glint)');
    expect(shader.fragmentShader).toContain('#include <colorspace_fragment>');
    a.crash.dispose();
    n.crash.dispose();
  });

  it('runs a giant’s wave over its cloud tops in its colour, with no crater, and a planet’s after it as ever', () => {
    for (const C of [glsl, nodes]) {
      const parent = new THREE.Group();
      const body = new THREE.Group();
      const crash = C.createCrash(parent);
      const at = { point: new THREE.Vector3(0, 0, 1), normal: new THREE.Vector3(0, 0, 1), body, radius: 1 };
      crash.hit({ ...at, colour: '#d8a060', gas: true });
      const shell = body.children[0];
      expect(shell.visible).toBe(true);
      expect(shell.material.uniforms.uCrater.value).toBe(0);
      expect(shell.material.uniforms.uWave.value.toArray()).toEqual(new THREE.Color('#d8a060').multiplyScalar(1.8).toArray());
      crash.hit(at);
      expect(shell.material.uniforms.uCrater.value).toBe(1);
      expect(shell.material.uniforms.uWave.value.toArray()).toEqual(new THREE.Color(1.6, 1.2, 0.9).toArray());
      crash.dispose();
    }
  });

  it('opens a wider portal and ring for a bigger hyperdrive, as crash does', () => {
    const scales = (C, kind, size) => {
      const parent = new THREE.Group();
      const crash = C.createCrash(parent);
      crash.arrive({ point: new THREE.Vector3(), kind, size });
      crash.update(0.2, new THREE.PerspectiveCamera());
      const out = parent.children.filter((o) => o.visible).map((o) => o.scale.x);
      crash.dispose();
      return out;
    };
    for (const kind of ['cruiser', 'xwing']) {
      const one = scales(glsl, kind, 1);
      expect(scales(glsl, kind, 2)).not.toEqual(one);
      expect(scales(nodes, kind, 2)).toEqual(scales(glsl, kind, 2));
      expect(scales(nodes, kind, 1)).toEqual(one);
    }
  });
});

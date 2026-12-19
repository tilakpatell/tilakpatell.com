import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SHIMMER, buildShield } from './shieldBeam';
import { shieldMaterial } from './shieldShell';
import { shieldMaterial as shieldNodes } from './nodes/shieldShell';
import * as GPU from 'three/webgpu';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { systemById } from './systems';

// the second Death Star where Endor's system has it, its shield's radius
const piece = systemById('endor').pieces.find((p) => p.kind === 'deathstar2');
const at = new THREE.Vector3(...piece.at);
const R = piece.size * 0.66;
const moonR = systemById('endor').body.r;

const make = (material = shieldMaterial(), Basic = THREE.MeshBasicMaterial) => {
  const parent = new THREE.Group();
  return { parent, material, s: buildShield({ parent, at, R, moonR, material, Basic }) };
};

describe('the second Death Star’s shield and the beam that projects it', () => {
  it('rises from Endor’s surface under the station to where it meets the bubble', () => {
    const { parent, material, s } = make();
    expect(parent.children[0]).toBe(s.bubble);
    expect(s.bubble.position.equals(at)).toBe(true);
    const beams = parent.children.filter((m) => m.scale.y > 1);
    expect(beams).toHaveLength(2);
    const up = at.clone().normalize();
    for (const b of beams) {
      // its foot on the ground, its head on the bubble
      expect(b.position.length()).toBeCloseTo(moonR, 6);
      const head = b.position.clone().addScaledVector(up, b.scale.y);
      expect(head.distanceTo(at)).toBeCloseTo(R, 6);
    }
    // the shield knows where the beam feeds it
    expect(material.uniforms.uFeed.value.dot(up)).toBeCloseTo(-1, 9);
    s.dispose();
    expect(parent.children).toHaveLength(0);
  });

  it('turns the beam about its axis to face the eye, and fades it with the shield', () => {
    const { parent, s } = make();
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(260, 120, 40);
    s.update(10, 0.016, camera, 1);
    const beams = parent.children.filter((m) => m.scale.y > 1);
    const up = at.clone().normalize();
    for (const b of beams) {
      expect(b.visible).toBe(true);
      const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(b.quaternion);
      expect(axis.dot(up)).toBeCloseTo(1, 6);
      const face = new THREE.Vector3(0, 0, 1).applyQuaternion(b.quaternion);
      const view = camera.position.clone().sub(b.position);
      view.addScaledVector(up, -view.dot(up)).normalize();
      expect(face.dot(view)).toBeCloseTo(1, 6);
    }
    s.update(11, 0.016, camera, 0);
    for (const m of parent.children.slice(1)) expect(m.visible).toBe(false);
    s.dispose();
  });

  it('shimmers on a phase that runs round without a jump', () => {
    const { material, s } = make();
    s.update(SHIMMER - 1e-3, 0, null, 1);
    const a = material.uniforms.uT.value;
    s.update(SHIMMER + 1e-3, 0, null, 1);
    const b = material.uniforms.uT.value;
    for (const k of [2, 3]) expect(Math.sin(a * k)).toBeCloseTo(Math.sin(b * k), 3);
    s.dispose();
  });

  it('lights the bubble where it was struck, or all round it', () => {
    const { material, s } = make();
    s.hit();
    expect(material.uniforms.uHit.value).toBe(1);
    expect(material.uniforms.uHitAt.value.length()).toBe(0);
    s.hit(at.clone().add(new THREE.Vector3(0, R, 0)));
    expect(material.uniforms.uHitAt.value.toArray().map((v) => +v.toFixed(6))).toEqual([0, 1, 0]);
    s.dispose();
  });

  it('builds the same on the node renderer: the same meshes, flags and uniforms', () => {
    const a = make();
    const n = make(shieldNodes(), MeshBasicNodeMaterial);
    expect(n.parent.children.length).toBe(a.parent.children.length);
    n.parent.children.forEach((m, i) => {
      const g = a.parent.children[i];
      expect(m.material.isNodeMaterial, `${i}`).toBe(true);
      for (const k of ['transparent', 'blending', 'depthWrite', 'side']) expect(m.material[k], `${i} ${k}`).toBe(g.material[k]);
      expect(m.geometry.attributes.position.count).toBe(g.geometry.attributes.position.count);
    });
    expect(Object.keys(n.material.uniforms).sort()).toEqual(Object.keys(a.material.uniforms).sort());
    for (const k of Object.keys(a.material.uniforms)) expect(n.material.uniforms[k].value, k).toEqual(a.material.uniforms[k].value);
    a.s.dispose();
    n.s.dispose();
  });

  it('compiles its node twin, lattice and all (the fragment WebGL 2 builds from the graph, in Node: no device)', () => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), shieldNodes());
    const canvas = { style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => null, width: 1, height: 1 };
    const renderer = new GPU.WebGPURenderer({ canvas, forceWebGL: true });
    // (three r187 shares bind groups through the renderer's bindings, which init() makes: none here, so each group is its own)
    renderer._bindings = { getSharedBindGroup: (group) => group };
    const b = new GPU.GLSLNodeBuilder(mesh, renderer);
    b.scene = new THREE.Scene();
    b.camera = new THREE.PerspectiveCamera();
    b.material = mesh.material;
    b.context.material = mesh.material;
    const warn = console.warn;
    console.warn = () => {};
    try {
      b.build();
    } finally {
      console.warn = warn;
    }
    expect(b.fragmentShader).toMatch(/fwidth|dFdx/);
    // (the lattice's hexagons, and the feed's glow where the beam meets it)
    for (const s of ['0.8660254', '-260.0']) expect(b.fragmentShader).toContain(s);
  });
});

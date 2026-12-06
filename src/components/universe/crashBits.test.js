import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createPlates, createPuffs, plateGeometry, softRing } from './crashBits';
import { createCrash } from './crash';

// (a canvas to paint on, in node: the tests only need it to take the calls)
beforeAll(() => {
  const g = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => g }) });
});
afterAll(() => vi.unstubAllGlobals());

const quads = (n) => new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial(), n);
const at = new THREE.Vector3(0, 0, 5);
const up = new THREE.Vector3(0, 0, 1);

describe('crashBits', () => {
  it('lights a ring in its middle and leaves its edges soft', () => {
    const g = softRing(0.8, 1);
    const p = g.attributes.position;
    const c = g.attributes.color;
    let inner = 0;
    let mid = 0;
    for (let i = 0; i < p.count; i++) {
      const r = Math.hypot(p.getX(i), p.getY(i));
      if (Math.abs(r - 0.8) < 1e-6) inner = Math.max(inner, c.getX(i));
      if (Math.abs(r - 0.9) < 1e-6) mid = Math.max(mid, c.getX(i));
    }
    expect(inner).toBeLessThan(0.05);
    expect(mid).toBeGreaterThan(0.6);
  });

  it('bends a plate of hull round its own middle, shaded smooth', () => {
    const g = plateGeometry();
    g.computeBoundingBox();
    const mid = g.boundingBox.getCenter(new THREE.Vector3());
    expect(Math.abs(mid.x)).toBeLessThan(0.05);
    expect(Math.abs(mid.y)).toBeLessThan(0.05);
    expect(g.index).not.toBe(null); // (its corners shared: no facets)
  });

  it('throws a fireball out and cools it away, the dust after it, each made once', () => {
    const fire = quads(16);
    const dust = quads(22);
    const f = createPuffs(fire, { kind: 'fire' });
    const d = createPuffs(dust, { kind: 'dust' });
    expect(fire.instanceColor).not.toBe(null); // (made before the first draw)
    f.emit({ point: at, normal: up, scale: 1 });
    d.emit({ point: at, normal: up, scale: 1, colour: new THREE.Color('#c08040') });
    const q = new THREE.Quaternion();
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    f.step(0.2, q);
    d.step(0.2, q);
    fire.getMatrixAt(0, m);
    p.setFromMatrixPosition(m);
    expect(p.z).toBeGreaterThan(5); // (up off the surface)
    const hot = new THREE.Color();
    fire.getColorAt(0, hot);
    expect(hot.r).toBeGreaterThan(hot.b); // (orange, not white or blue)
    // (it goes: the fire within a second and a half, the dust hanging on past it, gone before the ship's back)
    let t = 0.2;
    let fireOut = 0;
    for (;;) {
      t += 0.1;
      const burning = f.step(0.1, q);
      if (!burning && !fireOut) fireOut = t;
      if (!d.step(0.1, q)) break;
    }
    expect(fireOut).toBeLessThan(1.5);
    expect(t).toBeGreaterThan(fireOut + 0.5);
    expect(t).toBeLessThan(4.2);
    expect(dust.visible).toBe(false);
  });

  it('carries what it threw with the body it hit', () => {
    const mesh = new THREE.InstancedMesh(plateGeometry(), new THREE.MeshStandardMaterial(), 4);
    const pl = createPlates(mesh);
    pl.emit({ point: at, normal: up });
    pl.step(0.1);
    const m = new THREE.Matrix4();
    mesh.getMatrixAt(0, m);
    const a = new THREE.Vector3().setFromMatrixPosition(m);
    pl.shift(new THREE.Vector3(3, 0, 0));
    pl.step(0);
    mesh.getMatrixAt(0, m);
    expect(new THREE.Vector3().setFromMatrixPosition(m).x - a.x).toBeCloseTo(3, 5);
  });
});

describe('crash', () => {
  // (a planet's mesh is already its size: its shell was scaled by the radius again, and stood far off it)
  it('lays the shockwave on the surface, sized in the body’s own space', () => {
    const parent = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(6, 8, 6));
    body.position.set(10, 0, 0);
    parent.add(body);
    parent.updateMatrixWorld(true);
    const crash = createCrash(parent);
    crash.hit({ point: new THREE.Vector3(16, 0, 0), normal: new THREE.Vector3(1, 0, 0), body, radius: 6 });
    const shell = body.children[0];
    expect(shell.scale.x).toBeCloseTo(6 * 1.006, 5);
    crash.dispose();
  });

  it('goes on round with the body it hit', () => {
    const parent = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(2, 8, 6));
    parent.add(body);
    parent.updateMatrixWorld(true);
    const crash = createCrash(parent);
    crash.hit({ point: new THREE.Vector3(0, 2, 0), normal: new THREE.Vector3(0, 1, 0), body, radius: 2 });
    const flash = parent.children.find((o) => o.isSprite);
    const before = flash.position.clone();
    body.position.x += 1.5;
    parent.updateMatrixWorld(true);
    crash.update(0.016, new THREE.PerspectiveCamera());
    expect(flash.position.x - before.x).toBeCloseTo(1.5, 5);
    crash.dispose();
  });
});

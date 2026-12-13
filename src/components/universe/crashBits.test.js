import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createFlakes, createPlates, createPuffs, plateGeometry, softRing } from './crashBits';
import { createCrash } from './crash';
import { FLAVOURS } from './crashFlavour';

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

  // ── what a place throws up (createFlakes): its pools, its share, its motion solved exactly ──

  // a seeded Math.random, so two throws can be the same throw
  const seeded = (seed) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const pools = () => ({ flat: quads(26), light: quads(22), chunks: { note: new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshBasicMaterial(), 26) } });
  // where each flake drawn is: [x, y, z, size] for every instance shown
  const drawn = (mesh) => {
    const m = new THREE.Matrix4();
    const out = [];
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      const e = m.elements;
      // (its size, the first column's length: decompose calls a hidden one's scale 1)
      const size = Math.hypot(e[0], e[1], e[2]);
      if (size > 0) out.push([e[12], e[13], e[14], size]);
    }
    return out;
  };
  const face = new THREE.Quaternion();

  it('throws up a place’s own two kinds, as many as its share, the model once it’s come', () => {
    const { flat, light, chunks } = pools();
    const flakes = createFlakes({ flat, light, chunks, ready: (prop) => prop === 'note' });
    flakes.emit({ point: at, normal: up, scale: 1, flavour: FLAVOURS.music, share: 0.5 });
    expect(flakes.step(0.2, face)).toBe(true);
    // (the notes are the model's, the stars light; nothing on the cards)
    expect(drawn(chunks.note)).toHaveLength(Math.round(FLAVOURS.music.count.solid * 0.5));
    expect(drawn(light)).toHaveLength(Math.round(FLAVOURS.music.count.glow * 0.5));
    expect(flat.visible).toBe(false);
    // (up off the surface it hit)
    for (const [, , z] of drawn(chunks.note)) expect(z).toBeGreaterThan(at.z);
    // (and gone once their lives are over)
    for (let i = 0; i < 60; i++) flakes.step(0.1, face);
    expect(chunks.note.visible).toBe(false);
    expect(light.visible).toBe(false);
  });

  it('draws a kind on its card till its model has come', () => {
    const { flat, light, chunks } = pools();
    const flakes = createFlakes({ flat, light, chunks, ready: () => false });
    flakes.emit({ point: at, normal: up, scale: 1, flavour: FLAVOURS.music });
    flakes.step(0.2, face);
    expect(drawn(flat)).toHaveLength(FLAVOURS.music.count.solid);
    expect(chunks.note.visible).toBe(false);
  });

  it('lands each flake in the same place at 30 frames a second as at 240, sway and all', () => {
    const run = (fps) => {
      const { flat, light, chunks } = pools();
      const flakes = createFlakes({ flat, light, chunks });
      const spy = vi.spyOn(Math, 'random').mockImplementation(seeded(7));
      // (the office's paper flutters as it falls; the generated ring's ice drifts)
      flakes.emit({ point: at, normal: up, scale: 1, flavour: FLAVOURS.office });
      spy.mockRestore();
      for (let i = 0; i < 1.2 * fps; i++) flakes.step(1 / fps, face);
      return drawn(flat);
    };
    const slow = run(30);
    const fast = run(240);
    expect(slow.length).toBeGreaterThan(10);
    expect(fast).toHaveLength(slow.length);
    slow.forEach((a, i) => a.forEach((x, k) => expect(fast[i][k]).toBeCloseTo(x, 9)));
  });

  it('knocks a ring’s grains off the hull ahead of it and out to its sides, none faster than twice it', () => {
    const { flat, light, chunks } = pools();
    const flakes = createFlakes({ flat, light, chunks, ready: () => true });
    const v = new THREE.Vector3(100, 0, 0);
    const spy = vi.spyOn(Math, 'random').mockImplementation(seeded(3));
    flakes.emit({ point: at, normal: up, scale: 1, flavour: FLAVOURS.music, velocity: v });
    spy.mockRestore();
    // (a step short enough that the drag has hardly told: out 0.07 to 0.1 s, each at its knock)
    flakes.step(0.1, face);
    const moved = drawn(chunks.note).map(([x, y, z]) => [x - at.x, y - at.y, z - at.z]);
    expect(moved).toHaveLength(FLAVOURS.music.count.solid);
    // (none back the way it came; none past what twice the hull's speed, and its throw, takes it)
    for (const [x] of moved) expect(x).toBeGreaterThan(-0.2);
    for (const d of moved) expect(Math.hypot(...d)).toBeLessThan(2 * 100 * 0.1 + 0.4);
    // (most well ahead: cosine-weighted, the mean of (1 + e)cos²θ is (1 + 0.65) × 1/2)
    const ahead = moved.map(([x]) => x).sort((a, b) => a - b);
    expect(ahead[Math.floor(ahead.length / 2)]).toBeGreaterThan(2);
    // (and out to its sides, round the way it went)
    expect(Math.max(...moved.map(([, y, z]) => Math.hypot(y, z)))).toBeGreaterThan(1);
  });
});

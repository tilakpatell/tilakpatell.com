import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SMOKE, SMOKE_COUNT, STREAK, TRAIL, createSmoke, createStreaks, createTrails, fallOn, smokeAlpha, smokeColours, streakGeometry, wrapLight } from './crashSmoke';

const smokeMesh = () => {
  const g = new THREE.PlaneGeometry(1, 1);
  g.setAttribute('color', smokeColours());
  return new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(), SMOKE_COUNT);
};
const at = new THREE.Vector3(0, 0, 5);
const up = new THREE.Vector3(0, 0, 1);
const q = new THREE.Quaternion();

describe('the curves', () => {
  it('thickens a puff in and thins it out, never past its most nor below nothing', () => {
    expect(smokeAlpha(0, 0, 0.9)).toBe(0);
    expect(smokeAlpha(0.1, SMOKE.fadeIn, 0.9)).toBeCloseTo(0.9, 9);
    expect(smokeAlpha(1, 3, 0.9)).toBe(0);
    for (let i = 0; i <= 200; i++) {
      const t = i / 200;
      const a = smokeAlpha(t, t * 3, 0.8);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(0.8);
      // (out, it only thins)
      if (t > 0.34) expect(smokeAlpha(t + 0.005, (t + 0.005) * 3, 0.8)).toBeLessThanOrEqual(a);
    }
  });

  it('lights a puff all round, its lit side whole and its far side not quite none', () => {
    expect(wrapLight(1)).toBe(1);
    expect(wrapLight(-1)).toBe(0);
    expect(wrapLight(0)).toBeCloseTo(0.25, 9);
    expect(wrapLight(5)).toBe(1);
    for (let c = -1; c <= 1; c += 0.05) expect(wrapLight(c + 0.05)).toBeGreaterThanOrEqual(wrapLight(c));
  });
});

describe('createSmoke', () => {
  it('stands a column of soot up off the ground and lays the dust across it, its colour and alpha each puff’s', () => {
    const mesh = smokeMesh();
    const s = createSmoke(mesh);
    s.emit({ point: at, normal: up, scale: 1, ground: true, colour: new THREE.Color('#c08040') });
    expect(s.live()).toBe(SMOKE.column + SMOKE.dust);
    let t = 0;
    while (t < 1) {
      s.step(0.05, q, new THREE.Vector3(0, -10, 5));
      t += 0.05;
    }
    const c = mesh.geometry.attributes.color;
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    let high = 0;
    let shown = 0;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      p.setFromMatrixPosition(m);
      high = Math.max(high, p.z - 5);
      if (c.getW(i) > 0.05) shown += 1;
      expect(c.getW(i)).toBeLessThanOrEqual(1);
    }
    expect(high).toBeGreaterThan(1); // (risen up off the ground)
    expect(shown).toBeGreaterThan(20);
  });

  it('draws far to near from the camera', () => {
    const mesh = smokeMesh();
    const s = createSmoke(mesh);
    s.emit({ point: at, normal: up, scale: 1, ground: true });
    for (let i = 0; i < 20; i++) s.step(0.05, q, new THREE.Vector3(0, -10, 5));
    const eye = new THREE.Vector3(0, -10, 5);
    s.step(0.0001, q, eye);
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    let last = Infinity;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      const d = p.setFromMatrixPosition(m).distanceToSquared(eye);
      if (m.elements[0] === 0) continue; // (not up yet)
      expect(d).toBeLessThanOrEqual(last + 1e-9);
      last = d;
    }
  });

  it('lights its sun side and leaves its far side in shade', () => {
    const run = (dir) => {
      const mesh = smokeMesh();
      const s = createSmoke(mesh);
      s.light({ dir, colour: new THREE.Color(1, 1, 1), ambient: new THREE.Color(0, 0, 0) });
      s.emit({ point: at, normal: up, scale: 1, ground: true, soot: true });
      for (let i = 0; i < 40; i++) s.step(0.05, q, null); // (the fire's light gone off it)
      const c = mesh.geometry.attributes.color;
      let sum = 0;
      for (let i = 0; i < mesh.count; i++) sum += c.getX(i);
      return sum;
    };
    expect(run(new THREE.Vector3(0, 0, 1))).toBeGreaterThan(run(new THREE.Vector3(0, 0, -1)) * 2);
  });

  it('throws no soot from a giant, a ball of it off the ground, and goes before the ship is back', () => {
    const mesh = smokeMesh();
    const s = createSmoke(mesh);
    s.emit({ point: at, normal: up, scale: 1, ground: true, gas: true });
    expect(s.live()).toBe(SMOKE.dust);
    s.clear();
    s.emit({ point: at, normal: up, scale: 1, ground: false });
    expect(s.live()).toBe(SMOKE.column);
    let t = 0;
    while (s.step(0.1, q, null)) t += 0.1;
    expect(t).toBeLessThan(4);
    expect(mesh.visible).toBe(false);
  });

  it('carries what it threw with the body it hit', () => {
    const mesh = smokeMesh();
    const s = createSmoke(mesh);
    s.emit({ point: at, normal: up, scale: 1, ground: true });
    for (let i = 0; i < 10; i++) s.step(0.05, q, null);
    const m = new THREE.Matrix4();
    mesh.getMatrixAt(0, m);
    const a = new THREE.Vector3().setFromMatrixPosition(m);
    s.shift(new THREE.Vector3(3, 0, 0));
    s.step(0, q, null);
    mesh.getMatrixAt(0, m);
    expect(new THREE.Vector3().setFromMatrixPosition(m).x - a.x).toBeCloseTo(3, 5);
  });
});

describe('createTrails', () => {
  it('leaves a burning trail behind the first few bits of hull while they burn, and none after', () => {
    const mesh = smokeMesh();
    const s = createSmoke(mesh);
    const bits = Array.from({ length: 8 }, (_, i) => ({ p: new THREE.Vector3(i, 0, 0), life: 0, max: 2, size: 0.05 }));
    const plates = { piece: (i) => bits[i] ?? null };
    const tr = createTrails(plates, s);
    tr.start(true);
    tr.step(0.2);
    expect(s.live()).toBe(Math.min(SMOKE.trail, Math.floor(0.2 / TRAIL.every + 1e-9)));
    for (const b of bits) b.life = TRAIL.burn + 0.1;
    for (let i = 0; i < 20; i++) s.step(0.1, q, null);
    tr.step(0.5);
    expect(s.live()).toBe(0);
  });
});

describe('createStreaks and fallOn', () => {
  it('draws each spark as a streak behind it, bright at its head', () => {
    const g = streakGeometry(10);
    const line = new THREE.LineSegments(g);
    const st = createStreaks(g, line);
    st.emit({ point: at, normal: up, ground: false });
    st.step(0.05);
    const p = g.attributes.position;
    const c = g.attributes.color;
    const head = new THREE.Vector3().fromBufferAttribute(p, 0);
    const tail = new THREE.Vector3().fromBufferAttribute(p, 1);
    expect(head.distanceTo(tail)).toBeGreaterThan(0);
    expect(c.getX(1)).toBeCloseTo(c.getX(0) * STREAK.tail, 6); // (a Float32Array's six places)
  });

  it('pulls what was thrown up back onto the ground and skips it off, never under, each skip slower', () => {
    const ground = { at: new THREE.Vector3(0, 0, 0), n: new THREE.Vector3(0, 1, 0) };
    const p = new THREE.Vector3(0, 0.01, 0);
    const v = new THREE.Vector3(1, 2, 0);
    let skips = 0;
    let was = v.length();
    for (let i = 0; i < 400; i++) {
      const down = v.y < 0;
      fallOn(p, v, ground, 1 / 60);
      expect(p.y).toBeGreaterThanOrEqual(-1e-9);
      if (down && v.y > 0) {
        skips += 1;
        expect(v.length()).toBeLessThan(was);
        was = v.length();
      }
    }
    expect(skips).toBeGreaterThan(1);
  });
});

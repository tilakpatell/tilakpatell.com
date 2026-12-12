import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { airPath, dayOf, duskOf, throughAir, world } from './planetAir';
import { dimmer } from './dim';

describe('a world seen from orbit', () => {
  it('the ground is lit 0…1, never falling as the sun climbs, and dark well past the terminator', () => {
    let last = -1;
    for (let i = -100; i <= 100; i++) {
      const d = dayOf(i / 100);
      expect(d).toBeGreaterThanOrEqual(0);
      expect(d).toBeLessThanOrEqual(1);
      expect(d).toBeGreaterThanOrEqual(last - 1e-12);
      last = d;
    }
    expect(dayOf(-0.2)).toBe(0);
    expect(dayOf(1)).toBeCloseTo(1, 10);
    // a little light past the line, not a knife’s edge
    expect(dayOf(0)).toBeGreaterThan(0.02);
  });

  it('the sun reddens only round the terminator, and most on its lit side', () => {
    for (let mu = -1; mu <= 1; mu += 0.05) {
      expect(duskOf(mu)).toBeGreaterThanOrEqual(0);
      expect(duskOf(mu)).toBeLessThanOrEqual(1);
    }
    expect(duskOf(0.02)).toBeGreaterThan(0.5);
    expect(duskOf(0.6)).toBeLessThan(1e-6);
    expect(duskOf(-0.3)).toBe(0);
    expect(duskOf(0.05)).toBeGreaterThan(duskOf(-0.05));
  });

  it('a ray meets a sphere where it should, or misses it', () => {
    const hit = throughAir([0, 0, 10], [0, 0, -1], [0, 0, 0], 2);
    expect(hit[0]).toBeCloseTo(8, 10);
    expect(hit[1]).toBeCloseTo(12, 10);
    expect(throughAir([0, 5, 10], [0, 0, -1], [0, 0, 0], 2)).toBeNull();
    // each point it gives is on the sphere
    const d = new THREE.Vector3(-0.05, -0.08, -1).normalize().toArray();
    const [a, b] = throughAir([1, 1, 10], d, [0.5, 0, 0], 3);
    for (const t of [a, b]) {
      const p = [1 + d[0] * t - 0.5, 1 + d[1] * t, 10 + d[2] * t];
      expect(Math.hypot(...p)).toBeCloseTo(3, 9);
    }
  });

  it('a ray runs through more air at the limb than at the middle of the disc, and none off it', () => {
    const c = [0, 0, -100];
    const centre = airPath([0, 0, 0], [0, 0, -1], c, 10, 10.5);
    expect(centre).toBeCloseTo(0.5, 9);
    // just above the ground at the limb: a long chord through the shell
    const graze = new THREE.Vector3(0, 10.1, -100).normalize().toArray();
    expect(airPath([0, 0, 0], graze, c, 10, 10.5)).toBeGreaterThan(centre * 4);
    const off = new THREE.Vector3(0, 11, -100).normalize().toArray();
    expect(airPath([0, 0, 0], off, c, 10, 10.5)).toBe(0);
    // behind the eye, nothing
    expect(airPath([0, 0, 0], [0, 0, 1], c, 10, 10.5)).toBe(0);
  });

  it('builds the ground, the clouds and the air, each fading with ./dim.js', () => {
    const w = world({ radius: 10, clouds: 0.4, steps: 4 });
    expect(w.clouds).toBeTruthy();
    expect(w.air.material.defines.STEPS).toBe(4);
    expect(w.air.material.blending).toBe(THREE.AdditiveBlending);
    const lights = [];
    w.group.traverse((o) => o.isLight && lights.push(o));
    expect(lights.length).toBe(2);
    const strengths = () => [w.body, w.clouds, w.air].map((m) => m.material.uniforms.uStrength.value);
    const was = strengths();
    dimmer(w.group)(0.5);
    expect(strengths()).toEqual(was.map((v) => v * 0.5));
    w.spin(1);
    expect(w.body.rotation.y).toBeGreaterThan(0);
  });

  it('a second world in the same sky brings no lights, and a cloudless one no clouds', () => {
    const w = world({ radius: 10, lights: false });
    const lights = [];
    w.group.traverse((o) => o.isLight && lights.push(o));
    expect(lights).toEqual([]);
    expect(w.clouds).toBeNull();
    expect(w.body.material.uniforms.uShade.value).toBe(0);
    expect(w.body.material.uniforms.uHasMap.value).toBe(0);
  });
});

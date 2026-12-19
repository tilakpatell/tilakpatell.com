import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PROFILE, PULSE, createArrivalPulse, nearFade, skipsAt, sweepOf } from './arrivalPulse';

const HOME = { size: 12.6, swatch: '#ffd27a' };
const AT = [0, 0, 0];
const ABOVE = [0, 200, 0];

describe('the arrival ring', () => {
  it('is one mesh of 256 triangles, soft at both edges of its band, added to what’s behind', () => {
    const p = createArrivalPulse();
    const g = p.mesh.geometry;
    expect(g.index.count / 3).toBe(256);
    const col = g.attributes.color;
    const pos = g.attributes.position;
    const across = new Map();
    for (let i = 0; i < pos.count; i++) across.set(Math.hypot(pos.getX(i), pos.getY(i)).toFixed(4), col.getX(i));
    const seen = [...across.entries()].sort((a, b) => a[0] - b[0]).map(([, c]) => c);
    expect(seen.map((c) => Math.round(c * 100) / 100)).toEqual(PROFILE);
    expect(Math.max(...PROFILE)).toBe(1);
    expect(PROFILE[0]).toBe(0);
    expect(p.mesh.material.blending).toBe(THREE.AdditiveBlending);
    expect(p.mesh.material.depthWrite).toBe(false);
    expect(p.mesh.visible).toBe(false);
    p.dispose();
  });

  it('keeps today’s brightness and size at its start, seen from above', () => {
    const p = createArrivalPulse();
    expect(p.start(AT, HOME, ABOVE)).toBe(true);
    p.update(0, ABOVE);
    expect(p.mesh.visible).toBe(true);
    expect(p.mesh.scale.x).toBeCloseTo(HOME.size * 1.05);
    // (the flat ring's colour: the swatch × 2.6, its band's middle now the same)
    const today = new THREE.Color(HOME.swatch).multiplyScalar(2.6);
    expect(p.mesh.material.color.r).toBeCloseTo(today.r);
    expect(p.mesh.material.color.g).toBeCloseTo(today.g);
    expect(p.mesh.material.color.b).toBeCloseTo(today.b);
    p.dispose();
  });

  it('runs out to 2.65 sizes over 1.3 s by the scene’s clock, fading, then stops', () => {
    const p = createArrivalPulse();
    p.start(AT, HOME, ABOVE);
    expect(p.busy).toBe(true);
    p.update(0.65, ABOVE);
    expect(p.mesh.scale.x).toBeCloseTo(HOME.size * 1.85);
    const half = p.mesh.material.color.r;
    expect(half).toBeCloseTo(new THREE.Color(HOME.swatch).r * 2.6 * 0.25);
    expect(p.update(0.65, ABOVE)).toBe(false);
    expect(p.mesh.visible).toBe(false);
    expect(p.busy).toBe(false);
    expect(sweepOf(HOME.size)).toBeCloseTo(HOME.size * 2.65);
    expect(PULSE.life).toBe(1.3);
    p.dispose();
  });

  it('fades as its band runs past the camera close by, and keeps its thin line from outside it', () => {
    const r = HOME.size * 1.05;
    expect(nearFade(ABOVE, AT, r)).toBe(1);
    // (the chase camera outside it, nearly in its plane: the thin line round the place, kept)
    expect(nearFade([r * 2.5, 1.5, 0], AT, r)).toBe(1);
    expect(nearFade([r * 1.85, 1.5, 0], AT, r)).toBe(1);
    // (the band running past the camera: its near arc a bar across the screen, gone)
    expect(nearFade([r, 0.6, 0], AT, r)).toBe(0);
    expect(nearFade([r * 1.25, 0.6, 0], AT, r)).toBe(0);
    const mid = nearFade([r * 1.5, 0.6, 0], AT, r);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    // and on the ring itself, as it reaches the camera
    const p = createArrivalPulse();
    const cam = [HOME.size * 1.9, 0.6, 0];
    p.start(AT, HOME, [500, 0.6, 0]);
    p.update(0.65, cam);
    expect(p.mesh.material.color.r + p.mesh.material.color.g + p.mesh.material.color.b).toBe(0);
    p.dispose();
  });

  it('isn’t started where the camera sits inside its sweep close to its plane (docked at a station)', () => {
    // (the Core’s dock: about 30 out, 0.6 above the station’s plane)
    const dock = [30, 0.63, 0];
    expect(skipsAt(dock, AT, HOME.size)).toBe(true);
    expect(skipsAt(ABOVE, AT, HOME.size)).toBe(false);
    expect(skipsAt([60, 1, 0], AT, HOME.size)).toBe(false);
    const p = createArrivalPulse();
    expect(p.start(AT, HOME, dock)).toBe(false);
    expect(p.busy).toBe(false);
    expect(p.update(0.1, dock)).toBe(false);
    expect(p.mesh.visible).toBe(false);
    p.dispose();
  });

  it('tracks a moving planet with follow(at) and ignores follow when inactive', () => {
    const p = createArrivalPulse();
    expect(p.follow([10, 0, 0])).toBe(false);
    expect(p.start(AT, HOME, ABOVE)).toBe(true);
    const moved = [50, 5, -20];
    expect(p.follow(moved)).toBe(true);
    expect(p.mesh.position.toArray()).toEqual(moved);
    // Camera sitting on the moved ring band fades it out completely.
    p.update(0.65, [moved[0] + HOME.size * 1.85, moved[1], moved[2]]);
    expect(p.mesh.material.color.r + p.mesh.material.color.g + p.mesh.material.color.b).toBe(0);
    p.dispose();
  });
});

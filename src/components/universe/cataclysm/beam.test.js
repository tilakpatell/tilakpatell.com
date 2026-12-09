import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LENGTH } from '../scale';
import { LANCE, beamWidths, chargeAt, createBeam, helixAt, lanceAt } from './beam';
import { createSparks } from './sparks';

const off = (p, from, to) => {
  // (the distance of p from the line from→to)
  const d = to.map((x, i) => x - from[i]);
  const l = Math.hypot(...d);
  const u = d.map((x) => x / l);
  const w = p.map((x, i) => x - from[i]);
  const along = w[0] * u[0] + w[1] * u[1] + w[2] * u[2];
  return Math.hypot(...w.map((x, i) => x - u[i] * along));
};

describe('the vaporiser’s beam', () => {
  it('lances out to the world in a fifth of a second, never back', () => {
    expect(lanceAt(0)).toBe(0);
    expect(lanceAt(LANCE / 2)).toBeGreaterThan(0);
    expect(lanceAt(LANCE / 2)).toBeLessThan(1);
    expect(lanceAt(LANCE)).toBe(1);
    expect(lanceAt(5)).toBe(1);
    for (let t = 0; t < LANCE; t += 0.01) expect(lanceAt(t + 0.01)).toBeGreaterThanOrEqual(lanceAt(t));
  });

  it('swells as it charges, thin at the nose (the ship’s scale) and wider at the world', () => {
    expect(chargeAt(0)).toBeCloseTo(0.35);
    expect(chargeAt(3)).toBe(1);
    const early = beamWidths(40, 0);
    const full = beamWidths(40, 3);
    expect(full.r0).toBeLessThan(LENGTH * 0.1);
    expect(full.r1).toBeGreaterThan(early.r1);
    expect(full.r1).toBeGreaterThan(full.r0);
    expect(beamWidths(140, 3).r1).toBeGreaterThan(full.r1);
  });

  it('twists its current round the line at the radius asked, from end to end', () => {
    const from = [1, 2, 3];
    const to = [41, -8, 23];
    for (const t of [0, 0.3, 1]) for (const a of [0, 1, 4]) expect(off(helixAt(from, to, t, a, 2.5), from, to)).toBeCloseTo(2.5);
    // (a line straight up has its square ways too)
    expect(off(helixAt([0, 0, 0], [0, 10, 0], 0.5, 2, 1), [0, 0, 0], [0, 10, 0])).toBeCloseTo(1);
  });

  it('draws once lit, sprays sparks off the face once it has reached it, and keeps its flare the ship’s size', () => {
    const parent = new THREE.Group();
    const sparks = createSparks(parent, { most: 64 });
    const beam = createBeam(parent, { sparks });
    const eye = new THREE.Vector3(0, 0, -1);
    const o = { from: [0, 0, 0], to: [0, 0, 160], centre: [0, 0, 200], r: 40, k: 1, heat: 0.3, age: 0.05 };
    beam.set(o);
    expect(beam.update(1 / 30, eye)).toBe(true);
    const group = parent.getObjectByName('cataclysm-beam');
    const sprites = group.children.filter((c) => c.isSprite);
    for (const s of sprites) expect(Math.max(s.scale.x, s.scale.y)).toBeLessThan(o.r); // (none the world's size before it lands)
    expect(sparks.live()).toBe(0);
    for (let i = 0; i < 30; i++) {
      o.age += 1 / 30;
      beam.update(1 / 30, eye);
      sparks.update(1 / 30);
    }
    expect(sparks.live()).toBeGreaterThan(0);
    const muzzle = sprites[0];
    expect(muzzle.scale.x).toBeLessThan(LENGTH);
    beam.set(null);
    expect(beam.update(1 / 30, eye)).toBe(false);
    expect(group.children.every((c) => !c.visible)).toBe(true);
    beam.dispose();
  });
});

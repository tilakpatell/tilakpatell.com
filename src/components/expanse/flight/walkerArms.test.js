import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ARMS, createWalkerArms, landOf, opening } from './walkerArms';

const flat = (h = 0) => ({ floor: () => h });

describe('the walk’s portal gun at work', () => {
  it('lands a shot where its line first goes under the ground', () => {
    // (level over flat ground: its reach's end, set on the ground)
    const far = landOf([0, 1.4, 0], [0, 0, -1], () => 0);
    expect(far[2]).toBeCloseTo(-ARMS.reach, 6);
    expect(far[1]).toBe(0);
    // (aimed down: where it meets the ground, within a step)
    const near = landOf([0, 1.5, 0], [0, -0.6, -0.8], () => 0, { step: 0.25 });
    expect(near[1]).toBe(0);
    expect(near[2]).toBeGreaterThan(-2.3);
    expect(near[2]).toBeLessThan(-1.9);
    // (a rise in the way stops it)
    const hill = landOf([0, 1.4, 0], [0, 0, -1], (x, z) => (z < -20 ? 5 : 0));
    expect(hill[2]).toBeCloseTo(-20.5, 6);
    expect(hill[1]).toBe(5);
  });

  it('opens a portal quickly and shuts it at its life’s end', () => {
    expect(opening(0)).toBe(0);
    expect(opening(ARMS.opens / 2)).toBeCloseTo(0.5, 9);
    expect(opening(ARMS.opens)).toBe(1);
    expect(opening(ARMS.portalLife / 2)).toBe(1);
    expect(opening(ARMS.portalLife - ARMS.opens / 2)).toBeCloseTo(0.5, 9);
    expect(opening(ARMS.portalLife)).toBe(0);
    expect(opening(ARMS.portalLife + 5)).toBe(0);
  });

  it('flies a bolt to where it lands, then stands a portal there to walk into', () => {
    const root = new THREE.Group();
    const arms = createWalkerArms(root, { footing: flat(2) });
    expect(arms.portal()).toBeNull();
    arms.shoot([0, 3.4, 0], [0, 0, -1]);
    arms.step(0.1, [0, 0, 0]);
    expect(arms.portal()).toBeNull(); // (still in flight: 7 m of 80)
    for (let i = 0; i < 12; i++) arms.step(0.1, [0, 0, 0]);
    expect(arms.portal()).toBeNull(); // (there, and opening)
    for (let i = 0; i < 5; i++) arms.step(0.1, [0, 0, 0]);
    expect(arms.portal()).toEqual({ x: 0, z: -ARMS.reach });
    // (less the floating origin, standing on the ground)
    arms.step(0, [10, 1, -60]);
    const gate = root.getObjectByName('flight-walker-arms').children[1];
    expect(gate.visible).toBe(true);
    expect(gate.position.x).toBeCloseTo(-10, 6);
    expect(gate.position.y).toBeCloseTo(2 + ARMS.portalR + 0.12 - 1, 6);
    expect(gate.position.z).toBeCloseTo(-ARMS.reach + 60, 6);
    // (walked into: it shuts)
    arms.close();
    expect(arms.portal()).toBeNull();
    for (let i = 0; i < 6; i++) arms.step(0.1, [0, 0, 0]);
    expect(gate.visible).toBe(false);
    arms.dispose();
    expect(root.children).toHaveLength(0);
  });

  it('draws the harvest’s beam from the muzzle to the ground ahead, for its time', () => {
    const root = new THREE.Group();
    const arms = createWalkerArms(root, { footing: flat(0) });
    const beam = root.getObjectByName('flight-walker-arms').children[2];
    expect(arms.harvesting).toBe(false);
    arms.harvest();
    expect(arms.harvesting).toBe(true);
    arms.step(0.1, [0, 0, 0], { from: [0, 1.2, 0], flat: [0, -1] });
    expect(beam.visible).toBe(true);
    expect(beam.position.y).toBeCloseTo(1.2, 6);
    expect(beam.scale.z).toBeCloseTo(Math.hypot(1.2, ARMS.ahead), 6);
    for (let i = 0; i < 10; i++) arms.step(0.1, [0, 0, 0], { from: [0, 1.2, 0], flat: [0, -1] });
    expect(arms.harvesting).toBe(false);
    expect(beam.visible).toBe(false);
    arms.dispose();
  });
});

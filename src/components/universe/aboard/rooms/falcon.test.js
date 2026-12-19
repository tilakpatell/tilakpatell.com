import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FALCON_AIR, airOf, plan } from './falcon';
import { HOLD_PROBE } from '../falconBuild';
import { PARTS } from '../falcon';

describe('the Falcon’s rooms for the walk', () => {
  it('gives the walk its plan', () => {
    expect(plan.rooms.length).toBeGreaterThan(5);
    expect(plan.spots.seat).toBeTruthy();
  });

  it('puts a shaft in the air under each ceiling lamp alone', () => {
    const roof = new THREE.PointLight(0xffd9b0, 2.2, 3.4);
    roof.position.set(0.7, 1.95, 0.7);
    const screen = new THREE.PointLight(0xbfd6ff, 1, 2.4);
    screen.position.set(0.8, 1.2, 0.5);
    const off = new THREE.PointLight(0xffffff, 0, 3);
    off.position.set(0, 2, 0);
    const { beams, haze } = airOf({ lamps: [roof, screen, off] });
    expect(beams).toHaveLength(1);
    expect(beams[0].at).toEqual([0.7, 1.95, 0.7]);
    expect(beams[0].strength).toBeCloseTo(FALCON_AIR.strength, 5);
    expect(haze).toBe(FALCON_AIR.haze);
    expect(airOf().beams).toEqual([]);
  });
});

describe('the air’s exposure', () => {
  it('names the exposure a build’s lamps were set for, and none when it is the walk’s own', () => {
    expect(airOf({ lamps: [] }, { exposure: 1 }).exposure).toBe(1);
    expect('exposure' in airOf({ lamps: [] })).toBe(false);
  });
});

describe('the air’s dust and bounces', () => {
  it('passes a build’s dust on, and none when it is the picture’s own', () => {
    expect(airOf({ lamps: [] }, { motes: 1.2 }).motes).toBe(1.2);
    expect('motes' in airOf({ lamps: [] })).toBe(false);
  });

  it('puts no shaft over a floor’s bounce, however high its floor', () => {
    const bounce = new THREE.PointLight(0xffd9b0, 0.4, 2.8);
    bounce.position.set(0, 2.6, 0);
    bounce.userData.bounce = true;
    expect(airOf({ lamps: [bounce] }).beams).toEqual([]);
  });

  it('takes the decks’ reflection in the hold at eye height, over plain plate and clear of the dejarik board', () => {
    const hold = plan.rooms.find((r) => r.id === 'hold');
    const [x, y, z] = HOLD_PROBE;
    expect(Math.abs(x - hold.x)).toBeLessThan(hold.w / 2 - 0.5);
    expect(Math.abs(z - hold.z)).toBeLessThan(hold.d / 2 - 0.5);
    expect(y).toBeGreaterThan(1.4);
    expect(y).toBeLessThan(1.7);
    // (table.js's board stands at (-1.36, -1.12) in the table's frame; its couch some 1.5 m round it)
    expect(Math.hypot(x - (PARTS.table.x - 1.36), z - (PARTS.table.z - 1.12))).toBeGreaterThan(2);
  });
});

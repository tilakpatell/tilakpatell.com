import { describe, expect, it } from 'vitest';
import { CAM, blocked } from './camera';

// a world of solids, as rules.js's `near` hands them: a box has its half
// sizes and its turn's cosine and sine
const worldOf = (solids) => ({ near: () => solids });
const box = (x, z, hw, hd, top, yaw = 0, base = 0) => ({ kind: 'box', x, z, hw, hd, top, base, c: Math.cos(yaw), s: Math.sin(yaw) });

describe('the chase camera’s line to the player', () => {
  it('runs its whole length over open ground', () => {
    expect(blocked(worldOf([]), 0, 7, 0, 0, 9, -21)).toBe(1);
  });

  it('stops short of a wall between', () => {
    // (a wall across the line 10.5 m back: the step before the one that meets it)
    const k = blocked(worldOf([box(0, -10.5, 20, 1, 30)]), 0, 7, 0, 0, 9, -21);
    expect(k).toBeGreaterThanOrEqual(0.15);
    expect(k).toBeLessThan(0.5);
  });

  it('never comes closer than a sixth of the way', () => {
    expect(blocked(worldOf([box(0, 0, 50, 50, 30)]), 0, 7, 0, 0, 9, -21)).toBe(0.15);
  });

  it('passes over a low thing and under a high one', () => {
    expect(blocked(worldOf([box(0, -10, 20, 1, 3)]), 0, 7, 0, 0, 9, -21)).toBe(1);
    expect(blocked(worldOf([box(0, -10, 20, 1, 60, 0, 30)]), 0, 7, 0, 0, 9, -21)).toBe(1);
  });

  it('meets a pillar by its radius, and a turned box by its own sides', () => {
    expect(blocked(worldOf([{ kind: 'circle', x: 0, z: -10, r: 2, top: 30 }]), 0, 7, 0, 0, 9, -21)).toBeLessThan(1);
    expect(blocked(worldOf([{ kind: 'circle', x: 8, z: -10, r: 2, top: 30 }]), 0, 7, 0, 0, 9, -21)).toBe(1);
    // (a long thin wall off to the side: across the line only when turned)
    expect(blocked(worldOf([box(8, -10, 1, 9, 30)]), 0, 7, 0, 0, 9, -21)).toBe(1);
    expect(blocked(worldOf([box(8, -10, 1, 9, 30, Math.PI / 2)]), 0, 7, 0, 0, 9, -21)).toBeLessThan(1);
  });

  it('sits further back and wider as a truck', () => {
    expect(CAM.vehicle.dist).toBeGreaterThan(CAM.robot.dist);
    expect(CAM.vehicle.fov).toBeGreaterThan(CAM.robot.fov);
  });
});

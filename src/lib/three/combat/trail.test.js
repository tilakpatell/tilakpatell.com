import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SUB, between, createTrail, fade } from './trail';

const frames = (n) => Array.from({ length: n }, (_, i) => ({ base: [i, 0, 0], tip: [i, 1, 0] }));

describe('createTrail', () => {
  it('draws the newest frame at the front while on, and shortens a frame a call once off', () => {
    const parent = new THREE.Group();
    const trail = createTrail(parent, { length: 4 });
    expect(parent.children).toContain(trail.mesh);
    trail.sync(frames(6), true);
    expect(trail.mesh.visible).toBe(true);
    const pos = trail.mesh.geometry.attributes.position.array;
    expect([pos[0], pos[4]]).toEqual([5, 1]); // (the newest: frame 5's hilt and tip)
    expect(pos[3 * SUB * 6]).toBe(2); // (the oldest of the four kept, SUB steps a frame along)
    trail.sync([], false);
    trail.sync([], false);
    expect(trail.mesh.visible).toBe(true);
    trail.sync([], false);
    expect(trail.mesh.visible).toBe(false);
    trail.dispose();
    expect(parent.children).not.toContain(trail.mesh);
  });
  it('is brightest at the blade and gone by its oldest frame, strong at the tip and faint at the hilt', () => {
    const trail = createTrail(null, { length: 4 });
    trail.sync(frames(6), true);
    const c = trail.mesh.geometry.attributes.color;
    expect(c.itemSize).toBe(4);
    const rows = 3 * SUB + 1;
    const tip = (r) => c.array[r * 8 + 7];
    const hilt = (r) => c.array[r * 8 + 3];
    expect(tip(0)).toBe(1);
    expect(tip(rows - 1)).toBe(0);
    for (let r = 1; r < rows; r++) expect(tip(r)).toBeLessThanOrEqual(tip(r - 1));
    for (let r = 0; r < rows; r++) expect(hilt(r)).toBeLessThanOrEqual(tip(r) * 0.2 + 1e-9);
    expect(fade(0)).toBe(1);
    expect(fade(1)).toBe(0);
    expect(fade(2)).toBe(0);
    expect(fade(-1)).toBe(1);
  });
  it('curves through the frames: a stroke of three frames is an arc, each frame still on it', () => {
    // a quarter turn in three frames: the tip at 0°, 45° and 90° of a circle of radius 1
    const arc = [0, Math.PI / 4, Math.PI / 2].map((t) => ({ base: [0, 0, 0], tip: [Math.cos(t), Math.sin(t), 0] }));
    const trail = createTrail(null, { length: 3 });
    trail.sync(arc, true);
    const pos = trail.mesh.geometry.attributes.position.array;
    const tipAt = (r) => [pos[r * 6 + 3], pos[r * 6 + 4]];
    // (the frames themselves, newest first)
    expect(tipAt(0)[1]).toBeCloseTo(1);
    expect(tipAt(SUB)[0]).toBeCloseTo(Math.SQRT1_2);
    expect(tipAt(2 * SUB)[0]).toBeCloseTo(1);
    // (between them the tip keeps near the circle: a straight chord's middle is 0.924 from the hilt)
    for (let r = 0; r <= 2 * SUB; r++) expect(Math.hypot(...tipAt(r))).toBeGreaterThan(0.955);
    const mid = between([0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 0], 0.5);
    expect(mid[0]).toBeCloseTo(1.5);
  });
  it('shows nothing for a single frame', () => {
    const trail = createTrail(null);
    trail.sync(frames(1), true);
    expect(trail.mesh.visible).toBe(false);
  });
});

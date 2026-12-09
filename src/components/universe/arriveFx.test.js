import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { JUMP_FLASH, createJumpFlashes } from './arriveFx';

const shown = (parent) => parent.children.filter((c) => c.visible);

describe('a jump’s flash, drawn', () => {
  it('shows an owner’s flash where it is, hot past the bloom, and smaller when faint', () => {
    const parent = new THREE.Group();
    const f = createJumpFlashes(parent, { most: 2 });
    const a = {};
    f.show(a, { x: 1, y: 2, z: 3 }, 4, 2);
    const [m] = shown(parent);
    expect(m.position.toArray()).toEqual([1, 2, 3]);
    expect(m.scale.x).toBeCloseTo(4, 9);
    expect(m.material.blending).toBe(THREE.AdditiveBlending);
    expect(m.material.color.b).toBeCloseTo(JUMP_FLASH.colour[2] * 2, 9);
    f.show(a, { x: 1, y: 2, z: 3 }, 4, 0.5);
    expect(m.scale.x).toBeLessThan(4);
    f.dispose();
  });

  it('keeps one a frame an owner, and lets it go a sweep after it stops being shown', () => {
    const parent = new THREE.Group();
    const f = createJumpFlashes(parent, { most: 2 });
    const a = {};
    const b = {};
    f.show(a, { x: 0, y: 0, z: 0 }, 1, 1);
    f.show(a, { x: 0, y: 0, z: 0 }, 1, 1);
    f.show(b, { x: 0, y: 0, z: 0 }, 1, 1);
    expect(shown(parent)).toHaveLength(2);
    f.sweep();
    expect(f.count).toBe(2);
    f.show(a, { x: 0, y: 0, z: 0 }, 1, 1);
    f.sweep();
    expect(shown(parent)).toHaveLength(1);
    expect(f.count).toBe(1);
    // (faded to nothing: hidden at once, let go at the sweep)
    f.show(a, { x: 0, y: 0, z: 0 }, 1, 0);
    expect(shown(parent)).toHaveLength(0);
    f.sweep();
    expect(f.count).toBe(0);
    f.dispose();
  });

  it('shows none past its pool, rather than make one mid-flight', () => {
    const parent = new THREE.Group();
    const f = createJumpFlashes(parent, { most: 1 });
    f.show({}, { x: 0, y: 0, z: 0 }, 1, 1);
    f.show({}, { x: 0, y: 0, z: 0 }, 1, 1);
    expect(shown(parent)).toHaveLength(1);
    expect(parent.children).toHaveLength(1);
    f.dispose();
    expect(parent.children).toHaveLength(0);
  });
});

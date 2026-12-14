import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, it, expect, vi } from 'vitest';
import { cruiserPlasma } from './cruiserPlasma';
import { CANS } from './cruiser3dCore';

const bytes = () => {
  const b = readFileSync('public/games/meshy/cruiser-plasma.bin');
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

describe('the original sculpted exhaust', () => {
  it('anchors the sheath, core and streaks on both cans and changes their reach with thrust', async () => {
    const parent = new THREE.Group();
    const load = vi.fn(async () => bytes());
    const jets = cruiserPlasma(parent, CANS, .415, -1, load);
    expect(await jets.ready).toBe(true);
    expect(load).toHaveBeenCalledWith('/games/meshy/cruiser-plasma.bin');
    const [root] = parent.children;
    const jet = root.children[0];
    expect(root.children).toHaveLength(6);
    expect(root.children.map((m) => m.geometry.index.count)).toEqual([80040, 80040, 10728, 80040, 80040, 10728]);
    expect(jet.position.toArray()).toEqual(CANS[1]);
    expect(root.children[3].position.toArray()).toEqual(CANS[0]);
    jets.update(.016, 1, 0, 1);
    expect(jet.scale.y).toBeCloseTo(.415);
    expect(jet.localToWorld(new THREE.Vector3(0, 3, 0)).z).toBeLessThan(CANS[1][2]);
    const phase = jet.material.uniforms.flow.value;
    jets.update(0, 1, 1, 1);
    expect(jet.material.uniforms.flow.value).toBe(phase);
    expect(jet.scale.y).toBeGreaterThan(.415);
    jets.update(.05, .1, 0, 1);
    expect(jet.material.uniforms.flow.value).toBeGreaterThan(phase);
    expect(jet.scale.y).toBeLessThan(.415);
    jets.update(.05, 1, 1, 0);
    expect(root.visible).toBe(false);
    jets.dispose();
    expect(parent.children).toHaveLength(0);
  });

  it('leaves the fallback available after a failed load or a ship swap', async () => {
    const parent = new THREE.Group();
    for (const load of [async () => new ArrayBuffer(4), async () => { throw new Error('offline'); }]) {
      const jets = cruiserPlasma(parent, CANS, 1, 1, load);
      expect(await jets.ready).toBe(false);
    }
    const pending = cruiserPlasma(parent, CANS, 1, 1, async () => bytes());
    pending.dispose();
    expect(await pending.ready).toBe(false);
    expect(parent.children).toHaveLength(0);
  });
});

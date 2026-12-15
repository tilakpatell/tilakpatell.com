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
  it('answers the throttle at the drive’s spool, flickers as turbulence, and lights what’s round it by how hard it burns', async () => {
    const parent = new THREE.Group();
    const jets = cruiserPlasma(parent, CANS, .415, -1, async () => bytes(), { light: true });
    await jets.ready;
    const [root] = parent.children.filter((o) => o.isGroup);
    const lamp = parent.children.find((o) => o.isPointLight);
    const jet = root.children[0];
    jets.update(.016, 0, 0, 1);
    const idle = jet.scale.y;
    expect(lamp.intensity).toBe(0); // (no thrust, no light)
    jets.update(.016, 1, 0, 1);
    const first = jet.scale.y;
    expect(first).toBeGreaterThan(idle);
    expect(first).toBeLessThan(.415 * .9); // (not there at once: the drive spools)
    for (let i = 0; i < 120; i++) jets.update(.016, 1, 0, 1);
    expect(jet.scale.y).toBeCloseTo(.415, 3); // (there within two seconds)
    expect(lamp.intensity).toBeGreaterThan(0);
    expect(lamp.color.b).toBeGreaterThan(lamp.color.r); // (the cans’ cyan-white)
    const powers = new Set();
    for (let i = 0; i < 20; i++) {
      jets.update(.05, 1, 0, 1);
      powers.add(jet.material.uniforms.power.value.toFixed(5));
    }
    expect(powers.size).toBe(20); // (never steady, never the same twice)
    jets.dispose();
    expect(parent.children).toHaveLength(0);
  });

  it('anchors the sheath, core and streaks on both cans and changes their reach with thrust', async () => {
    const parent = new THREE.Group();
    const load = vi.fn(async () => bytes());
    const jets = cruiserPlasma(parent, CANS, .415, -1, load, { spooled: true }); // (the thrust as given: the spool's own case is below)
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

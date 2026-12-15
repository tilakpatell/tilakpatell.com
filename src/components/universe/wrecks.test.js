import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { WRECKS, buildWreck, wreckParts } from './wrecks';

describe('the wreck field’s dead hulls', () => {
  it('builds three wrecks about a unit long, plated in patches, dark inside, lighter at each detail down', () => {
    expect(WRECKS).toHaveLength(3);
    for (let i = 0; i < WRECKS.length; i++) {
      const whole = buildWreck(i);
      const light = buildWreck(i, { detail: 0.45 });
      expect(light.triangles, i).toBeLessThan(whole.triangles);
      const xs = Object.values(whole.slots).flatMap((s) => Array.from({ length: s.position.length / 3 }, (_, k) => s.position[k * 3]));
      const span = Math.max(...xs) - Math.min(...xs);
      expect(span, i).toBeGreaterThan(0.7);
      expect(span, i).toBeLessThan(1.4);
      expect(Object.keys(whole.slots), i).toEqual(expect.arrayContaining(['dark', 'plating']));
    }
    // (the same wreck every time: its plates gone in the same places)
    expect(Array.from(buildWreck(0).slots.plating.position.slice(0, 30))).toEqual(Array.from(buildWreck(0).slots.plating.position.slice(0, 30)));
  });

  it('is a mesh a material a wreck, the materials shared by the three and wearing the hull’s maps once they come', async () => {
    const load = vi.fn(async () => new THREE.Texture());
    const kit = wreckParts({ level: 'mid', load });
    expect(kit.wrecks).toHaveLength(3);
    const mats = new Set(kit.wrecks.flat().map((p) => p.material));
    expect(mats.size).toBeLessThanOrEqual(7); // (a slot each, not one a wreck)
    for (const p of kit.wrecks.flat()) expect(p.geometry.attributes.uv.count).toBe(p.geometry.attributes.position.count);
    await new Promise((r) => setTimeout(r, 0));
    const plating = kit.wrecks[0].find((p) => p.material.name === 'hull-plating').material;
    expect(plating.map?.isTexture).toBe(true);
    expect(load).toHaveBeenCalledWith('/textures/space/hull/plating-color-2k.ktx2', expect.anything());
    let gone = 0;
    for (const p of kit.wrecks.flat()) p.geometry.addEventListener('dispose', () => gone++);
    kit.dispose();
    expect(gone).toBe(kit.wrecks.flat().length);
  });
});

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { TILE, WRECKS, buildWreck, wreckParts } from './wrecks';

// the middle ratio of UV run to length along each triangle's first edge: a repeat every 1 / it of length
function uvPerLength({ position: p, uv }) {
  const r = [];
  for (let t = 0; t < p.length / 9; t++) {
    const [a, b] = [t * 3, t * 3 + 1];
    const len = Math.hypot(p[b * 3] - p[a * 3], p[b * 3 + 1] - p[a * 3 + 1], p[b * 3 + 2] - p[a * 3 + 2]);
    if (len > 1e-4) r.push(Math.hypot(uv[b * 2] - uv[a * 2], uv[b * 2 + 1] - uv[a * 2 + 1]) / len);
  }
  r.sort((x, y) => x - y);
  return r[r.length >> 1];
}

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

  it('is a ship one can name: a prow, a bridge with its windows, engines or guns, decks showing where it broke', () => {
    for (let i = 0; i < WRECKS.length; i++) {
      const { slots } = buildWreck(i);
      // (its windows: panes and lit glass; its scorch and frames: dark; decks and slabs: worn)
      expect(Object.keys(slots), i).toEqual(expect.arrayContaining(['plating', 'worn', 'dark', 'glow', 'pane']));
      // (the plating repeats along it at a TILE of the plan: several times down a hull, not once in thirty hulls)
      // (UV run against length along a triangle's first edge, the middle of them: 64 / TILE a wreck's length)
      expect(uvPerLength(slots.plating), i).toBeCloseTo(64 / TILE, 1);
    }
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

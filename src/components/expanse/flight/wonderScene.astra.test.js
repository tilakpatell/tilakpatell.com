// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
import { vi } from 'vitest';
vi.mock('../../../lib/space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createWonders } from './wonderScene';
import { MODELLED, lightUrl } from './wonderModels';
import { wondersOf } from '../../../lib/land/flight/wonders';
import { planetSpecOf } from '../../../lib/land/flight/planetSpec';
import { lookupOf, randomSystems } from '../../../lib/land/flight/fixtures/generated';

// (the same rows as the off state's; the first with a ground is Astra's world at its address, a hosted desert)
const rows = randomSystems(20, 3).flat();
const lookup = lookupOf(rows);
const spec = rows.map((r) => planetSpecOf(r.id, { expanse: lookup })).find((s) => !s.soft);
const FLAT = 50;

describe('the wonders drawn', () => {
  it('puts a kind’s model in place of its shape once it loads, one draw on the shape’s footprint, tinted', async () => {
    expect(spec.hosted).toBeTruthy();
    const plan = wondersOf(spec);
    // (every kind of this world's with a model, not the first alone: the off state's planet names one, this one four)
    const modelled = plan.kinds.map((k) => k.kind).filter((k) => MODELLED.includes(k));
    expect(modelled.length).toBeGreaterThan(0);
    // the shapes' own boxes, from the wonders as they are before any model comes
    const bare = new THREE.Group();
    const shapes = createWonders(bare, { spec, heightAt: () => FLAT, tier: 'mid', load: null });
    const shapeBox = (kind) => {
      const box = new THREE.Box3();
      bare.traverse((o) => {
        if (!o.isInstancedMesh || !o.name.startsWith(`wonder-${kind}-`)) return;
        o.geometry.computeBoundingBox();
        box.union(o.geometry.boundingBox);
      });
      return box;
    };
    const boxes = new Map(modelled.map((kind) => [kind, shapeBox(kind)]));
    shapes.dispose();

    const scene = new THREE.Group();
    const map = new THREE.Texture();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(4, 2, 1).translate(10, 5, 0), new THREE.MeshStandardMaterial({ map })));
    const asked = [];
    const adopted = [];
    const root = new THREE.Group();
    const w = createWonders(root, { spec, heightAt: () => FLAT, tier: 'mid', load: (url) => (asked.push(url), Promise.resolve({ scene })), adopt: (m) => adopted.push(m) });
    w.update({ x: 0, y: 300, z: 0 }, 0.016);
    await new Promise((r) => setTimeout(r, 0));
    let drawn = 0;
    for (const kind of modelled) {
      expect(asked).toContain(`/models/flight/wonders/${kind}.glb`);
      expect(asked).toContain(lightUrl(kind));
      const meshes = [];
      root.traverse((o) => o.isInstancedMesh && o.name.startsWith(`wonder-${kind}-`) && meshes.push(o));
      expect(meshes.map((m) => m.name)).toEqual([`wonder-${kind}-model`, `wonder-${kind}-light`]);
      const [m] = meshes;
      expect(m.material.map).toBe(map);
      expect(adopted).toContain(m.material);
      m.geometry.computeBoundingBox();
      const got = m.geometry.boundingBox, box = boxes.get(kind);
      // (its foot at the shape's, to the thousandth of a millimetre: on the ground or a hair into it where the shape
      // is, and never further over it than the shape's own lowest part)
      expect(got.min.y, kind).toBeCloseTo(box.min.y, 6);
      expect(got.min.y, kind).toBeGreaterThan(-0.05);
      expect(got.min.y, kind).toBeLessThanOrEqual(box.min.y + 1e-6);
      expect(box.min.y, kind).toBeLessThan(0.01);
      // (and on its footprint: as tall as the shape, as wide at its widest, centred over it)
      expect(got.max.y, kind).toBeCloseTo(box.max.y, 5);
      const size = got.getSize(new THREE.Vector3()), want = box.getSize(new THREE.Vector3());
      expect(Math.max(size.x, size.z), kind).toBeCloseTo(Math.max(want.x, want.z), 5);
      const mid = got.getCenter(new THREE.Vector3()), at = box.getCenter(new THREE.Vector3());
      expect(mid.x, kind).toBeCloseTo(at.x, 5);
      expect(mid.z, kind).toBeCloseTo(at.z, 5);
      drawn += m.count + meshes[1].count;
      expect(adopted).toContain(meshes[1].material);
      expect(meshes[1].material.vertexColors).toBe(true);
    }
    expect(drawn).toBeGreaterThan(0);
    // (the standing stones, the off state's kind, are on this world too: their foot is on the ground as it was there)
    expect(modelled).toContain('henge');
    expect(boxes.get('henge').min.y).toBeLessThanOrEqual(1e-3);
    // (a load that fails keeps the shape)
    const kept = new THREE.Group();
    const failed = createWonders(kept, { spec, heightAt: () => FLAT, tier: 'mid', load: () => Promise.reject(new Error('404')) });
    await new Promise((r) => setTimeout(r, 0));
    const names = [];
    kept.traverse((o) => o.isInstancedMesh && names.push(o.name));
    expect(names.some((n) => /-(model|light)$/.test(n))).toBe(false);
    expect(names.length).toBeGreaterThan(0);
    w.dispose();
    failed.dispose();
  });
});

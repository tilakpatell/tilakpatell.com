import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import * as kitLoader from '../../lib/three/kit';
import { PALM_KINDS, clear, kitOf, light, planGrounds, plantGrounds, plantLod } from './herogrounds';
import { PALMS } from './mansion';
import { COURT, lotOf } from './granbyplan';
import { DAIS, FLOOR } from './heroset';

const all = (plan) => Object.entries(plan).flatMap(([name, items]) => items.map((it) => ({ name, ...it })));

describe('the grounds', () => {
  it('plants nothing where the party stands', () => {
    expect(clear(FLOOR.x, FLOOR.z)).toBe(false);
    expect(clear(DAIS.x, DAIS.z)).toBe(false);
    expect(clear(0, 30)).toBe(false); // the red carpet
    expect(clear(0, -12)).toBe(false); // the pool
    expect(clear(0, 70)).toBe(false); // past the hedge
    expect(clear(48, 20)).toBe(true); // the lawn by the hedge, east
    const placed = all(planGrounds('ultra'));
    const garden = (p) => p.z < 60; // (the court's trees are out past the gate, where ./granbyplan.js puts them)
    const loose = placed.filter((p) => garden(p) && (p.name.startsWith('Grass') || p.name.startsWith('Flower_6') || p.name.startsWith('CommonTree')));
    // (grass grows in clumps a metre or so round a clear spot)
    for (const p of loose) expect(clear(p.x, p.z, -1.2), `${p.name} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).toBe(true);
  });

  it('is the same garden every visit', () => {
    expect(planGrounds('mid')).toEqual(planGrounds('mid'));
  });

  it('plants more the more detail there is', () => {
    const count = (d) => all(planGrounds(d)).length;
    expect(count('low')).toBeLessThan(count('mid'));
    expect(count('mid')).toBeLessThan(count('high'));
    expect(count('high')).toBeLessThan(count('ultra'));
    expect(planGrounds('low').CherryBlossom_1 ?? []).toHaveLength(0);
    const trees = (d) => all(planGrounds(d)).filter((p) => p.name.startsWith('CommonTree') && p.z < 60).length;
    expect(trees('high')).toBe(22);
  });

  it('stands a palm from the nature kit wherever the mansion says a palm stands, its height', () => {
    for (const d of ['low', 'mid', 'high']) {
      const palms = all(planGrounds(d)).filter((p) => p.name.startsWith('PalmTree_'));
      expect(palms).toHaveLength(PALMS.length);
      for (const [i, { x, z, h }] of PALMS.entries()) {
        const p = palms.find((q) => q.x === x && q.z === z);
        expect(p, `the palm at ${x}, ${z}`).toBeTruthy();
        expect(p.scale * 5.11).toBeCloseTo(h, 1);
        expect(PALM_KINDS).toContain(p.name);
        if (i && d !== 'low') expect(p.name).not.toBe(palms.find((q) => q.x === PALMS[i - 1].x && q.z === PALMS[i - 1].z).name);
      }
    }
    const kinds = (d) => new Set(all(planGrounds(d)).filter((p) => p.name.startsWith('PalmTree_')).map((p) => p.name)).size;
    expect([kinds('low'), kinds('mid'), kinds('high')]).toEqual([1, 2, 3]);
    expect(kitOf('PalmTree_3')).toBe('nature');
    expect(kitOf('CommonTree_3')).toBe('naturemega');
  });

  it('stands the court’s neems on the island and at the back of each yard, the tulsi on its stand', () => {
    const placed = all(planGrounds('low'));
    const at = (x, z) => placed.find((p) => Math.hypot(p.x - x, p.z - z) < 0.01);
    expect(at(COURT.circle.x, COURT.circle.z).name).toMatch(/^CommonTree_/);
    for (const h of COURT.houses) {
      const lot = lotOf(h);
      expect(at(...lot.tree).name).toMatch(/^CommonTree_/);
      expect(at(...lot.tulsi)).toMatchObject({ name: 'Bush_Common', y: 0.9 });
    }
  });

  it('keeps the previous mesh between the two screen-space cut-offs', () => {
    expect(plantLod(30, false)).toBe(true);
    expect(plantLod(48, false)).toBe(false);
    expect(plantLod(48, true)).toBe(true);
    expect(plantLod(60, true)).toBe(false);
  });

  it('compacts the kit batches when the camera turns and restores its render hook on leave', async () => {
    const scene = new THREE.Scene();
    const before = scene.onBeforeRender;
    const full = new THREE.SphereGeometry(0.3, 8, 6);
    const light = new THREE.SphereGeometry(0.3, 4, 3);
    const material = new THREE.MeshBasicMaterial();
    const part = (geometry) => [{ geometry, material, local: new THREE.Matrix4() }];
    const dispose = vi.fn();
    const kit = vi.spyOn(kitLoader, 'loadKit').mockReturnValue({
      manifest: Promise.resolve(),
      model: async () => ({ parts: part(full) }),
      lod1: async () => part(light),
      dispose,
    });
    const grounds = plantGrounds(scene);
    const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 250);
    const look = (x, y, z) => {
      camera.lookAt(x, y, z);
      camera.updateMatrixWorld();
      scene.onBeforeRender(null, scene, camera, { height: 800 });
    };
    const visible = () => grounds.group.children.filter((mesh) => mesh.visible);
    try {
      expect(await grounds.ready).toBe(true);
      camera.position.set(0, 115, 2);
      look(0, 0, 0);
      expect(visible().length).toBeGreaterThan(0);
      expect(visible().every(({ geometry, count }) => geometry === light && count > 0)).toBe(true);
      look(0, 120, 0);
      expect(visible()).toHaveLength(0);
      look(0, 0, 0);
      expect(visible().length).toBeGreaterThan(0);
    } finally {
      grounds.dispose();
      full.dispose();
      light.dispose();
      material.dispose();
      kit.mockRestore();
    }
    expect(dispose).toHaveBeenCalledTimes(2); // (the nature megakit, and the palms' kit)
    expect(scene.onBeforeRender).toBe(before);
  });

  it('draws it lighter the less detail there is', () => {
    expect(light('low', 'Bush_Common')).toBe(true);
    expect(light('low', 'CommonTree_3')).toBe(true);
    expect(light('mid', 'CommonTree_3')).toBe(true);
    expect(light('mid', 'Grass_Wispy_Short')).toBe(true);
    expect(light('mid', 'Flower_6_2')).toBe(true);
    expect(light('mid', 'Bush_Common_Flowers')).toBe(false); // (the border, seen close)
    expect(light('mid', 'CherryBlossom_1')).toBe(false);
    for (const detail of ['high', 'ultra']) expect(Object.keys(planGrounds(detail)).some((name) => light(detail, name))).toBe(false);
  });
});

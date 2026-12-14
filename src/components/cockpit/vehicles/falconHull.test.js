import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { hullForSeat } from './falconHull';

describe('the hull seen through the Falcon’s canopy', () => {
  it('cuts the size of ship the tier flies, and leaves the built-in hull for a file that never comes', async () => {
    const load = vi.fn(async () => null);
    for (const tier of ['low', 'mid', 'high', 'ultra', undefined]) expect(await hullForSeat(tier, load)).toBeNull();
    expect(load.mock.calls.map(([file]) => file)).toEqual([
      '/models/universe/arrivals/falcon-sm.glb',
      '/models/universe/arrivals/falcon-sm.glb',
      '/models/universe/arrivals/falcon.glb',
      '/models/universe/arrivals/falcon.glb',
      '/models/universe/arrivals/falcon-sm.glb',
    ]);
  });

  it('keeps the forward plates and their paint, clear of the seat, without changing the shared ship', async () => {
    const scene = new THREE.Group();
    const source = new THREE.BufferGeometry();
    // One plate in front, a second behind, a third across the cockpit itself.
    const points = [-4, 0, 0, -5, 0, 1, -4, 0, 1, -4, 0, -15, -5, 0, -14, -4, 0, -14, -10, 0, 0, -11, 0, 1, -10, 0, 1];
    source.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    source.setAttribute('color', new THREE.Uint8BufferAttribute(points.map((_, i) => i), 3, true));
    source.setIndex([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    const plate = new THREE.Mesh(source, new THREE.MeshStandardMaterial({ map: new THREE.Texture() }));
    scene.add(plate);
    scene.position.z = 12;
    const hull = await hullForSeat('high', async () => ({ scene }));
    const box = new THREE.Box3().setFromObject(hull);
    expect(box.max.x).toBeLessThan(-4);
    expect(box.max.z).toBeLessThan(-5);
    expect(hull.children).toHaveLength(1);
    const kept = hull.children[0];
    expect(kept.geometry.index.count).toBe(3);
    expect(kept.geometry.attributes.position.count).toBe(3);
    expect(kept.geometry.attributes.color.normalized).toBe(true);
    expect(kept.geometry.attributes.color.getZ(2)).toBeCloseTo(8 / 255);
    expect(kept.material).not.toBe(plate.material);
    expect(kept.material.map).toBe(plate.material.map);
    expect(source.index.count).toBe(9);
    expect(plate.parent).toBe(scene);
  });
});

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
    // One plate in front, a second behind, a third inside the cockpit cone itself.
    const points = [-4, 0, 0, -5, 0, 1, -4, 0, 1, -4, 0, -15, -5, 0, -14, -4, 0, -14, -10, 0, -6, -11, 0, -5, -10, 0, -5];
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
    expect(kept.castShadow).toBe(true);
    expect(kept.receiveShadow).toBe(true);
    expect(source.index.count).toBe(9);
    expect(plate.parent).toBe(scene);
  });

  it('keeps the cockpit-to-saucer collar intact and tunes textureless Rim material', async () => {
    const scene = new THREE.Group();
    const collarGeo = new THREE.BufferGeometry();
    // Seat coords: x = -1.27..-1.67, y = 1.24, z = -0.18..0.32 (outside cone, inside old x > -1.57 cut).
    collarGeo.setAttribute('position', new THREE.Float32BufferAttribute([-9.2, 0.06, -6, -8.8, 0.06, -6, -9.0, 0.06, -5.5], 3));
    collarGeo.setIndex([0, 1, 2]);
    const rimMat = new THREE.MeshStandardMaterial({ name: 'Rim', color: 0xffffff, roughness: 0.65, metalness: 0.19 });
    const mesh = new THREE.Mesh(collarGeo, rimMat);
    scene.add(mesh);
    scene.position.z = 12;
    const hull = await hullForSeat('high', async () => ({ scene }));
    expect(hull.children).toHaveLength(1);
    const kept = hull.children[0];
    expect(kept.geometry.index.count).toBe(3);
    expect(kept.material.color.getHexString()).toBe('7a7d82');
    expect(kept.material.roughness).toBeCloseTo(0.72);
    expect(kept.material.metalness).toBeCloseTo(0.18);
  });
});

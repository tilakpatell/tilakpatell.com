import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GONE_SET, PLACED, createPlaced, ringOf } from './placed';
import { HEROES } from './heroes';
import { placeById } from '../rules/places';

describe('the grounds’ hero props', () => {
  it('stands each one the list has a model for, at its place', () => {
    for (const p of PLACED) {
      expect(HEROES[p.model], p.model).toBeDefined();
      expect(p.at.every(Number.isFinite)).toBe(true);
    }
    const hut = PLACED.find((p) => p.model === 'hagrid-hut');
    // (its middle behind its door, which is the place)
    expect(Math.hypot(hut.at[0] - placeById('hut').at[0], hut.at[1] - placeById('hut').at[1])).toBeLessThan(8);
    expect(PLACED.filter((p) => p.model === 'greenhouse')).toHaveLength(3);
  });

  it('rings the stone circle round its place, each stone its own way, the same every visit', () => {
    const [cx, cz] = placeById('stone-circle').at;
    const ring = ringOf([cx, cz], 11, 10);
    expect(ring).toHaveLength(11);
    for (const s of ring) {
      expect(Math.hypot(s.at[0] - cx, s.at[1] - cz)).toBeGreaterThan(9);
      expect(Math.hypot(s.at[0] - cx, s.at[1] - cz)).toBeLessThan(11);
    }
    expect(ringOf([cx, cz], 11, 10)).toEqual(ring);
    expect(new Set(ring.map((s) => s.yaw.toFixed(3))).size).toBe(11);
  });

  it('says whether a model stands drawn, so the far castle’s own shape of it is put away while it does', async () => {
    const box = () => ({ scene: new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial())) });
    const placed = createPlaced({ load: box, tier: 'high', ground: () => 0 });
    const [x, z] = PLACED.find((p) => p.model === 'greenhouse').at;
    expect(placed.standing('greenhouse')).toBe(false);
    placed.near(x, z);
    await placed.ready;
    const look = (d) => {
      const camera = new THREE.PerspectiveCamera();
      camera.position.set(x + d, 2, z);
      camera.updateMatrixWorld();
      placed.group.updateMatrixWorld(true);
      placed.group.traverse((o) => o.isLOD && o.update(camera));
      return placed.standing('greenhouse');
    };
    expect(look(20)).toBe(true);
    expect(look(GONE_SET + 80)).toBe(false);
    // (a model never fetched is not standing: its far shape stays)
    expect(placed.standing('boathouse')).toBe(false);
    placed.dispose();
  });
});

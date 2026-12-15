import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CREWS } from './crews';
import { buildModules } from './modules';

const SHIPS = CREWS.map((c) => c.id);
const meshes = (g) => {
  let n = 0;
  g.traverse((o) => (n += o.isMesh ? 1 : 0));
  return n;
};
const holder = (m, name) => m.group.children.find((c) => c.name === name) ?? null;

describe('the tiers that show on the hull', () => {
  it('are nothing at all as the ship comes', () => {
    for (const kind of SHIPS) {
      const m = buildModules(kind);
      expect(meshes(m.group)).toBe(0);
      m.dispose();
    }
  });

  it('wears nothing for a tier under Mk III', () => {
    for (const kind of SHIPS) {
      const m = buildModules(kind, { tiers: { hold: 2, scanner: 2 } });
      expect(meshes(m.group)).toBe(0);
      m.dispose();
    }
  });

  it('wears cargo pods from the hold’s Mk III and a dish from the scanner’s, on every ship', () => {
    for (const kind of SHIPS) {
      const m = buildModules(kind, { tiers: { hold: 3, scanner: 3 } });
      expect(meshes(holder(m, 'cargo')), kind).toBe(2);
      expect(meshes(holder(m, 'scanner')), kind).toBe(2);
      m.dispose();
    }
  });

  it('grows them at Mk V, and turns the dish as it flies', () => {
    const size = (tier) => {
      const m = buildModules('falcon', { tiers: { hold: tier, scanner: tier } });
      const g = holder(m, 'cargo').children[0].geometry;
      g.computeBoundingBox();
      const dish = holder(m, 'scanner').children[1];
      const before = dish.rotation.y;
      m.update(0.5);
      const turned = dish.rotation.y !== before;
      m.dispose();
      return { len: g.boundingBox.max.z - g.boundingBox.min.z, turned };
    };
    expect(size(5).len).toBeCloseTo(size(3).len * 1.4, 5);
    expect(size(3).turned).toBe(true);
  });

  it('settles every one on the hull it’s given, the same each time', () => {
    for (const kind of SHIPS) {
      // (a block of a hull round the middle, wider than any station, to settle on)
      const hull = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.24), new THREE.MeshBasicMaterial());
      const ship = new THREE.Group();
      ship.add(hull);
      const a = buildModules(kind, { tiers: { hold: 5, scanner: 5 } });
      ship.add(a.group);
      const before = a.group.children.map((h) => h.position.toArray());
      a.seat(hull);
      const after = a.group.children.map((h) => h.position.toArray());
      a.seat(hull); // (again: from where it was built, so nothing moves twice)
      expect(a.group.children.map((h) => h.position.toArray())).toEqual(after);
      expect(after).not.toEqual(before);
      a.dispose();
    }
  });

  it('swings a pod just bought into place', () => {
    const m = buildModules('xwing', { tiers: { hold: 3 }, fresh: ['cargo'] });
    expect(m.easing).toBe(true);
    m.update(1);
    expect(m.easing).toBe(false);
    expect(holder(m, 'cargo').scale.x).toBeCloseTo(1, 5);
    m.dispose();
  });
});

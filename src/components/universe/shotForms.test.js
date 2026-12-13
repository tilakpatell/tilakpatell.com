import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createGuns } from '../../lib/combat/flight/guns';
import { boltGeometry } from '../../lib/three/bolts';
import { BOLT_FORMS, shotLook } from './shotLooks';
import { FORM_PARTS, createShots, formGeometry } from './shotForms';

const point = () => new THREE.Vector3();
const LINE = { life: 0.5, punch: 1, damage: 1, scale: 1 };

describe('the bolt forms', () => {
  it('draws every form shotLooks.js names', () => {
    expect(Object.keys(FORM_PARTS).sort()).toEqual([...BOLT_FORMS].sort());
  });
  it('each is one geometry, its core first (material 1) and its glow after (material 0), lit in its vertex colours', () => {
    for (const form of BOLT_FORMS) {
      const g = formGeometry(form);
      expect(g.groups.map((x) => x.materialIndex), form).toEqual([1, 0]);
      expect(g.groups[0].start).toBe(0);
      expect(g.groups[1].start + g.groups[1].count).toBe(g.index.count);
      expect(g.attributes.color.count).toBe(g.attributes.position.count);
      expect(formGeometry(form)).toBe(g); // (made once)
    }
  });
  it('the laser is lib/three/bolts.js’s bolt, as the ships fired before', () => {
    expect(formGeometry('laser').index.count).toBe(boltGeometry(0.011, 0.8).index.count);
  });
  it('a tracer’s streak cools toward its tail, and its head is at the front (−z)', () => {
    const g = formGeometry('tracer');
    const box = new THREE.Box3().setFromBufferAttribute(g.attributes.position);
    expect(box.min.z).toBeLessThan(-0.2);
    const pos = g.attributes.position;
    const col = g.attributes.color;
    let front = 0;
    let back = 1;
    for (let i = g.groups[1].start; i < g.index.count; i++) {
      const v = g.index.getX(i);
      if (pos.getZ(v) < -0.15) front = Math.max(front, col.getX(v));
      if (pos.getZ(v) > 0.15) back = Math.min(back, col.getX(v));
    }
    expect(front).toBeGreaterThan(back * 3);
  });
  it('the quad lasers are a pair side by side', () => {
    const box = new THREE.Box3().setFromBufferAttribute(formGeometry('quad').attributes.position);
    expect(box.max.x - box.min.x).toBeGreaterThan(0.06);
  });
});

describe('createShots', () => {
  it('dresses each shot as its look as it’s fired, and keeps one pair of materials a colour', () => {
    const parent = new THREE.Group();
    const guns = createGuns({ count: 3, point });
    const shots = createShots(parent, guns);
    expect(shots.meshes).toHaveLength(3);
    expect(parent.children).toHaveLength(3);
    guns.fire(point(), [[0, 0, -1]], 10, { ...LINE, look: shotLook('falcon', 'blaster') });
    guns.fire(point(), [[0, 0, -1]], 10, { ...LINE, look: shotLook('rv', 'spread') });
    guns.fire(point(), [[1, 0, 0]], 10, LINE); // (no look: the plain laser)
    shots.show();
    const [a, b, c] = shots.meshes;
    expect([a.visible, b.visible, c.visible]).toEqual([true, true, true]);
    expect(a.geometry).toBe(formGeometry('quad'));
    expect(b.geometry).toBe(formGeometry('pellet'));
    expect(c.geometry).toBe(formGeometry('laser'));
    expect(a.material).toBe(c.material); // (the Falcon's red is the plain red)
    expect(a.material).not.toBe(b.material);
    expect(c.rotation.y).toBeCloseTo(-Math.PI / 2, 6);
    expect(guns.bolts.every((x) => !x.fresh)).toBe(true);
    shots.dispose();
    expect(parent.children).toHaveLength(0);
  });
  it('a flak shell bursts where its flight ran out; one that hit doesn’t, nor a bolt that doesn’t burst', () => {
    const burst = vi.fn();
    const guns = createGuns({ count: 3, point });
    const shots = createShots(new THREE.Group(), guns, { burst });
    const flak = shotLook('falcon', 'spread');
    guns.fire(point(), [[0, 0, -1]], 10, { ...LINE, look: flak });
    guns.fire(point(), [[0, 0, 1]], 10, { ...LINE, look: flak });
    guns.fire(point(), [[0, 1, 0]], 10, { ...LINE, look: shotLook('xwing', 'blaster') });
    shots.show();
    guns.step(0.1, [(from, to, shot) => shot === guns.bolts[1]]); // (the second one hits)
    shots.show();
    expect(burst).not.toHaveBeenCalled();
    guns.step(1, []);
    shots.show();
    expect(burst).toHaveBeenCalledTimes(1);
    expect(burst.mock.calls[0][1]).toBe(flak);
    expect(burst.mock.calls[0][0].z).toBeCloseTo(-1, 6);
    shots.show();
    expect(burst).toHaveBeenCalledTimes(1);
  });
  it('an ion bolt rolls a frame at a time, so its arcs crackle; a laser holds still', () => {
    const guns = createGuns({ count: 2, point });
    const shots = createShots(new THREE.Group(), guns);
    guns.fire(point(), [[0, 0, -1]], 10, { ...LINE, look: shotLook('xwing', 'spread') });
    guns.fire(point(), [[0, 0, -1]], 10, { ...LINE, look: shotLook('xwing', 'blaster') });
    shots.show();
    const was = shots.meshes.map((m) => m.rotation.z);
    shots.show();
    expect(shots.meshes[0].rotation.z).not.toBe(was[0]);
    expect(shots.meshes[1].rotation.z).toBe(was[1]);
  });
});

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { TIFFIN } from './plan';
import { createWalled, inBuilding, seesOut } from './walled';

// a camera at eye height in the hall, looking along `yaw` (0 down +x, toward the kitchen)
const eye = (x, z, yaw) => {
  const c = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 500);
  c.position.set(x, TIFFIN.floor + 1.6, z);
  c.lookAt(x + Math.cos(yaw) * 5, TIFFIN.floor + 1.5, z + Math.sin(yaw) * 5);
  return c;
};
const box = (x, z, light = false) => {
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
  g.add(mesh);
  if (light) g.add(new THREE.PointLight());
  g.position.set(x, 0.5, z);
  g.updateMatrixWorld(true);
  return g;
};

describe('walled in, in the Tiffin House', () => {
  it('knows the building from the court', () => {
    expect(inBuilding(new THREE.Vector3(28.5, 1.7, 78))).toBe(true);
    expect(inBuilding(new THREE.Vector3(36, 1.7, 75))).toBe(true); // (the kitchen)
    expect(inBuilding(new THREE.Vector3(20, 1.7, 78))).toBe(false);
    expect(inBuilding(new THREE.Vector3(28.5, 6, 78))).toBe(false); // (over the roof)
  });

  it('sees out of the front looking toward it, not toward the kitchen', () => {
    expect(seesOut(eye(28.5, 78, Math.PI))).toBe(true);
    expect(seesOut(eye(28.5, 78, 0))).toBe(false);
    // (along the hall, the windows at its far end come into the side of the view)
    expect(seesOut(eye(30, 78, Math.PI / 2 + 0.7))).toBe(true);
  });

  it('stands a camera close inside the front without counting it as seeing out behind it', () => {
    expect(seesOut(eye(25.2, 77, 0))).toBe(false);
    // (the party's own camera there: high, pitched down at the walker, as measured in the hall)
    const c = new THREE.PerspectiveCamera(55.8, 1.6, 0.1, 500);
    c.position.set(25.15, 3.38, 76.95);
    c.lookAt(25.15 + 0.96, 3.38 - 0.25, 76.95 - 0.09);
    expect(seesOut(c)).toBe(false);
  });

  it('puts away what’s outside the lot while walled in, keeps the house, its lights and itself', () => {
    const scene = new THREE.Scene();
    const crowd = box(0, 0);
    crowd.name = 'crowd';
    const lamp = box(5, 5, true);
    lamp.name = 'folk-band';
    const other = box(-5, -5); // (outside, but not one of the party's own: its bounds may not say where it's drawn)
    const near = box(30, 78); // (in the lot: the house, its people, you)
    const house = box(-10, -10);
    house.name = 'tiffin-house';
    scene.add(crowd, lamp, near, house, other);
    near.name = 'elephants';
    const walled = createWalled({ scene, keep: (o) => o.name.startsWith('tiffin') });
    expect(walled.update(eye(28.5, 78, 0))).toBe(true);
    expect([crowd.visible, lamp.visible, near.visible, house.visible, other.visible]).toEqual([false, true, true, true, true]);
    // (turned to the doors: all back)
    expect(walled.update(eye(28.5, 78, Math.PI))).toBe(false);
    expect(crowd.visible).toBe(true);
    // (and off, at a station: back, the station's own putting-away takes over)
    walled.update(eye(28.5, 78, 0));
    walled.update(eye(28.5, 78, 0), false);
    expect(crowd.visible).toBe(true);
    // (and outside: nothing put away)
    expect(walled.update(eye(15, 78, 0))).toBe(false);
    walled.update(eye(28.5, 78, 0));
    walled.dispose();
    expect(crowd.visible).toBe(true);
  });

  it('leaves alone what was hidden already', () => {
    const scene = new THREE.Scene();
    const hidden = box(0, 0);
    hidden.name = 'crowd';
    hidden.visible = false;
    scene.add(hidden);
    const walled = createWalled({ scene });
    walled.update(eye(28.5, 78, 0));
    walled.dispose();
    expect(hidden.visible).toBe(false);
  });
});

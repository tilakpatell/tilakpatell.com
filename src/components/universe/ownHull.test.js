import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createOwnHull } from './ownHull';

// a ship: a group turned and moved, its pivot banked, a flat wing 2 across under it
function ship() {
  const group = new THREE.Group();
  const pivot = new THREE.Group();
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2, 0.1, 1), new THREE.MeshBasicMaterial());
  pivot.add(wing);
  group.add(pivot);
  return { group, pivot, wing };
}
const now = (fn) => fn();

describe('where a shot at you lands on your own ship', () => {
  it('has no answer until its hull is made, in spare time, then puts the hit on the plating nearest the bolt', () => {
    const queue = [];
    const own = createOwnHull({ idle: (fn) => queue.push(fn) });
    const m = ship();
    expect(own.landed(m, new THREE.Vector3(0.8, 1, 0))).toBeNull();
    expect(queue).toHaveLength(1);
    expect(own.landed(m, new THREE.Vector3(0.8, 1, 0))).toBeNull(); // (asked once)
    expect(queue).toHaveLength(1);
    queue.shift()();
    const on = own.landed(m, new THREE.Vector3(0.8, 1, 0));
    expect(on.local.toArray()).toEqual([expect.closeTo(0.8, 4), expect.closeTo(0.05, 4), expect.closeTo(0, 4)]);
    expect(on.normal.y).toBeCloseTo(1, 5);
    expect(on.size).toBeGreaterThan(1);
  });

  it('rides the ship: turned, moved and banked, the hit is on the wing where it is drawn', () => {
    const own = createOwnHull({ idle: now });
    const m = ship();
    m.group.position.set(100, 20, -50);
    m.group.rotation.y = Math.PI / 2; // (its +x wing now points along −z)
    m.pivot.rotation.z = Math.PI / 2; // (banked on its side: the +x wing points up)
    own.landed(m, new THREE.Vector3()); // (asks)
    // a bolt beside the raised wingtip, off its top face (which now faces −x of the pivot’s parent)
    const tip = m.pivot.localToWorld(new THREE.Vector3(0.9, 0.05, 0));
    const from = m.pivot.localToWorld(new THREE.Vector3(0.9, 0.6, 0));
    const on = own.landed(m, from);
    expect(on.point.distanceTo(tip)).toBeLessThan(1e-4);
    expect(on.facing.distanceTo(from.clone().sub(tip).normalize())).toBeLessThan(1e-4);
    expect(on.point.y).toBeCloseTo(20.9, 4); // (up the raised wing)
  });

  it('is made again when what is drawn under the pivot changes (the stand-in swapped for the ship)', () => {
    const queue = [];
    const own = createOwnHull({ idle: (fn) => queue.push(fn) });
    const m = ship();
    own.landed(m, new THREE.Vector3());
    queue.shift()();
    expect(own.landed(m, new THREE.Vector3(0, 3, 0)).local.y).toBeCloseTo(0.05, 4);
    // a tall fin mounted over it
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2, 0.5), new THREE.MeshBasicMaterial());
    m.pivot.add(fin);
    expect(own.landed(m, new THREE.Vector3(0, 3, 0))).toBeNull();
    queue.shift()();
    expect(own.landed(m, new THREE.Vector3(0, 3, 0)).local.y).toBeCloseTo(1, 4);
  });

  it('keeps its hull when a mark is laid on the plating (not hull: userData.noHull)', () => {
    const queue = [];
    const own = createOwnHull({ idle: (fn) => queue.push(fn) });
    const m = ship();
    own.landed(m, new THREE.Vector3());
    queue.shift()();
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
    mark.userData.noHull = true;
    m.pivot.add(mark);
    expect(own.landed(m, new THREE.Vector3(0, 3, 0))).not.toBeNull();
    expect(queue).toHaveLength(0);
  });

  it('leaves glows out, answers nothing for a ship with nothing solid, and nothing once disposed', () => {
    const own = createOwnHull({ idle: now });
    const bare = { pivot: new THREE.Group() };
    bare.pivot.add(new THREE.Mesh(new THREE.SphereGeometry(5), new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending })));
    own.landed(bare, new THREE.Vector3());
    expect(own.landed(bare, new THREE.Vector3())).toBeNull();
    expect(own.landed(null, new THREE.Vector3())).toBeNull();
    const m = ship();
    own.dispose();
    expect(own.landed(m, new THREE.Vector3())).toBeNull();
  });
});

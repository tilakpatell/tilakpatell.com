import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createPilots } from './pilots';
import { STOCK_LOADOUT } from '../outfit';
import { HUNTER_KINDS } from '../hunterRules';

// every pilot's ship a flat wing, 0.4 wide and 0.3 long (shipModels' are painted on a canvas, which Node has none of)
const wingShip = () => {
  const group = new THREE.Group();
  const pivot = new THREE.Group();
  pivot.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.02, 0.3), new THREE.MeshStandardMaterial()));
  group.add(pivot);
  return { group, pivot, dispose() {}, paint() {}, outfit() {}, park() {}, dress() {}, mount: () => false, update() {}, setThrottle() {}, drive() {} };
};
vi.mock('../shipModels', () => ({ SHIP_MODELS: {}, buildShip: () => wingShip() }));
vi.mock('../../../lib/three/gltf', () => ({ gltfLoader: () => ({ loadAsync: () => Promise.reject(new Error('no network in a test')) }) }));

const fleet = () => ({ want() {}, loaded: () => false, make: (kind) => ({ kind, group: new THREE.Group(), size: new THREE.Vector3(1, 1, 1), fit: 1, update() {}, dispose() {} }) });
// one pilot, level, flying down −z at (0, 0, −5)
const snaps = () => [0, 100, 200, 300].map((at) => ({ at, x: 0, y: 0, z: -5 - at * 0.001, heading: 0, pitch: 0, bank: 0, speed: 1, vy: 0, hidden: false, safe: false, shield: 100 }));
const make = () => {
  const pilots = createPilots(new THREE.Group(), { fleet: fleet(), kinds: HUNTER_KINDS });
  const client = { peers: new Map([['ann', { id: 'ann', kind: 'xwing', name: 'ann', snaps: snaps(), ally: 'none', hitAt: -Infinity, loadout: STOCK_LOADOUT }]]), takeShots: () => [] };
  const frame = (now) => pilots.update(1 / 60, now, client, null);
  frame(150);
  frame(166);
  return { pilots, frame };
};
const settle = () => new Promise((r) => setTimeout(r, 30));
const V = (x, y, z) => new THREE.Vector3(x, y, z);

describe('another pilot’s ship, hit on its hull', () => {
  it('is the ball round its middle until its hull is made, and its own shape after', async () => {
    const { pilots, frame } = make();
    const at = pilots.at('ann');
    const over = (y) => pilots.hit(V(at.x - 2, at.y + y, at.z), V(at.x + 2, at.y + y, at.z), 1);
    // 0.2 over its back: inside the ball (0.22), well over a wing 0.02 thick
    expect(over(0.2)).toMatchObject({ id: 'ann' }); // (and its hull is asked for)
    await settle();
    frame(182);
    expect(over(0.2)).toBeNull();
    // down onto the wing: on its plating, facing up
    const p = pilots.at('ann');
    const h = pilots.hit(V(p.x + 0.15, p.y + 2, p.z), V(p.x + 0.15, p.y - 2, p.z), 1);
    expect(h).toMatchObject({ id: 'ann', size: 0.3 });
    expect(h.at.y).toBeCloseTo(p.y + 0.01, 3);
    expect(h.at.x).toBeCloseTo(p.x + 0.15, 3);
    expect(h.normal.y).toBeCloseTo(1, 3);
    // a hair off the wing's tip still lands on it (the guns are forgiving, in the ship's shape); well past it does not
    expect(pilots.hit(V(p.x + 0.28, p.y + 2, p.z), V(p.x + 0.28, p.y - 2, p.z), 1)).toMatchObject({ id: 'ann' });
    expect(pilots.hit(V(p.x + 0.45, p.y + 2, p.z), V(p.x + 0.45, p.y - 2, p.z), 1)).toBeNull();
    pilots.dispose();
  });
});

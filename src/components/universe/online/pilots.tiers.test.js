import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createPilots } from './pilots';

// the ships as plain groups that note what they're fitted with (shipModels'
// are painted on a canvas, which Node has none of), and no model ever fetched
const fitted = vi.hoisted(() => []);
vi.mock('../shipModels', () => ({
  SHIP_MODELS: {},
  buildShip: () => ({ group: new THREE.Group(), pivot: new THREE.Object3D(), dispose() {}, paint() {}, outfit: (loadout, tiers) => fitted.push(tiers), park() {}, dress() {}, mount: () => false, update() {}, setThrottle() {}, drive() {} }),
}));
vi.mock('../../../lib/three/gltf', () => ({ gltfLoader: () => ({ loadAsync: () => Promise.reject(new Error('no network in a test')) }) }));
import { HUNTER_KINDS } from '../hunterRules';
import { STOCK_LOADOUT } from '../outfit';

const fakeFleet = () => ({ want: vi.fn(), loaded: () => false, make: (kind) => ({ kind, group: new THREE.Group(), size: new THREE.Vector3(1, 1, 1), fit: 1, update() {}, dispose: vi.fn() }) });
const snaps = [0, 100].map((at) => ({ at, x: at * 0.006, y: 0, z: -5, heading: 0, pitch: 0, bank: 0, speed: 6, vy: 0, hidden: false, safe: false, shield: 100 }));
const peer = (tiers) => ({ id: 'ann', kind: 'rv', name: 'ann', snaps, ally: 'none', hitAt: -Infinity, loadout: STOCK_LOADOUT, tiers });
const fly = (pilots, p, t) => pilots.update(1 / 60, t, { peers: new Map([[p.id, p]]), takeShots: () => [] }, null);

describe('another pilot’s hull, as their tiers say', () => {
  it('wears their pods and dish, refitted only when the tiers it shows change', () => {
    fitted.length = 0;
    const pilots = createPilots(new THREE.Group(), { fleet: fakeFleet(), kinds: HUNTER_KINDS });
    const p = peer({ hold: 1, scanner: 1 });
    fly(pilots, p, 150);
    expect(fitted).toEqual([]); // (Mk I, as it came: nothing to fit)
    p.tiers = { hold: 4, scanner: 3 };
    fly(pilots, p, 166);
    expect(fitted).toEqual([{ hold: 4, scanner: 3 }]);
    p.tiers = { hold: 4, scanner: 3 }; // (a heartbeat's hello: the same again)
    fly(pilots, p, 182);
    expect(fitted).toHaveLength(1);
    pilots.dispose();
  });
});

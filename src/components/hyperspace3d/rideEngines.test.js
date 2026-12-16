import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createEngineBank } from '../../lib/three/engineBank';
import { taughtNozzles } from '../../lib/three/nozzleGlow';
import { LEVELS } from '../../lib/flight/engineKinds';
import { copyShip } from './shipCopy';
import { levelOf, rideShip } from './rideShip';

// a ship the page flies with its engines on the bank (an X-wing's: four bells at its stern)
function bankedShip() {
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 6), new THREE.MeshStandardMaterial({ color: '#888888' }));
  const model = new THREE.Group();
  model.add(hull);
  const nozzles = [-1, 1].map((sx) => ({ at: [sx * 0.5, 0, 3], aft: [0, 0, 1], r: 0.3, depth: 0.5 }));
  const bank = createEngineBank(model, { kind: 'xwing', nozzles });
  const pivot = new THREE.Group();
  pivot.add(model);
  pivot.scale.setScalar(0.05);
  return { pivot, object: pivot, bank, engines: nozzles.map((n) => n.at), kind: 'xwing' };
}

const sprites = (root) => {
  let n = 0;
  root.traverse((o) => (n += o.isSprite ? 1 : 0));
  return n;
};

const look = { engine: [0.7, 0.85, 1], pale: [0.8, 0.9, 1], core: [1, 1, 1] };

describe('the ride ship’s engines are the page’s', () => {
  for (const same of [false, true]) {
    it(`the copy (${same ? 'as the page draws it' : 'its classic twins'}) carries a bank of its own, the page’s untouched`, () => {
      const { pivot, bank } = bankedShip();
      const copy = copyShip(pivot, { same });
      expect(copy.bank).toBeTruthy();
      expect(copy.bank).not.toBe(bank);
      const mats = [];
      copy.root.traverse((o) => o.isMesh && mats.push(o.material));
      for (const m of mats) {
        const t = taughtNozzles(m);
        expect(t).toBeTruthy();
        expect(t.uniforms.uBankGlow).not.toBe(taughtNozzles(bank.driver.parent.children[0].material).uniforms.uBankGlow);
      }
      // every material drawn is one the copy fades
      for (const m of mats) expect(copy.materials.some(([c]) => c === m)).toBe(true);
      copy.bank.set(1);
      expect(bank.level).not.toBe(1);
      copy.dispose();
    });
  }

  it('draws no glow or plume of its own for an ion drive on the bank, in the tunnel and through a portal', () => {
    const ship = bankedShip();
    const tunnel = rideShip(ship, look);
    expect(tunnel.engines.bank).toBeTruthy();
    expect(sprites(tunnel.holder)).toBe(0);
    expect(tunnel.engines.materials).toHaveLength(0);
    tunnel.dispose();
    const cross = rideShip(ship, look, { crossing: { from: 'map', name: 'starwars', aspect: () => 1.6 } });
    expect(cross.engines.bank).toBeTruthy();
    expect(sprites(cross.holder)).toBe(0);
    cross.dispose();
  });

  it('sets the bank’s thrust from the ride’s push', () => {
    const ride = rideShip(bankedShip(), look);
    ride.update(100, 1, 1);
    expect(ride.engines.bank.level).toBeCloseTo(levelOf(0.25), 6);
    ride.dispose();
    expect(levelOf(0)).toBeCloseTo(LEVELS.idle, 6);
    expect(levelOf(0.2)).toBeCloseTo(LEVELS.cruise, 6);
    expect(levelOf(1)).toBeCloseTo(LEVELS.boost, 6);
  });

  it('keeps the ride’s own glow for a ship with no bank yet', () => {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 3), new THREE.MeshStandardMaterial());
    const ride = rideShip({ object: hull, engines: [[0, 0, 1.5]] }, look);
    expect(ride.engines.bank).toBeNull();
    expect(sprites(ride.holder)).toBe(1);
    ride.dispose();
  });
});

describe('the ride ship is never the stand-in', () => {
  it('rides as nothing while the page’s ship is veiled, its own model not yet on', () => {
    const ship = bankedShip();
    ship.pivot.visible = false;
    expect(rideShip(ship, look)).toBeNull();
    expect(rideShip(ship, look, { crossing: { from: 'map', name: 'starwars', aspect: () => 1.6 } })).toBeNull();
    ship.pivot.visible = true;
    const ride = rideShip(ship, look);
    expect(ride).toBeTruthy();
    ride.dispose();
  });
});

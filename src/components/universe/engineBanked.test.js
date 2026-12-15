import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LEVELS, kindOf, ENGINE_KINDS } from '../../lib/flight/engineKinds';
import { thrust } from '../../lib/flight/nozzle';
import { bankOf } from '../../lib/three/engineBank';
import { imperialNozzles, lightImperial } from '../../lib/three/imperial';
import { createEngines } from './engines';
import { buildShip } from './shipModels';

// A Star Destroyer as its file gives it, as far as its engines go: a hull, and a throat plate in each bell.
function destroyer() {
  const root = new THREE.Group();
  root.name = 'Imperial Star Destroyer';
  root.add(new THREE.Mesh(new THREE.BoxGeometry(970, 300, 1600), new THREE.MeshStandardMaterial({ name: 'Painted alloy' })));
  const core = new THREE.MeshStandardMaterial({ name: 'Engine core', emissive: new THREE.Color(0.93, 1, 1), emissiveMap: new THREE.Texture() });
  for (const n of imperialNozzles('destroyer')) {
    const plate = new THREE.Mesh(new THREE.CircleGeometry(n.r * 0.95, 16), core);
    plate.position.set(n.at[0], n.at[1], n.at[2] - n.r * 0.6);
    root.add(plate);
  }
  root.updateMatrixWorld(true);
  return { root, core };
}

describe('a ship whose engines are a bank: nothing else draws them', () => {
  it('has an engine kind with no plume and no trail, as every capital ship has', () => {
    expect(kindOf('destroyer')).toBe('ion');
    expect(ENGINE_KINDS.ion.plume).toBe(false);
    expect(ENGINE_KINDS.ion.trail).toBe(false);
  });

  it('takes no disc across its mouths and no flame, at any throttle, and its bank follows the thrust', () => {
    const { root } = destroyer();
    lightImperial('destroyer', root, { fill: false });
    const bank = bankOf(root);
    expect(bank.found.unmapped).toEqual([]);
    const scene = new THREE.Scene();
    scene.add(root);
    let t = 0;
    const engines = createEngines({ parent: scene, clock: () => t });
    const handle = engines.add('destroyer', root, { list: imperialNozzles('destroyer').map((n) => ({ at: n.at, r: n.r, colour: '#bfe4ff' })), aft: [0, 0, 1] });
    expect(handle.bank).toBe(bank);
    expect(handle.flame).toBe(false);
    const camera = new THREE.PerspectiveCamera();
    for (const [throttle, boost] of [[0, 0], [1, 0], [1, 1]]) {
      engines.set(handle, { throttle, boost });
      for (let i = 0; i < 600; i++) {
        t += 1 / 30;
        engines.update(t, camera, 720);
      }
      expect(engines.mesh.count, `discs at ${throttle}, ${boost}`).toBe(0);
      expect(engines.flames.count, `flames at ${throttle}, ${boost}`).toBe(0);
      expect(bank.level).toBeCloseTo(thrust(throttle, boost), 3);
    }
    expect(bank.level).toBeCloseTo(LEVELS.boost, 3);
    // its engines out (a ship not shown, or with no power): the bank is told so
    engines.set(handle, { power: 0 });
    t += 1 / 30;
    engines.update(t, camera, 720);
    expect(bank.level).toBe(0);
    engines.dispose();
  });

  it('still draws a ship with no bank as before: a glow a nozzle', () => {
    const scene = new THREE.Scene();
    const ship = new THREE.Group();
    scene.add(ship);
    const engines = createEngines({ parent: scene, clock: () => 0 });
    const handle = engines.add('corvette', ship, { size: { x: 0.3, y: 0.2, z: 1 } });
    expect(handle.bank).toBeNull();
    engines.update(0, new THREE.PerspectiveCamera(), 720);
    expect(engines.mesh.count).toBe(handle.list.length);
    engines.dispose();
  });

  it('puts out the stand-in’s flat discs when the model you fly is mounted: its bells glow on their own faces', () => {
    const { root, core } = destroyer();
    const ship = buildShip('destroyer', {});
    const discs = [];
    ship.group.traverse((o) => o.isMesh && o.material?.isMeshBasicMaterial && discs.push(o));
    expect(discs.length).toBeGreaterThan(0);
    expect(ship.mount(root)).toBe(true);
    ship.setThrottle(1);
    for (const d of discs) expect(d.visible, 'a stand-in disc').toBe(false);
    // and the model's engine layer is the bank's to light: the throttle no longer drives it to white
    expect(core.userData.engineLayer).toBe(true);
    expect(core.emissive.getHex()).toBe(0);
    expect(bankOf(ship.group)?.nozzles).toHaveLength(7);
    // no light object and no sprite anywhere on the ship
    ship.group.traverse((o) => {
      expect(o.isLight ?? false).toBe(false);
      expect(o.isSprite ?? false).toBe(false);
    });
  });
});

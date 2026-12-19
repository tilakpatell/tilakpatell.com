import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { LEVELS, kindOf, ENGINE_KINDS, blackbody, temperatureAt } from '../../lib/flight/engineKinds';
import { thrust } from '../../lib/flight/nozzle';
import { bankOf, createEngineBank } from '../../lib/three/engineBank';
import { imperialNozzles, lightImperial } from '../../lib/three/imperial';
import { createEngines } from './engines';
import { createShipExhaust } from './shipExhaust';
import { buildShip } from './shipModels';
import { HERO_NOZZLES } from './shipModelsCore';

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
    // (its own colour and map stay as the file made them, and the bank burns in that colour)
    expect(core.emissive.r).toBeCloseTo(0.93);
    expect(core.emissiveMap).not.toBeNull();
    expect(bankOf(ship.group)?.authored?.[0]).toBeCloseTo(0.93);
    expect(bankOf(ship.group)?.nozzles).toHaveLength(7);
    // no light object and no sprite anywhere on the ship
    ship.group.traverse((o) => {
      expect(o.isLight ?? false).toBe(false);
      expect(o.isSprite ?? false).toBe(false);
    });
  });

  // (the X-wing's stand-in paints its skin on a canvas: one that draws nothing stands in here)
  class Blank {
    constructor(width, height) {
      Object.assign(this, { width, height });
    }
    getContext() {
      const gradient = { addColorStop() {} };
      return new Proxy({}, {
        get: (_, k) => (k === 'canvas' ? this : /Gradient$/.test(String(k)) ? () => gradient : /ImageData$/.test(String(k)) ? (a, b, w, h) => ({ data: new Uint8ClampedArray((w ?? a) * (h ?? b) * 4), width: w ?? a, height: h ?? b }) : k === 'measureText' ? () => ({ width: 0 }) : () => {}),
        set: () => true,
      });
    }
  }

  it('puts the X-wing you fly on the bank: its cans’ own faces glow in the model’s own colour, and no wake is left', () => {
    // the file's engines, as far as they go: the inside of each can, and a disc laid across its mouth
    const root = new THREE.Group();
    const layer = new THREE.MeshStandardMaterial({ name: 'xwingEngineGlow', emissive: new THREE.Color(1, 0.45, 0.5) });
    const card = new THREE.MeshStandardMaterial({ name: 'xwingEngineGlowTrans', emissive: new THREE.Color(1, 0.4, 0.6), transparent: true });
    root.add(new THREE.Mesh(new THREE.BoxGeometry(10.98, 2.1, 12.2), new THREE.MeshStandardMaterial({ name: 'xwing_fuselage' })));
    const cards = [];
    for (const n of HERO_NOZZLES.xwing) {
      const throat = new THREE.Mesh(new THREE.CircleGeometry(0.11, 12), layer);
      throat.position.set(n.at[0], n.at[1], 5.12);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.164, 12), card);
      disc.position.set(n.at[0], n.at[1], 5.517);
      root.add(throat, disc);
      cards.push(disc);
    }
    root.updateMatrixWorld(true);
    vi.stubGlobal('OffscreenCanvas', Blank);
    const ship = buildShip('xwing', {});
    vi.unstubAllGlobals();
    expect(ship.mount(root)).toBe(true);
    ship.setThrottle(1);
    const bank = bankOf(ship.group);
    expect(bank.nozzles).toHaveLength(4);
    expect(bank.lights()).toHaveLength(4);
    expect(bank.found.unmapped).toEqual([]);
    // the owner's own parts stay as his file made them: the part across each mouth is still drawn, in its own
    // colour, and follows the thrust between a rest ember and 1.8; what went is the layer at 3.3 times white
    // (on its wing now: the X-wing's wings hang on pivots of their own, lib/three/foilRig.js, the faces the file's)
    const drawn = [];
    ship.group.traverse((o) => o.isMesh && o.visible && o.geometry.index?.count && drawn.push(o.geometry.attributes.position));
    for (const d of cards) expect(drawn).toContain(d.geometry.attributes.position);
    expect(card.emissiveIntensity).toBeGreaterThan(0.15);
    expect(card.emissiveIntensity).toBeLessThan(1.8);
    expect(card.emissive.r).toBeCloseTo(1);
    expect(layer.userData.engineLayer).toBe(true);
    expect(layer.emissive.g).toBeCloseTo(0.45);
    // and the engines burn in the model's own colour
    expect(bank.authored[1]).toBeCloseTo(0.4, 1);
    // and nothing is left behind it: no disc, no flame, no wake
    const scene = new THREE.Scene();
    scene.add(ship.group);
    const engines = createEngines({ parent: scene, clock: () => 0 });
    const exhaust = createShipExhaust({ parent: scene, engines });
    exhaust.mount('xwing', ship);
    exhaust.mounted(undefined);
    exhaust.set(1, 1, 1);
    exhaust.update(1 / 30, 0, new THREE.PerspectiveCamera());
    engines.update(0, new THREE.PerspectiveCamera(), 720);
    expect(engines.mesh.count).toBe(0);
    expect(engines.flames.count).toBe(0);
    expect(exhaust.meshes).toHaveLength(0);
    expect(exhaust.plume.mouths).toHaveLength(0);
    expect(bank.level).toBeGreaterThan(0);
    exhaust.dispose();
    engines.dispose();
  });
  it('finds a bank made after its handle (a model that loads late, the RV’s), and burns a rocket at its gas’s temperature', () => {
    const scene = new THREE.Scene();
    const pivot = new THREE.Group();
    scene.add(pivot);
    let t = 0;
    const engines = createEngines({ parent: scene, clock: () => t });
    const list = HERO_NOZZLES.rv.map((n) => ({ at: n.at, r: n.r, colour: '#ffb060' }));
    const handle = engines.add('rv', pivot, { list, aft: [-1, 0, 0] });
    expect(handle.bank).toBeNull();
    // the model arrives: a pod's works in each nozzle, and the bank on it
    const root = new THREE.Group();
    const works = new THREE.MeshStandardMaterial({ name: 'RV_pod' });
    for (const n of HERO_NOZZLES.rv) {
      const plate = new THREE.Mesh(new THREE.CircleGeometry(n.r * 0.9, 12), works);
      plate.rotation.y = Math.PI / 2;
      plate.position.set(n.at[0] + n.r * 0.5, n.at[1], n.at[2]);
      root.add(plate);
    }
    root.updateMatrixWorld(true);
    const bank = createEngineBank(root, { kind: 'rv', nozzles: HERO_NOZZLES.rv });
    pivot.add(root);
    engines.set(handle, { throttle: 1, boost: 1 });
    const camera = new THREE.PerspectiveCamera();
    for (let i = 0; i < 300; i++) {
      t += 1 / 30;
      engines.update(t, camera, 720);
    }
    expect(handle.bank).toBe(bank);
    expect(bank.level).toBeCloseTo(LEVELS.boost, 3);
    // a rocket has a plume, so its flame stays; no disc across its mouths
    expect(handle.flame).toBe(true);
    expect(engines.mesh.count).toBe(2);
    expect(engines.flames.count).toBe(2);
    // the flame's colour is a blackbody's at the boost's temperature, not the painted orange
    const c = new THREE.Color();
    engines.flames.getColorAt(0, c);
    const [r, g, b] = blackbody(temperatureAt('rocket', LEVELS.boost));
    expect(c.g / c.r).toBeCloseTo(g / r, 3);
    expect(c.b / c.r).toBeCloseTo(b / r, 3);
    engines.dispose();
  });
});

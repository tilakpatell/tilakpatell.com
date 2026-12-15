import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { bankOf } from '../../lib/three/engineBank';
import { imperialHull } from '../../lib/three/imperial';
import { crossingBolts } from './crossingBolts';
import { TRAFFIC_METAL, TRAFFIC_MODELS, crossingTraffic, warmCrossing } from './crossingTraffic';
import { TRAFFIC, kindsOf, placeOf, trafficAt } from './crossing';

// a stand-in model: a hull 2 long down z, off its middle
function model(colour = '#888888') {
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1, 0.4, 2), new THREE.MeshStandardMaterial({ color: colour, metalness: 1 }));
  hull.name = 'Test hull';
  hull.position.set(3, 0, 0);
  const scene = new THREE.Group();
  scene.add(hull);
  return scene;
}
const all = (look) => new Map(kindsOf(look).map((k) => [k, model()]));
const meshes = (root) => {
  const out = [];
  root.traverse((o) => o.isMesh && out.push(o));
  return out;
};

describe('the traffic’s models', () => {
  it('has a file for every kind any crossing flies', () => {
    for (const look of Object.keys(TRAFFIC)) for (const kind of kindsOf(look)) expect(TRAFFIC_MODELS[kind]?.url).toMatch(/\.glb$/);
  });

  it('are warmed once each, and a file that won’t come leaves the rest', async () => {
    const load = vi.fn((url) => (url.includes('cr90') ? Promise.reject(new Error('gone')) : Promise.resolve({ scene: model() })));
    await warmCrossing('gate', load);
    await warmCrossing('gate', load);
    const urls = load.mock.calls.map(([u]) => u);
    // (the destroyer and the X-wing once: kept; the corvette asked again, having failed)
    for (const kind of ['destroyer', 'interceptor']) expect(TRAFFIC_MODELS[kind]).toEqual(imperialHull(kind, 'ultra'));
    for (const kind of ['destroyer', 'tie']) expect(urls.filter((u) => u === imperialHull(kind, 'ultra').url)).toHaveLength(1);
    // A two-unit hull in the test file has its middle on x = 3.
    // The copies flying at the camera should be centred and one long.
    const attackers = crossingBolts('gate');
    const fighter = meshes(attackers.holder).find((o) => o.name === 'Test hull');
    expect(fighter.parent.scale.z).toBeCloseTo(0.5);
    expect(fighter.parent.position.x).toBeCloseTo(-1.5);
    attackers.dispose();
    expect(urls.filter((u) => u.includes('xwing'))).toHaveLength(1);
    expect(urls.filter((u) => u.includes('cr90'))).toHaveLength(2);
  });
});

describe('the traffic coming out of the portal', () => {
  it('flies none for a look without any, or with no model come', () => {
    expect(crossingTraffic('hyper', all('gate'))).toBeNull();
    expect(crossingTraffic('gate', new Map())).toBeNull();
  });

  it('fits a hull before lighting its drives, and frees the exhaust with the crossing', () => {
    const source = model();
    source.name = 'Imperial_II';
    const t = crossingTraffic('gate', new Map([['destroyer', source]]));
    const [hull, light] = meshes(t.holder);
    expect(hull.parent.scale.z).toBe(TRAFFIC.gate.ships[0].len / 2);
    expect(light.userData.imperialExhaust).toBe(true);
    expect(light.material.opacity).toBe(0);
    // (a Star Destroyer's engines are a bank on its own hull, lib/three/engineBank.js: the bank's driver is their
    // part of the ship, with no picture of its own; the glow is in the hull's materials and fades with them)
    expect(bankOf(t.holder)?.nozzles).toHaveLength(7);
    expect(light.material.map).toBeNull();
    const dispose = vi.spyOn(light.geometry, 'dispose');
    t.update(1, 0);
    expect(light.material.userData.rideFade).toBeGreaterThan(0);
    t.dispose();
    expect(dispose).toHaveBeenCalledOnce();
    expect(meshes(source)).toHaveLength(1);
  });

  it('flies only the kinds that had come by its start', () => {
    const t = crossingTraffic('gate', new Map([['destroyer', model()]]));
    expect(t.holder.children).toHaveLength(TRAFFIC.gate.ships.filter((s) => s.kind === 'destroyer').length);
    t.dispose();
  });

  it('copies each ship, its length the plan’s and its middle on its lane, its nose to the camera', () => {
    const source = model();
    const t = crossingTraffic('gate', new Map([['destroyer', source]]));
    const ship = TRAFFIC.gate.ships.find((s) => s.kind === 'destroyer');
    const holder = t.holder.children[0];
    holder.position.set(0, 0, 0);
    holder.rotation.set(0, 0, 0);
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(holder);
    expect(box.getSize(new THREE.Vector3()).z).toBeCloseTo(ship.len, 4);
    expect(box.getCenter(new THREE.Vector3()).length()).toBeLessThan(1e-4);
    expect(holder.children[0].rotation.y).toBeCloseTo(TRAFFIC_MODELS.destroyer.nose, 6);
    // (its own materials: the model’s untouched; its metal kept to where its underside still takes the light)
    expect(meshes(holder)[0].material).not.toBe(meshes(source)[0].material);
    expect(meshes(holder)[0].material.metalness).toBeLessThanOrEqual(TRAFFIC_METAL);
    expect(meshes(source)[0].material.metalness).toBe(1);
    t.dispose();
  });

  it('is unseen till its first update, then only what’s on its way shows, where crossing.js puts it', () => {
    const t = crossingTraffic('gate', all('gate'));
    for (const m of meshes(t.holder)) expect(m.material.opacity).toBe(0);
    const s = 2.2;
    t.update(s, 0);
    const on = trafficAt('gate', s);
    expect(on.length).toBeGreaterThan(0);
    t.holder.children.forEach((h, i) => {
      const e = on.find((x) => x.i === i);
      expect(h.visible).toBe(Boolean(e && e.fade > 1e-3));
      if (e) expect(h.position.z).toBeCloseTo(placeOf(e.ship, e.u).z, 6);
    });
    t.dispose();
  });

  it('shows nothing before the inside, and is gone as the way out opens', () => {
    const t = crossingTraffic('rift', all('rift'));
    t.update(-1, 0);
    expect(t.holder.children.every((h) => !h.visible)).toBe(true);
    t.update(1.2, 0);
    expect(t.holder.children.some((h) => h.visible)).toBe(true);
    t.update(1.2, 0.5);
    expect(t.holder.children.every((h) => !h.visible)).toBe(true);
    t.dispose();
  });

  it('frees its copies, and nothing of the model’s', () => {
    const source = model();
    const kept = meshes(source)[0].material;
    const gone = vi.spyOn(kept, 'dispose');
    const t = crossingTraffic('rifthome', new Map([['saucer', source]]));
    const own = meshes(t.holder).map((m) => vi.spyOn(m.material, 'dispose'));
    t.dispose();
    for (const spy of own) expect(spy).toHaveBeenCalled();
    expect(gone).not.toHaveBeenCalled();
    expect(t.holder.parent).toBeNull();
  });
});

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { EVENT } from '../words';
import { createWorkPlay } from './playWork';
import { SHIFT } from './worksites';

function setup(prepare) {
  const group = new THREE.Group();
  const shared = new THREE.MeshBasicMaterial();
  const dispose = vi.fn();
  const fleet = { has: () => true, make: vi.fn(() => {
    const hull = new THREE.Group();
    hull.add(new THREE.Mesh(new THREE.BoxGeometry(), shared));
    return { group: hull, update: vi.fn(), fit: 1, dispose };
  }) };
  let clock = 1625;
  const note = vi.fn();
  const play = createWorkPlay({ group, fleet, prepare, note, spaceT: () => clock });
  const ctx = { side: { civil: ['hauler'] }, solids: [], zones: [] };
  const ship = { x: 60, y: 70, z: 400 };
  const step = (dt, visitor = ship) => { clock += dt; play.update(dt, clock, visitor); };
  return { group, shared, dispose, fleet, note, play, step, ctx, ship };
}

describe.each([['calibration', 'station'], ['salvage', 'derelict']])('%s at work', (kind, what) => {
  it('appears at its site, moves independently of the pilot, and only identifies on approach', () => {
    const r = setup();
    expect(r.play.start(kind, r.ship, r.ctx)).toBe(false);
    r.ctx.zones = [{ id: 'site', what, at: [0, 0, 0], reach: 38 }];
    expect(r.play.start(kind, { x: 0, y: 70, z: 0 }, r.ctx)).toBe(false);
    expect(r.play.start(kind, r.ship, r.ctx)).toBe(true);
    const rig = r.group.getObjectByName('worksite-' + kind);
    const [hull, target, link] = rig.children;
    expect(rig.visible).toBe(false);
    expect(r.play.solids).toEqual([]);
    const finish = [];
    for (let i = 0; i < 15; i++) { r.step(1); finish.push(hull.position.clone()); }
    expect(rig.visible).toBe(true);
    expect(r.note).not.toHaveBeenCalled();
    expect(finish[0].distanceTo(finish[14])).toBeGreaterThan(8);
    expect(link.scale.y).toBeCloseTo(hull.position.distanceTo(target.position));
    const { x, y, z } = hull.position;
    for (let i = 0; i < 18; i++) r.step(1, { x, y, z });
    expect(r.note.mock.calls).toEqual([[EVENT[kind]]]);
    expect(r.play.solids.map((o) => o.at)).toEqual([hull.position.toArray(), target.position.toArray()]);
    r.step(SHIFT);
    expect(r.play.count).toBe(0);
    expect(r.play.solids).toEqual([]);
    expect(r.group.children).toHaveLength(0);
    expect(r.play.start(kind, r.ship, r.ctx)).toBe(true);
    expect(r.fleet.make).toHaveBeenCalledTimes(1);
    expect(r.shared.opacity).toBe(1);
    expect(r.shared.transparent).toBe(false);
    r.play.dispose();
    expect(r.dispose).toHaveBeenCalledTimes(1);
    expect(r.group.children).toHaveLength(0);
  });
});

it('waits for the hull and the dressed work rig before showing either ship or equipment', async () => {
  let finish;
  const r = setup(() => new Promise((resolve) => { finish = resolve; }));
  r.ctx.zones = [{ id: 'station', what: 'station', at: [0, 0, 0], reach: 38 }];
  r.play.start('calibration', r.ship, r.ctx);
  const rig = r.group.children[0];
  const body = rig.children[0].children[0];
  body.userData.preparing = true;
  r.step(10);
  expect(rig.visible).toBe(false);
  delete body.userData.preparing;
  r.step(10);
  expect(rig.visible).toBe(false);
  finish();
  await Promise.resolve();
  r.step(0.1);
  expect(body.material.opacity).toBeLessThan(0.01);
  r.play.clear();
  expect(r.play.running()).toEqual([]);
  r.play.dispose();
});

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createDock } from './dockScene';
import { HULLS } from './hangarRun';
import { BERTH } from './home/station/projects/plan';

// The Projects station lands its ships in its own hangar (hangarRun.js): played through the dock with no
// renderer, so the station’s own scene is not built and only the dock’s part is held here.
const station = { id: 'projects', name: 'Projects', size: 'middle', seed: 7, type: 'home', family: 'own', home: 'projects', colour: '#6fd3ff' };
const yaw = 0.6;
const mouth = { at: [40, -20, 90], face: [Math.sin(yaw), 0, Math.cos(yaw)], r: 3.1, deck: 2.3, room: 7 };
const face = { PARTY: { falcon: [{ id: 'han', src: { built: 'han' } }] }, loadCrewFigure: async () => null, builtFigure: () => null };

function rig(speed = 0, kind = 'falcon', reduced = true) {
  const scene = new THREE.Scene();
  const map = new THREE.Group();
  scene.add(map);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.26)));
  const ship = { x: mouth.at[0] + mouth.face[0] * 14 + 2, y: mouth.at[1] + 1, z: mouth.at[2] + mouth.face[2] * 14, heading: 2, pitch: 0, bank: 0, speed };
  group.position.set(ship.x, ship.y, ship.z);
  map.add(group);
  const model = { group, update: () => {}, park: () => {} };
  const dock = createDock({ scene, map, load: async () => face, reduced, inside: { load: () => null, forget: () => {}, sky: false } });
  // (a frame as the scene steps it: the ship posed in the map’s units where the dock flies it)
  const tick = (dt = 1 / 30) => {
    if (dock.owns()) {
      const s = dock.shipStep(dt);
      if (s && dock.owns()) group.position.set(s.x, s.y, s.z);
    } else dock.frame(dt, {});
    return dock.view(dt);
  };
  return { scene, map, model, dock, ship, tick, kind };
}
// (a hull’s length as it stands, metres: its own box’s longest side, by the scale the world draws it at)
const lengthOf = (group) => {
  const mesh = group.children[0];
  mesh.geometry.computeBoundingBox();
  const size = mesh.geometry.boundingBox.getSize(new THREE.Vector3());
  return Math.max(size.x, size.z) * group.getWorldScale(new THREE.Vector3()).x;
};
// (the inside is built in its own time, not the dock's frames: waited for by the dock's own word that it is ready,
// the clock left still, as long as a loaded machine takes; a count of flushes raced it)
const ready = async (dock, ms = 30000) => {
  const end = Date.now() + ms;
  while (!dock.info()?.ready && Date.now() < end) await new Promise((r) => setTimeout(r, 5));
  expect(dock.info()?.ready).toBe(true);
};

describe('a landing in the Projects station’s own hangar', () => {
  it('holds the ship at the door’s field until the inside is ready, then draws the landing in the station’s space', async () => {
    const { scene, map, model, dock, ship, tick } = rig();
    expect(dock.start({ station, mouth, ship, model, kind: 'falcon' })).toBe(true);
    // (nothing is ready yet: it comes up to the field and waits short of it, on the map, where the stick still takes it back)
    for (let i = 0; i < 600; i++) tick();
    expect(dock.phase).toBe('runIn');
    expect(dock.info().field).toBe(false);
    expect(map.visible).toBe(true);
    expect(dock.indoors()).toBe(false);
    expect(dock.occlusion()).toBeNull(); // (space has no corners)
    const waiting = model.group.position.clone();
    for (let i = 0; i < 30; i++) tick();
    expect(model.group.position.distanceTo(waiting)).toBeLessThan(1e-6);
    // (the inside built: in it goes, the map hidden, the ship under the group that carries the map’s space)
    await ready(dock);
    let view = null;
    for (let i = 0; i < 400 && !dock.indoors(); i++) view = tick();
    expect(dock.info().field).toBe(true);
    expect(dock.indoors()).toBe(true);
    expect(dock.hides()).toBe(false);
    expect(map.visible).toBe(false);
    // (the hangar's contact shade, on this level too, the same numbers frame after frame)
    const shade = dock.occlusion();
    expect(shade.samples).toBeGreaterThan(0);
    expect(shade.share).toBeGreaterThan(0);
    expect(dock.occlusion()).toBe(shade);
    expect(model.group.parent).toBe(scene.getObjectByName('dock-flight'));
    view = tick();
    expect(view.map).toBeFalsy();
    // (the camera is in metres, about the hangar: no further than a few hundred from its door)
    expect(Math.hypot(view.pos[0], view.pos[2] - BERTH.door.z)).toBeLessThan(400);
    // (and it lands: inside at once, no doors and no lift, the ship left on pad 01 where it stopped)
    for (let i = 0; i < 2000 && dock.phase === 'runIn'; i++) tick();
    expect(dock.phase).toBe('inside');
    tick();
    const at = model.group.getWorldPosition(new THREE.Vector3());
    expect(at.x).toBeCloseTo(BERTH.pads[0].x, 1);
    expect(at.z).toBeCloseTo(BERTH.pads[0].z, 1);
    // (and its true size: the hull the map drew 0.26 long is the freighter’s 34.75 m here)
    expect(lengthOf(model.group)).toBeCloseTo(HULLS.falcon, 1);
    expect(dock.info().near).toBe(true);
  });

  it('launches from where it lay, in the station’s space, and gives the ship back to the map past the field', async () => {
    const { map, model, dock, ship, tick } = rig(12);
    dock.start({ station, mouth, ship, model, kind: 'falcon' });
    await ready(dock);
    for (let i = 0; i < 3000 && dock.phase === 'runIn'; i++) tick();
    expect(dock.phase).toBe('inside');
    tick();
    // (a crash: past the pad, toward the back wall, and askew)
    const at = model.group.getWorldPosition(new THREE.Vector3());
    expect(at.z).toBeLessThan(BERTH.pads[0].z - HULLS.falcon * 0.6);
    expect(at.z - HULLS.falcon / 2).toBeGreaterThan(BERTH.back);
    expect(dock.board()).toBe(true);
    tick();
    expect(dock.phase).toBe('launch');
    expect(dock.indoors()).toBe(true);
    expect(map.visible).toBe(false);
    let out = null;
    for (let i = 0; i < 3000 && dock.phase === 'launch'; i++) out = tick() ?? out;
    expect(out.map).toBeFalsy();
    expect(dock.phase).toBeNull();
    expect(map.visible).toBe(true);
    expect(model.group.parent).toBe(map);
    expect(model.group.scale.x).toBe(1);
  });

  it('lands, steps out, boards and lifts off in the station’s own space with no blink to black between', async () => {
    const { scene, model, dock, ship, tick } = rig(12, 'falcon', false);
    const blink = scene.getObjectByName('home-blink');
    dock.start({ station, mouth, ship, model, kind: 'falcon' });
    await ready(dock);
    // (the one blink: at the door’s field, from the map into the station’s space)
    for (let i = 0; i < 3000 && !dock.indoors(); i++) tick();
    for (let i = 0; i < 200 && blink.visible; i++) tick();
    expect(blink.visible).toBe(false);
    let dark = 0;
    for (let i = 0; i < 3000 && dock.phase === 'runIn'; i++) {
      tick();
      if (blink.visible) dark += 1;
    }
    expect(dock.phase).toBe('inside');
    tick();
    expect(dock.board()).toBe(true);
    for (let i = 0; i < 60; i++) {
      tick();
      if (blink.visible) dark += 1;
    }
    expect(dock.phase).toBe('launch');
    expect(dark).toBe(0);
  });

  it('stands a fighter its own size on a fighter’s pad, and holds a Star Destroyer off outside', async () => {
    const { model, dock, ship, tick } = rig(0, 'xwing');
    expect(dock.refuses(station, 'xwing')).toBeNull();
    expect(dock.start({ station, mouth, ship, model, kind: 'xwing' })).toBe(true);
    await ready(dock);
    for (let i = 0; i < 3000 && dock.phase === 'runIn'; i++) tick();
    expect(dock.phase).toBe('inside');
    tick();
    const at = model.group.getWorldPosition(new THREE.Vector3());
    const pad = BERTH.pads.find((p) => Math.hypot(p.x - at.x, p.z - at.z) < 0.5);
    expect(['02', '03']).toContain(pad?.id);
    expect(lengthOf(model.group)).toBeCloseTo(HULLS.xwing, 1);
    dock.abort();
    // (no pad holds 1,600 m: it does not come in, and the dock says why)
    const big = rig(0, 'destroyer');
    expect(big.dock.refuses(station, 'destroyer')).toMatch(/1600 m long/);
    expect(big.dock.start({ station, mouth, ship: big.ship, model: big.model, kind: 'destroyer' })).toBe(false);
    expect(big.dock.phase).toBeNull();
  });
});

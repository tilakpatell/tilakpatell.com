import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createDock } from './dockScene';

// (a home station's things want a page's canvas: a stand-in for them here, the rooms and the dock as they are)
vi.mock('./homeDress', async (real) => ({
  ...(await real()),
  createHomeDress: () => ({ root: new THREE.Group(), shows() {}, ready: Promise.resolve(), update() {}, dispose() {}, part: () => null }),
}));

const home = { id: 'experience', name: 'Experience', size: 'middle', seed: 7, type: 'home', home: 'experience', family: 'own', sells: [], colour: '#ff9a3c' };
const mouth = { at: [40, 3, -5], face: [1, 0, 0], r: 1.5 };
const ship = { x: 60, y: 3, z: -5, heading: Math.PI / 2, pitch: 0, bank: 0, speed: 0.5 };
const face = { PARTY: { falcon: [{ id: 'han', src: { built: 'han' } }] }, loadCrewFigure: async () => null, builtFigure: () => null };

function rig() {
  const scene = new THREE.Scene();
  const map = new THREE.Group();
  scene.add(map);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.26)));
  map.add(group);
  const model = { group, update: () => {}, park: () => {} };
  const dock = createDock({ scene, map, load: async () => face, reduced: true, inside: { load: () => null, forget: () => {}, sky: false } });
  return { map, model, dock };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('a home station’s bay, shut and let out', () => {
  it('films the bay shut on the ship before the lift, and its air let out before the launch', async () => {
    const { map, model, dock } = rig();
    expect(dock.start({ station: home, mouth, ship, model, kind: 'falcon', way: 'walk' })).toBe(true);
    await flush();
    for (let i = 0; i < 2000 && dock.phase === 'runIn'; i++) dock.shipStep(1 / 30);
    expect(dock.phase).toBe('seal');
    expect(dock.owns()).toBe(true); // (the ship still the dock's, held, the map drawn)
    expect(map.visible).toBe(true);
    expect(dock.view(1 / 30).map).toBe(true);
    expect(dock.info().bay).toMatchObject({ stage: 'shutting', alarm: true });
    const a = dock.shipStep(1 / 30);
    const b = dock.shipStep(1 / 30);
    expect([b.x, b.y, b.z]).toEqual([a.x, a.y, a.z]);
    for (let i = 0; i < 300 && dock.phase === 'seal'; i++) dock.shipStep(1 / 30);
    expect(dock.phase).toBe('lift');
    expect(map.visible).toBe(false);
    // (back from its page: the air let out and the doors opened on it, nose out, then the launch)
    dock.abort();
    expect(dock.launchFrom({ station: home, mouth, ship, model, kind: 'falcon' })).toBe(true);
    expect(dock.phase).toBe('vent');
    expect(dock.info().bay.stage).toBe('venting');
    expect(dock.shipStep(1 / 30).speed).toBe(0);
    for (let i = 0; i < 300 && dock.phase === 'vent'; i++) dock.shipStep(1 / 30);
    expect(dock.phase).toBe('launch');
    expect(dock.info().bay).toBeNull();
  });
});

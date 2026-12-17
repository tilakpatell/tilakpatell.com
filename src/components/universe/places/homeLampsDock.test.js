import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createDock } from './dockScene';
import { gradeOf } from './homeLights';
import { homeInteriorOf } from './homePlan';

const hallOf = homeInteriorOf('contact').rooms.find((r) => r.id === 'hall');

// (a home station's things want a page's canvas: a stand-in for them here, the rooms, the lamps and the dock as they are)
vi.mock('./homeDress', async (real) => ({
  ...(await real()),
  createHomeDress: () => ({ root: new THREE.Group(), shows() {}, ready: Promise.resolve(), update() {}, dispose() {}, part: () => null }),
}));

const home = { id: 'contact', name: 'Contact', size: 'middle', seed: 7, type: 'home', home: 'contact', family: 'own', sells: [], colour: '#ff9a3c' };
const mouth = { at: [40, 3, -5], face: [1, 0, 0], r: 1.5 };
const ship = { x: 60, y: 3, z: -5, heading: Math.PI / 2, pitch: 0, bank: 0, speed: 0.5 };
const face = { PARTY: { falcon: [{ id: 'han', src: { built: 'han' } }] }, loadCrewFigure: async () => null, builtFigure: () => null };
const flush = () => new Promise((r) => setTimeout(r, 0));
// the lights a frame would have: those under what is visible, as the renderer gathers them
const lightsSeen = (scene) => {
  const out = [];
  scene.traverseVisible((o) => o.isLight && out.push(o.id));
  return out.join();
};

describe('a home station’s lamps, in the dock', () => {
  it('has its pool in the frame only while the map is hidden, and makes the build’s shaders once it is', async () => {
    const scene = new THREE.Scene();
    const map = new THREE.Group();
    const sun = new THREE.PointLight('#ffffff', 1);
    map.add(sun);
    scene.add(map);
    const group = new THREE.Group();
    group.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.26)));
    map.add(group);
    const model = { group, update: () => {}, park: () => {} };
    const readied = []; // the lights in the frame each time shaders were made
    const prepare = () => (readied.push({ hidden: !map.visible, lights: lightsSeen(scene) }), Promise.resolve());
    const dock = createDock({ scene, map, prepare, load: async () => face, tier: 'high', reduced: true, inside: { load: () => null, forget: () => {}, sky: false } });
    expect(dock.exposure()).toBe(1);
    expect(dock.start({ station: home, mouth, ship, model, kind: 'falcon', way: 'walk' })).toBe(true);
    await flush();
    await flush();
    const pool = scene.getObjectByName('home-lamp-pool');
    expect(pool.parent).toBe(scene); // (in the scene itself: the lift’s and the rooms’ alike)
    expect(pool.visible).toBe(false);
    expect(readied).toEqual([]); // (the kit and your lead are in hand, but the map is still drawn: not yet)
    for (let i = 0; i < 4000 && dock.owns(); i++) dock.shipStep(1 / 30);
    expect(dock.phase).toBe('lift');
    expect(pool.visible).toBe(true);
    const down = lightsSeen(scene);
    await flush();
    await flush();
    expect(readied).toHaveLength(1);
    expect(readied[0]).toEqual({ hidden: true, lights: down }); // (made for the lights the lift and the rooms have)
    for (let i = 0; i < 3000 && dock.phase !== 'inside'; i++) dock.frame(1 / 30, {});
    expect(dock.phase).toBe('inside');
    expect(lightsSeen(scene)).toBe(down); // (the rooms: the same set)
    // walked to the hall: its lamps lit, its grade on the three lights, its exposure given
    const key = new THREE.DirectionalLight('#ffffff', 1);
    const fill = new THREE.DirectionalLight('#ffffff', 1);
    const ambient = new THREE.AmbientLight('#ffffff', 1);
    expect(dock.put({ x: hallOf.x + 4, z: hallOf.z })).toBe(true);
    dock.frame(1 / 30, {});
    dock.light(key, fill, ambient);
    expect(key.intensity).toBe(gradeOf('contact', 'hall').key);
    expect(dock.exposure()).toBe(gradeOf('contact', 'hall').exposure);
    const lit = [];
    pool.traverse((o) => o.isLight && o.intensity > 0 && lit.push(o));
    expect(lit.length).toBeGreaterThan(0);
    expect(lightsSeen(scene)).toBe(down);
    // and back up: the same set on the rise, the pool out of the frame with the map back, every lamp dark
    dock.leave();
    for (let i = 0; i < 3000 && dock.phase === 'inside'; i++) dock.frame(1 / 30, {});
    if (dock.phase === 'rise') expect(lightsSeen(scene)).toBe(down);
    for (let i = 0; i < 6000 && dock.phase && !map.visible; i++) dock.owns() ? dock.shipStep(1 / 30) : dock.frame(1 / 30, {});
    expect(map.visible).toBe(true);
    expect(pool.visible).toBe(false);
    expect(dock.exposure()).toBe(1);
    dock.dispose();
    expect(pool.parent).toBe(null);
  });
});

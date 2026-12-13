import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createDock } from './dockScene';
import { LENS } from './dockRun';
import { mouthAt } from './homeBays';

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

// a home bay as the map has it (homeBays.js's, a station 18 across, facing +x): a deck under its mouth
describe('a home bay’s landing, carried down its lift', () => {
  const bay = mouthAt([0, 0, 0], 18, Math.PI / 2);
  const coming = (speed) => ({ x: bay.at[0] + 12, y: bay.at[1], z: bay.at[2] + 3, heading: Math.PI / 2, pitch: 0, bank: 0, speed });
  const land = async (speed) => {
    const r = rig();
    expect(r.dock.start({ station: home, mouth: bay, ship: coming(speed), model: r.model, kind: 'falcon', way: 'walk' })).toBe(true);
    await flush();
    const cuts = [];
    let lens = null;
    for (let i = 0; i < 4000 && r.dock.phase === 'runIn'; i++) {
      r.dock.shipStep(1 / 30);
      const v = r.dock.view(1 / 30);
      if (v.cut) cuts.push(v.fov);
      lens = v.fov ?? null;
    }
    expect(r.dock.phase).toBe('seal');
    return { ...r, cuts, lens };
  };

  it('cuts once to the deck’s camera on the way in, and says it films the bay till the lift has the ship', async () => {
    const { dock, cuts, lens } = await land(12);
    expect(cuts).toHaveLength(1); // (the doorstep's shot to the deck's: the one cut, a long lens on a far ship)
    expect(cuts[0]).toBeLessThan(LENS.bay);
    expect(lens).toBe(LENS.bay); // (opened to the bay's own by the time it stops)
    expect(dock.filmed()).toBe(true);
    expect(dock.view(1 / 30).cut).toBe(false); // (the seal goes on from the run in's last picture)
    for (let i = 0; i < 300 && dock.phase === 'seal'; i++) dock.shipStep(1 / 30);
    expect(dock.phase).toBe('lift');
    expect(dock.filmed()).toBe(false);
  });

  it('takes the ship down through the deck’s well as the seal ends', async () => {
    const { map, dock } = await land(2);
    const well = map.getObjectByName('bay-well');
    const stood = dock.shipStep(1 / 30).y;
    expect(well.visible).toBe(false); // (no air yet, the deck still under it: nothing ringed)
    let low = stood;
    let ringed = false;
    for (let i = 0; i < 300 && dock.phase === 'seal'; i++) {
      const s = dock.shipStep(1 / 30);
      if (dock.phase !== 'seal') break;
      low = Math.min(low, s.y);
      ringed ||= well.visible;
    }
    expect(ringed).toBe(true);
    expect(stood - low).toBeGreaterThan(0.15); // (well under the deck: more than its own height down)
    expect(dock.phase).toBe('lift');
  });

  it('leaves a ship that crashed lying on the lift as it stopped, and one set down gently square on it', async () => {
    const lying = async (speed) => {
      const { model, dock } = await land(speed);
      for (let i = 0; i < 300 && dock.phase === 'seal'; i++) dock.shipStep(1 / 30);
      expect(dock.phase).toBe('lift');
      dock.frame(1 / 30, {});
      const g = model.group;
      return { x: g.position.x, y: g.position.y, pitch: g.rotation.x, list: Math.abs(g.rotation.z), entry: dock.info().entry };
    };
    const gentle = await lying(2);
    expect(gentle).toMatchObject({ entry: 'slow', x: 0, pitch: 0, list: 0 });
    const hard = await lying(12);
    expect(hard.entry).toBe('hot');
    expect(Math.abs(hard.list)).toBeGreaterThan(0.1); // (listing)
    expect(Math.abs(hard.pitch)).toBeGreaterThan(0.03); // (its nose down)
    expect(Math.abs(hard.x)).toBeGreaterThan(0.5); // (off the deck's middle, metres)
    expect(hard.y).toBeLessThan(gentle.y + 0.5); // (down on the deck, not standing over it)
  });
});

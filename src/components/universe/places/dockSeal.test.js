import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createDock } from './dockScene';
import { LENS, SHOT } from './dockRun';
import { SEAL } from './dockStates';
import { mouthAt } from './homeBays';

// (a home station's things want a page's canvas: a stand-in for them here, the rooms and the dock as they are;
// `kit.ready`, when a test sets it, is what the station's things wait on: one that rejects fails the seal)
const kit = vi.hoisted(() => ({ ready: null }));
vi.mock('./homeDress', async (real) => ({
  ...(await real()),
  createHomeDress: () => ({ root: new THREE.Group(), shows() {}, ready: kit.ready ?? Promise.resolve(), update() {}, dispose() {}, part: () => null }),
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
describe('a home bay’s landing, carried up its lift', () => {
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
      if (r.dock.phase !== 'runIn') break;
      const v = r.dock.view(1 / 30);
      if (v.cut) cuts.push(v.fov);
      lens = v.fov ?? null;
    }
    expect(r.dock.phase).toBe('seal');
    return { ...r, cuts, lens };
  };

  it('cuts to the deck for the hit and again for the slide, and says it films the bay till the lift has the ship', async () => {
    const { dock, cuts, lens } = await land(12);
    // (the doorstep's shot to the camera the ship comes down in front of, then to the one it slides up to)
    expect(cuts).toHaveLength(2);
    expect(cuts[0]).toBe(LENS.hit);
    expect(cuts[1]).toBeLessThan(LENS.bay); // (a long lens on a ship still far off)
    expect(lens).toBeCloseTo(LENS.bay * (1 - SHOT.track.push), 1); // (the bay's own, closed a little on a ship lying still)
    expect(dock.filmed()).toBe(true);
    expect(dock.view(1 / 30).cut).toBe(false); // (the seal goes on from the run in's last picture)
    // (then once more, to the doors shutting behind it: a cut, not a swim round the wreck)
    let doors = 0;
    for (let i = 0; i < 300 && dock.phase === 'seal'; i++) {
      dock.shipStep(1 / 30);
      if (dock.phase === 'seal' && dock.view(1 / 30).cut) doors++;
    }
    expect(doors).toBe(1);
    expect(dock.phase).toBe('lift');
    expect(dock.info().goes).toBe('up'); // (a home bay hangs under its station)
    expect(dock.filmed()).toBe(false);
  });

  it('cuts only once for a ship set down gently: the doorstep to the deck', async () => {
    const { cuts } = await land(2);
    expect(cuts).toHaveLength(1);
    expect(cuts[0]).toBeLessThan(LENS.bay);
  });

  it('takes the ship up on the deck’s plate as the seal ends, the camera going up with it', async () => {
    const { map, dock } = await land(2);
    const hoist = map.getObjectByName('bay-hoist');
    const stood = dock.shipStep(1 / 30).y;
    const eye = dock.view(1 / 30).pos[1];
    expect(hoist.visible).toBe(false); // (no air yet, the deck still under it: nothing ringed)
    let high = stood;
    let was = stood;
    let ringed = false;
    let rode = 0;
    for (let i = 0; i < 300 && dock.phase === 'seal'; i++) {
      const s = dock.shipStep(1 / 30);
      if (dock.phase !== 'seal') break;
      expect(s.y).toBeGreaterThanOrEqual(was - 1e-9); // (only ever up)
      expect(s.y - was).toBeLessThan(0.08); // (and never in a jump)
      was = s.y;
      high = Math.max(high, s.y);
      ringed ||= hoist.visible;
      rode = dock.view(1 / 30).pos[1] - eye;
    }
    expect(ringed).toBe(true);
    expect(high - stood).toBeGreaterThan(0.5); // (several of its own heights up, towards the station)
    expect(rode).toBeGreaterThan((high - stood) * 0.5); // (the camera with it: the ship stays the picture, not the plate's underside)
    expect(rode).toBeLessThan(high - stood);
    expect(dock.phase).toBe('lift');
  });

  it('lets a ship down from where its deck had it when the seal fails, and turns it round: no jump', async () => {
    let fail = null;
    kit.ready = new Promise((_, no) => (fail = no));
    kit.ready.catch(() => {});
    try {
      const { dock } = await land(2);
      const stood = dock.shipStep(1 / 30);
      // (well into the hoist, then the station's things fail to come)
      let s = stood;
      for (let t = 0; t < (SEAL.hoist[0] + SEAL.hoist[1]) / 2 + 0.2 && dock.phase === 'seal'; t += 1 / 30) s = dock.shipStep(1 / 30);
      expect(dock.phase).toBe('seal');
      expect(s.y - stood.y).toBeGreaterThan(0.05);
      fail(new Error('no kit'));
      await flush();
      await flush();
      expect(dock.phase).toBe('vent');
      expect(dock.info().failed).toBe(true);
      const turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
      let was = s;
      let turned = 0;
      for (let i = 0; i < 400 && dock.phase === 'vent'; i++) {
        const now = dock.shipStep(1 / 30);
        if (dock.phase !== 'vent') break;
        expect(Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z)).toBeLessThan(0.08); // (eased down, never put back in a frame)
        expect(turn(now.heading, was.heading)).toBeLessThan(0.2); // (nor its nose swung round in one)
        expect(now.y).toBeLessThanOrEqual(was.y + 1e-9);
        turned += turn(now.heading, was.heading);
        was = now;
      }
      expect(turned).toBeGreaterThan(Math.PI * 0.9); // (nose in to nose out, over the way down)
      expect(was.y).toBeCloseTo(stood.y, 6); // (back on the floor it stood on)
      expect(dock.phase).toBe('launch');
    } finally {
      kit.ready = null;
    }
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

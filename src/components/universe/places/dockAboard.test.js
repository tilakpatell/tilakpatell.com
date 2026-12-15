import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createDock } from './dockScene';
import { aboardOf } from '../aboard/index';
import { DECK, HANGAR_DOOR, LIFT_DOOR } from '../aboard/destroyer';

// Your own ship's decks, walked by the dock (../aboard/): the kit's file never comes here (an empty one stands in), so
// the deck is its plan alone: the rooms library's walls, its doors, where the turbolift leaves you.
const station = aboardOf('destroyer');
const kit = async () => ({ scene: new THREE.Group() });

function rig({ reduced = true, load = kit, face = null, blades = undefined } = {}) {
  const scene = new THREE.Scene();
  const map = new THREE.Group();
  scene.add(map);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.26)));
  group.position.set(60, 3, -5);
  map.add(group);
  let parked = null;
  const model = { group, update: () => {}, park: (on) => (parked = on) };
  const crew = face ?? { PARTY: { destroyer: [{ id: 'vader', src: { built: 'vader' } }] }, loadCrewFigure: async () => null, builtFigure: () => null };
  const dock = createDock({ scene, map, load: async () => crew, reduced, inside: { load, forget: () => {} }, ...(blades ? { blades } : {}) });
  return { scene, map, model, dock, parked: () => parked };
}
const flush = async () => {
  for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
};
const tick = (dock, input = {}) => {
  dock.frame(1 / 30, input);
  return dock.view(1 / 30);
};
async function below(dock, model) {
  expect(dock.aboard({ station, model, kind: 'destroyer' })).toBe(true);
  for (let i = 0; i < 400 && dock.phase !== 'inside'; i++) {
    tick(dock);
    await flush();
  }
  expect(dock.phase).toBe('inside');
}

describe('your own ship’s decks, walked by the dock', () => {
  it('names the Star Destroyer’s, and no ship without decks', () => {
    expect(station).toMatchObject({ id: 'aboard:destroyer', type: 'ship', ship: 'destroyer', name: 'Star Destroyer' });
    for (const kind of ['xwing', 'falcon', 'cruiser', 'rv', undefined]) expect(aboardOf(kind)).toBeNull();
  });

  it('offers the hangar at the far end without leaving the pilot’s ship', async () => {
    const { model, dock } = rig();
    await below(dock, model);
    const { x, z } = HANGAR_DOOR;
    for (const [yaw, expected] of [[0, 'shipLift'], [Math.PI, undefined]]) {
      expect(dock.put({ x, z: z + 1, yaw })).toBe(true);
      tick(dock);
      expect(dock.info().spot?.kind).toBe(expected);
      expect(dock.board()).toBe(false);
    }
    dock.dispose();
  });

  it('starts at the turbolift with no mouth to fly into, and the ship stays on the map', async () => {
    const { map, model, dock, parked } = rig();
    expect(dock.aboard({ station: { id: 'x', type: 'mining' }, model, kind: 'destroyer' })).toBe(false); // (a station is flown into)
    expect(dock.aboard({ station, model, kind: 'destroyer' })).toBe(true);
    expect(dock.phase).toBe('lift');
    expect(dock.owns()).toBe(false);
    expect(dock.hides()).toBe(true);
    expect(map.visible).toBe(false);
    expect(dock.aboard({ station, model, kind: 'destroyer' })).toBe(false); // (once)
    for (let i = 0; i < 400 && dock.phase !== 'inside'; i++) {
      tick(dock);
      await flush();
    }
    expect(dock.phase).toBe('inside');
    expect(model.group.parent).toBe(map);
    expect(parked()).toBeNull(); // (never lent to a lift or a pad)
  });

  it('leaves you in the turbolift’s lobby, facing the junction, and takes you back up from its door', async () => {
    const { map, model, dock } = rig();
    await below(dock, model);
    const me = dock.debug();
    const pad = DECK.starts.rebel;
    expect(me.room).toBe('lift');
    expect(me.x).toBeCloseTo(pad.x);
    expect(me.z).toBeCloseTo(pad.z);
    expect(me.yaw).toBe(0);
    expect(dock.info().near).toBe(false);
    expect(dock.board()).toBe(false);
    expect(dock.put({ x: LIFT_DOOR.x, z: LIFT_DOOR.z, yaw: Math.PI })).toBe(true);
    tick(dock);
    expect(dock.info().near).toBe(true);
    expect(dock.board()).toBe(true);
    expect(dock.phase).toBe('rise');
    for (let i = 0; i < 400 && dock.phase; i++) tick(dock);
    expect(dock.phase).toBeNull(); // (flying again: no vent, no launch)
    expect(map.visible).toBe(true);
    expect(model.group.parent).toBe(map);
  });

  it('walks the junction’s door open and on into the main passage', async () => {
    const { model, dock } = rig();
    await below(dock, model);
    for (let i = 0; i < 600 && dock.debug().room === 'lift'; i++) tick(dock, { move: 1 });
    expect(dock.debug().room).toBe('cross');
    for (let i = 0; i < 90; i++) tick(dock, { move: 1, turn: 1 });
    for (let i = 0; i < 900 && dock.debug().room === 'cross'; i++) tick(dock, { move: 1 });
    expect(['mid', 'fore', 'spur']).toContain(dock.debug().room);
  });

  it('changes place through black both ways, the black lifting on the map after the dock has let go', async () => {
    const { scene, map, model, dock } = rig({ reduced: false });
    const blink = scene.getObjectByName('home-blink');
    expect(dock.aboard({ station, model, kind: 'destroyer' })).toBe(true);
    expect(map.visible).toBe(true); // (the map till the black has it)
    expect(dock.view(1 / 30)).toBeNull(); // (and the flight's own camera)
    for (let i = 0; i < 60 && map.visible; i++) tick(dock);
    expect(map.visible).toBe(false);
    expect(blink.material.opacity).toBe(1);
    for (let i = 0; i < 600 && dock.phase !== 'inside'; i++) {
      tick(dock);
      await flush();
    }
    expect(dock.phase).toBe('inside');
    dock.put({ x: LIFT_DOOR.x, z: LIFT_DOOR.z, yaw: Math.PI });
    for (let i = 0; i < 40; i++) tick(dock);
    expect(dock.board()).toBe(true);
    let black = null;
    for (let i = 0; i < 900 && dock.phase; i++) {
      tick(dock);
      if (!dock.phase) black = blink.material.opacity;
    }
    expect(dock.phase).toBeNull();
    expect(black).toBe(1); // (the frame it let go on was all black)
    expect(map.visible).toBe(true);
    expect(dock.fading()).toBe(true);
    for (let i = 0; i < 60; i++) dock.view(1 / 30);
    expect(dock.fading()).toBe(false);
    expect(blink.visible).toBe(false);
  });

  it('goes back up to the flying when the kit never comes', async () => {
    const { map, model, dock } = rig({ load: async () => null });
    expect(dock.aboard({ station, model, kind: 'destroyer' })).toBe(true);
    for (let i = 0; i < 600 && dock.phase; i++) {
      tick(dock);
      await flush();
    }
    expect(dock.phase).toBeNull();
    expect(map.visible).toBe(true);
  });

  it('gives a lead who carries one their lightsaber: F lights it, then swings it; R puts it out; gone with the deck', async () => {
    const calls = [];
    let lit = true;
    const made = { gun: new THREE.Group(), get lit() { return lit; }, busy: false, light: (on) => (calls.push(`light:${on}`), (lit = on)), swing: () => calls.push('swing'), stand: () => {}, pose: () => {}, out: () => {}, dispose: () => calls.push('dispose') };
    const body = new THREE.Group();
    const figure = { model: body, update: () => {}, after: () => {}, dispose: () => {} };
    const face = { PARTY: { destroyer: [{ id: 'vader', src: { url: '/v.glb' }, saber: { color: '#ff3b3b', hilt: 'vader', stance: 'single' } }] }, loadCrewFigure: async () => figure, builtFigure: () => null };
    const asked = [];
    const blades = async () => ({ bladeInHand: (fig, look, opts) => (asked.push({ fig, look, who: opts.who }), made) });
    const { model, dock } = rig({ face, blades });
    await below(dock, model);
    await flush();
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ fig: figure, look: { color: '#ff3b3b', hilt: 'vader' }, who: 'vader' });
    expect(calls).toEqual(['light:false']); // (made lit: put out at once)
    expect(dock.armed()).toEqual({ lit: false }); // (dark till F)
    expect(made.gun.visible).toBe(false);
    expect(dock.sheathe()).toBe(false);
    expect(dock.strike()).toBe(true);
    expect(dock.armed()).toEqual({ lit: true });
    tick(dock);
    expect(made.gun.visible).toBe(true);
    expect(dock.strike()).toBe(true);
    expect(calls.slice(-1)).toEqual(['swing']);
    expect(dock.sheathe()).toBe(true);
    expect(dock.armed()).toEqual({ lit: false });
    dock.abort();
    expect(calls.slice(-1)).toEqual(['dispose']);
    expect(dock.armed()).toBeNull();
  });

  it('gives no blade to a lead without one, nor in a station', async () => {
    const figure = { model: new THREE.Group(), update: () => {}, after: () => {}, dispose: () => {} };
    const face = { PARTY: { destroyer: [{ id: 'officer', src: { url: '/o.glb' } }] }, loadCrewFigure: async () => figure, builtFigure: () => null };
    let asked = 0;
    const { model, dock } = rig({ face, blades: async () => (asked++, { bladeInHand: () => null }) });
    await below(dock, model);
    await flush();
    expect(asked).toBe(0);
    expect(dock.armed()).toBeNull();
    expect(dock.strike()).toBe(false);
  });
});

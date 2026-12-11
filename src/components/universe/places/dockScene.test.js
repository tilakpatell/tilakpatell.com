import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { METRE } from '../foot';
import { createDock } from './dockScene';
import { LIFT } from './dockStates';
import { INDOORS } from './insideLight';
import { LOOKS } from './insideScene';

const station = { id: 'E:1,0:w10003', name: 'Dykry Dock', size: 30, seed: 4242, type: 'mining', family: 'own' };
const mouth = { at: [40, 3, -5], face: [1, 0, 0], r: 1.5 };
const ship = { x: 60, y: 3, z: -5, heading: Math.PI / 2, pitch: 0, bank: 0, speed: 0.5 };
const face = { PARTY: { falcon: [{ id: 'han', src: { built: 'han' } }] }, loadCrewFigure: async () => null, builtFigure: () => null };

function rig({ prepare = () => Promise.resolve(), reduced = true } = {}) {
  const scene = new THREE.Scene();
  const map = new THREE.Group();
  scene.add(map);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.26)));
  group.position.set(ship.x, ship.y, ship.z);
  map.add(group);
  let parked = null;
  const model = { group, update: () => {}, park: (on) => (parked = on) };
  // (the kit's models never come: a loader with nothing, so the inside stands in its plain walls)
  const dock = createDock({ scene, map, prepare, load: async () => face, reduced, inside: { load: () => null, forget: () => {}, sky: false } });
  return { scene, map, model, dock, parked: () => parked };
}
const flush = () => new Promise((r) => setTimeout(r, 0));
// runs the dock's flight until it lets go of the ship or `until` says stop
function fly(dock, until, dt = 1 / 30) {
  let last = null;
  for (let i = 0; i < 2000 && dock.owns() && !until?.(); i++) last = dock.shipStep(dt) ?? last;
  return last;
}
function wait(dock, until, input = {}, dt = 1 / 30) {
  for (let i = 0; i < 3000 && !until(); i++) dock.frame(dt, input);
}

describe('docking, played', () => {
  it('goes from one place to the next through black: the run in to the lift, the lift to the rooms, and back out', async () => {
    const { scene, map, model, dock } = rig({ reduced: false });
    dock.start({ station, mouth, ship, model, kind: 'falcon' });
    await flush();
    const blink = scene.getObjectByName('home-blink');
    // (a frame as the scene steps it: the ship or the rooms, then the view, which steps the blink)
    const tick = (input = {}) => {
      if (dock.owns()) dock.shipStep(1 / 30);
      else dock.frame(1 / 30, input);
      return dock.view(1 / 30);
    };
    const until = (want) => {
      const was = dock.phase;
      let frames = 0;
      let black = null;
      for (; frames < 3000 && dock.phase === was; frames++) {
        tick();
        if (dock.phase !== was) black = blink.material.opacity;
      }
      expect(dock.phase).toBe(want);
      return black;
    };
    expect(until('lift')).toBe(1); // (the frame it changed on was all black)
    expect(map.visible).toBe(false);
    for (let i = 0; i < 30; i++) tick();
    expect(blink.visible).toBe(false); // (and the black lifts off the lift)
    expect(until('inside')).toBe(1);
    for (let i = 0; i < 30; i++) tick();
    expect(dock.board()).toBe(true);
    expect(dock.phase).toBe('inside'); // (the rise waits for its black)
    expect(until('rise')).toBe(1);
    expect(until('launch')).toBe(1);
    expect(map.visible).toBe(true);
    expect(model.group.parent).toBe(map);
  });

  it('films a home station’s run in: the bay ahead and the ship before the camera, in the map', () => {
    const { model, dock } = rig({ reduced: false });
    const home = { ...station, type: 'home', home: 'experience', colour: '#ff9a3c' };
    expect(dock.start({ station: home, mouth, ship, model, kind: 'falcon', way: 'page' })).toBe(true);
    for (let i = 0; i < 60; i++) {
      const at = dock.shipStep(1 / 30);
      const v = dock.view(1 / 30);
      expect(v.map).toBe(true);
      const look = v.look.map((x, j) => x - v.pos[j]);
      const toShip = [at.x, at.y, at.z].map((x, j) => x - v.pos[j]);
      const toMouth = mouth.at.map((x, j) => x - v.pos[j]);
      const cos = (a, b) => (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.hypot(...a) / Math.hypot(...b);
      expect(cos(look, toShip)).toBeGreaterThan(Math.cos((25 * Math.PI) / 180)); // (the ship well in the picture)
      expect(cos(look, toMouth)).toBeGreaterThan(Math.cos((25 * Math.PI) / 180)); // (and the bay ahead)
    }
  });
  it('rides along with a bay that moves (a home station going round the sun): the ship and the shot carried with its mouth', () => {
    const { model, dock } = rig({ reduced: false });
    const home = { ...station, type: 'home', home: 'experience', colour: '#ff9a3c' };
    let gone = [0, 0, 0];
    const moves = () => mouth.at.map((x, i) => x + gone[i]);
    expect(dock.start({ station: home, mouth, ship, model, kind: 'falcon', way: 'page', moves })).toBe(true);
    const a = dock.shipStep(1 / 30);
    const shotA = dock.view(1 / 30);
    // (the same moment of the run, the station gone on by (2, 0, −1): the ship and the shot carried by as much)
    gone = [2, 0, -1];
    const b = dock.shipStep(0);
    const shotB = dock.view(0);
    expect([b.x - a.x, b.y - a.y, b.z - a.z].map((x) => +x.toFixed(6))).toEqual([2, 0, -1]);
    expect(shotB.pos.map((x, i) => +(x - shotA.pos[i]).toFixed(6))).toEqual([2, 0, -1]);
    expect(shotB.look.map((x, i) => +(x - shotA.look[i]).toFixed(6))).toEqual([2, 0, -1]);
    // (and out of it again, back from the page)
    const { model: model2, dock: out } = rig({ reduced: false });
    gone = [0, 0, 0];
    expect(out.launchFrom({ station: home, mouth, ship, model: model2, kind: 'falcon', moves })).toBe(true);
    const c = out.shipStep(0.2);
    gone = [0, 1, 0];
    const d = out.shipStep(0);
    expect(d.y - c.y).toBeCloseTo(1, 6);
    expect(d.x - c.x).toBeCloseTo(0, 6);
  });
  it('runs the ship in, lifts it down, lets you walk, and sends it back out', async () => {
    const { scene, map, model, dock, parked } = rig();
    expect(dock.start({ station, mouth, ship, model, kind: 'falcon' })).toBe(true);
    expect(dock.phase).toBe('runIn');
    expect(dock.owns()).toBe(true);
    // (the inside is built as it starts, hidden, in the scene, not the map)
    expect(scene.getObjectByName('station-inside').visible).toBe(false);
    await flush();
    const last = fly(dock);
    expect(Math.hypot(last.x - (40 - 0.55), last.y - 3, last.z + 5)).toBeLessThan(0.05); // (stopped just inside the mouth)
    expect(dock.phase).toBe('lift');
    expect(map.visible).toBe(false);
    expect(dock.hides()).toBe(true);
    // the ship stands on the lift, in metres: lent in the dock's own frame, since the scene's fly(),
    // which the run in arrives in, poses the ship in the map's units after it
    model.group.position.set(1e5, 2, -3);
    dock.frame(1 / 60, {});
    const lift = scene.getObjectByName('station-lift');
    expect(lift.visible).toBe(true);
    expect(model.group.parent).toBe(lift);
    expect(model.group.position.x).toBe(0);
    expect(model.group.scale.x).toBeCloseTo(1 / METRE);
    expect(parked()).toBe(true);
    expect(dock.info().lamps.lit).toBe(8);
    // the lift takes its size's time (middle: 3 s), then you're out by the ship
    wait(dock, () => dock.phase !== 'lift');
    expect(dock.phase).toBe('inside');
    expect(dock.info().near).toBe(true);
    expect(dock.info().roomName).toBe('Hangar bay');
    expect(model.group.parent).toBe(scene.getObjectByName('station-inside'));
    const v = dock.view(1 / 30);
    expect(v.pos[1]).toBeGreaterThan(1);
    // walk to the lobby's door and through it: it opens and lets you by
    const { layout } = dock.debug();
    const door = [...layout.doors.values()].find((d) => [d.a, d.b].includes('bay') && [d.a, d.b].includes('lobby'));
    const seen = new Set();
    for (let i = 0; i < 900 && !seen.has('lobby'); i++) {
      const me = dock.debug();
      const to = { x: door.x, z: me.z > door.z + 0.5 ? door.z : door.z - 4 };
      dock.turn(me.yaw - Math.atan2(-(to.x - me.x), -(to.z - me.z)), 0);
      dock.frame(1 / 30, { move: 1, run: true });
      seen.add(dock.info().room);
    }
    expect(seen.has('lobby')).toBe(true);
    expect(dock.info().near).toBe(false);
    expect(dock.board()).toBe(false); // (not by the ship now)
    // and the menu's way out goes up from anywhere inside
    expect(dock.leave()).toBe(true);
    expect(dock.phase).toBe('rise');
    expect(dock.info().lamps.lit).toBe(8);
    wait(dock, () => dock.phase !== 'rise');
    expect(dock.phase).toBe('launch');
    expect(map.visible).toBe(true);
    expect(model.group.parent).toBe(map);
    expect(model.group.scale.x).toBe(1);
    expect(dock.view(1 / 30).map).toBe(true);
    const out = fly(dock);
    expect(out.x).toBeGreaterThan(40); // (out along the face)
    expect(dock.phase).toBe(null);
    expect(scene.getObjectByName('station-inside')).toBeUndefined();
    expect(scene.getObjectByName('station-lift')).toBeUndefined();
  });

  it('boards by the ship as it walks back', async () => {
    const { dock, model } = rig();
    dock.start({ station, mouth, ship, model, kind: 'falcon' });
    await flush();
    fly(dock);
    wait(dock, () => dock.phase === 'inside');
    expect(dock.board()).toBe(true);
    expect(dock.phase).toBe('rise');
  });

  it('finds the stall you walk up to and face, with its goods, and its crates before it', async () => {
    const { scene, model, dock } = rig();
    const sells = ['iron', 'titanium', 'ice', 'food', 'medicine', 'fuelcells'];
    dock.start({ station: { ...station, sells }, mouth, ship, model, kind: 'falcon' });
    await flush();
    fly(dock);
    wait(dock, () => dock.phase === 'inside');
    const goods = scene.getObjectByName('stall-goods');
    expect(goods.isInstancedMesh).toBe(true);
    expect(goods.count).toBeGreaterThan(0);
    expect(dock.info().spot).toBeNull(); // (by the ship: that's its prompt)
    const { layout, spots } = dock.debug();
    const target = spots.find((x) => x.room === 'concourse' && x.kind === 'stall');
    expect(target.goods.every((id) => sells.includes(id))).toBe(true);
    // (through the lobby and into the concourse, then up to the stall)
    const face = (to) => {
      const me = dock.debug();
      dock.turn(me.yaw - Math.atan2(-(to.x - me.x), -(to.z - me.z)), 0);
    };
    const go = (to, near = 0.35) => {
      for (let i = 0; i < 900; i++) {
        const me = dock.debug();
        if (Math.hypot(to.x - me.x, to.z - me.z) < near) return true;
        face(to);
        dock.frame(1 / 30, { move: Math.min(1, Math.hypot(to.x - me.x, to.z - me.z)) });
      }
      return false;
    };
    for (const id of ['bay-lobby', 'lobby-concourse']) {
      const d = layout.doors.get(id);
      expect(go({ x: d.x, z: d.z + 1.5 }), `to ${id}`).toBe(true);
      expect(go({ x: d.x, z: d.z - 2 }), `through ${id}`).toBe(true);
    }
    expect(go(target), 'to the stall').toBe(true);
    face({ x: target.px, z: target.pz });
    dock.frame(1 / 30, {});
    expect(dock.info().spot?.id).toBe(target.id);
    expect(dock.info().spot.sign).toBe(target.sign);
    // (turned away, or the bay's prompt out of it: no stall)
    dock.turn(Math.PI, 0);
    dock.frame(1 / 30, {});
    expect(dock.info().spot).toBeNull();
    // (its goods drawn while you're in their room)
    expect(scene.getObjectByName('stall-goods').visible).toBe(true);
    dock.abort();
    expect(scene.getObjectByName('stall-goods')).toBeUndefined();
  });

  it('carries what you buy at a stall to your ship on a loader, through the doors, and takes nothing it has no way for', async () => {
    const { model, dock } = rig();
    const sells = ['iron', 'titanium', 'ice', 'food', 'medicine', 'fuelcells'];
    dock.start({ station: { ...station, sells }, mouth, ship, model, kind: 'falcon' });
    await flush();
    fly(dock);
    wait(dock, () => dock.phase === 'inside');
    const { spots, pad } = dock.debug();
    const stall = spots.find((x) => x.room === 'concourse' && x.kind === 'stall');
    expect(dock.haul({ good: 'iron', n: 2, way: 'load', spot: stall })).toBe(true);
    // (it sets out from beside the ship, in the bay, empty)
    let [sled] = dock.debug().sleds;
    expect(sled).toMatchObject({ good: 'iron', crates: 0, room: 'bay' });
    expect(Math.hypot(sled.x - pad.x, sled.z - pad.z)).toBeGreaterThan(9);
    // (standing still by the ship while it goes: it reaches the stall, takes its crates on, and comes back)
    let reached = false;
    let loaded = false;
    for (let i = 0; i < 30 * 120 && dock.debug().sleds.length; i++) {
      dock.frame(1 / 30, {});
      [sled] = dock.debug().sleds;
      if (sled && Math.hypot(sled.x - stall.x, sled.z - stall.z) < 0.3) reached = true;
      if (sled?.crates === 2) loaded = true;
    }
    expect(reached).toBe(true);
    expect(loaded).toBe(true);
    expect(dock.debug().sleds).toEqual([]);
    // (nothing to carry, or no spot: no loader)
    expect(dock.haul({ good: 'iron', n: 0, way: 'load', spot: stall })).toBe(false);
    expect(dock.haul({ good: 'iron', n: 1, way: 'load', spot: null })).toBe(false);
  });

  it('walks round what the kit stands out from the walls: the bay’s rail stops you short of the field', async () => {
    const { dock, model } = rig();
    dock.start({ station, mouth, ship, model, kind: 'falcon' });
    await flush();
    fly(dock);
    wait(dock, () => dock.phase === 'inside');
    const { layout } = dock.debug();
    const bay = layout.rooms.get('bay');
    // backwards, south, toward the open side, for long enough to reach it
    for (let i = 0; i < 30 * 12; i++) dock.frame(1 / 30, { move: -1, run: true });
    const me = dock.debug();
    expect(me.room).toBe('bay');
    expect(me.z).toBeLessThan(bay.box.z1 - 0.5 - 0.3); // (the rail, RAIL_IN in from the field, and its depth)
    expect(me.z).toBeGreaterThan(bay.box.z1 - 2.5); // (but up to it)
  });

  it('draws the ship on its pad only while the bay is in sight, and gives it back whole', async () => {
    const { dock, model } = rig();
    dock.start({ station, mouth, ship, model, kind: 'falcon' });
    await flush();
    fly(dock);
    wait(dock, () => dock.phase === 'inside');
    dock.frame(1 / 30, {});
    expect(model.group.visible).toBe(true); // (in the bay)
    // walk through the lobby to the concourse: the bay two doors back, out of sight
    const { layout } = dock.debug();
    const doorOf = (a, b) => [...layout.doors.values()].find((d) => [d.a, d.b].includes(a) && [d.a, d.b].includes(b));
    const legs = [doorOf('bay', 'lobby'), doorOf('lobby', 'concourse')];
    for (let i = 0; i < 1800 && dock.info().room !== 'concourse'; i++) {
      const me = dock.debug();
      const d = me.room === 'bay' ? legs[0] : legs[1];
      const to = { x: d.x, z: d.z - 3 };
      dock.turn(me.yaw - Math.atan2(-(to.x - me.x), -(to.z - me.z)), 0);
      dock.frame(1 / 30, { move: 1, run: true });
    }
    expect(dock.info().room).toBe('concourse');
    for (let i = 0; i < 30; i++) dock.frame(1 / 30, {}); // (the doors behind shut)
    expect(model.group.visible).toBe(false);
    dock.leave();
    wait(dock, () => dock.phase !== 'rise');
    expect(model.group.visible).toBe(true);
  });

  it('jumps once a press, held or not, and keeps a press made just before landing', async () => {
    const { dock, model } = rig();
    dock.start({ station, mouth, ship, model, kind: 'falcon' });
    await flush();
    fly(dock);
    wait(dock, () => dock.phase === 'inside');
    const dt = 1 / 60;
    // (takeoffs: off the floor after a step on it)
    let ups = 0;
    let down = true;
    const step = (input) => {
      dock.frame(dt, input);
      const y = dock.debug().y;
      if (down && y > 0.02) ups++;
      down = y <= 1e-6;
    };
    for (let i = 0; i < 240; i++) step({ jump: true }); // (four seconds held: one jump, not a hop each landing)
    expect(ups).toBe(1);
    for (let i = 0; i < 10; i++) step({});
    // pressed on the way down, a moment before the feet touch: it jumps as they do
    step({ jump: true });
    while (dock.debug().y < 0.25) step({});
    while (dock.debug().y > 0.15) step({}); // (falling, about 0.04 s off the floor)
    step({ jump: true });
    for (let i = 0; i < 60 && dock.debug().y > 1e-6; i++) step({});
    for (let i = 0; i < 30; i++) step({});
    expect(ups).toBe(3);
  });

  it('gives the ship back when the stick takes it before the field, and not after', async () => {
    const { dock, model, map, scene } = rig();
    dock.start({ station, mouth, ship, model, kind: 'falcon' });
    dock.shipStep(0.1);
    expect(dock.stick()).toBe(true);
    expect(dock.phase).toBe(null);
    expect(dock.shipStep(0.1)).toBe(null);
    expect(scene.getObjectByName('station-inside')).toBeUndefined();
    expect(model.group.parent).toBe(map);
    // past the field it holds
    const again = rig();
    again.dock.start({ station, mouth, ship, model: again.model, kind: 'falcon' });
    // (within the field: three of the mouth's radii, 4.5 here; at 3 off)
    let at = null;
    for (let i = 0; i < 600 && (!at || Math.hypot(at.x - 40, at.y - 3, at.z + 5) > 3); i++) at = again.dock.shipStep(1 / 30);
    expect(again.dock.stick()).toBe(false);
    expect(again.dock.phase).toBe('runIn');
    fly(again.dock);
    expect(again.dock.phase).toBe('lift');
  });

  it('holds the lift, lamps going round, until the inside is ready', async () => {
    let ready;
    const { dock, model } = rig({ prepare: () => new Promise((r) => (ready = r)) });
    dock.start({ station, mouth, ship, model, kind: 'falcon' });
    await flush(); // (the kit settles first: the inside's warming is asked for once it has)
    fly(dock);
    expect(dock.phase).toBe('lift');
    for (let i = 0; i < 30 * (3 + 2); i++) dock.frame(1 / 30);
    expect(dock.phase).toBe('lift');
    expect(dock.info().lamps.round).not.toBe(null);
    ready();
    await flush();
    dock.frame(1 / 30);
    expect(dock.phase).toBe('inside');
  });

  it('gives up a lift held too long, and goes back up and out', async () => {
    const { dock, model } = rig({ prepare: () => new Promise(() => {}) });
    dock.start({ station, mouth, ship, model, kind: 'falcon' });
    fly(dock);
    for (let i = 0; i < 2 * (3 + LIFT.hold) && dock.phase === 'lift'; i++) dock.frame(0.5);
    expect(dock.phase).toBe('rise');
    expect(dock.info().failed).toBe(true);
  });

  it('puts everything back on abort, whatever the phase', async () => {
    const { dock, model, map, scene } = rig();
    dock.start({ station, mouth, ship, model, kind: 'falcon' });
    await flush();
    fly(dock);
    wait(dock, () => dock.phase === 'inside');
    dock.abort();
    expect(dock.phase).toBe(null);
    expect(map.visible).toBe(true);
    expect(model.group.parent).toBe(map);
    expect(model.group.scale.x).toBe(1);
    expect(scene.getObjectByName('station-inside')).toBeUndefined();
    expect(scene.getObjectByName('dock-walker')).toBeUndefined();
  });

  it('asks for who walks as the build starts, and readies them behind the lift: no stand-in once you’re out', async () => {
    const scene = new THREE.Scene();
    const map = new THREE.Group();
    scene.add(map);
    const group = new THREE.Group();
    group.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.26)));
    map.add(group);
    const model = { group, update: () => {}, park: () => {} };
    const asked = [];
    const posed = [];
    const lead = { model: new THREE.Group(), update: () => {}, after: (dt, motion, frame) => posed.push(frame.forward.clone()), dispose: () => {} };
    lead.model.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.8, 0.3)));
    const crew = { PARTY: { falcon: [{ id: 'chewie', src: { url: '/chewie.glb' } }] }, loadCrewFigure: async (who) => (asked.push(who.id), lead), builtFigure: () => null };
    const readied = [];
    const prepare = (roots) => (readied.push(roots), Promise.resolve());
    const dock = createDock({ scene, map, prepare, load: async () => crew, reduced: true, inside: { load: () => null, forget: () => {}, sky: false } });
    dock.start({ station, mouth, ship, model, kind: 'falcon' });
    await flush();
    await flush();
    expect(asked).toEqual(['chewie']); // (asked for on the run in, not as you step out)
    fly(dock);
    wait(dock, () => dock.phase === 'inside');
    // (their shaders made with the inside's, behind the lift)
    const walker = scene.getObjectByName('dock-walker');
    expect(readied.some((roots) => roots.includes(walker))).toBe(true);
    const figure = walker.getObjectByName('dock-walker-figure');
    expect(figure.visible).toBe(true);
    expect(walker.children.filter((c) => c.isMesh && c.visible)).toEqual([]); // (the stand-in gone)
    // posed once placed, facing the way you walk
    dock.frame(1 / 30, { move: 1 });
    expect(posed.length).toBeGreaterThan(0);
    expect(posed.at(-1).length()).toBeCloseTo(1);
    expect(dock.lead()).toBe(walker);
    expect(asked).toEqual(['chewie']); // (asked for once)
  });

  it('sets the scene’s lights for indoors only while it hides the map', async () => {
    const { dock, model } = rig();
    const key = new THREE.DirectionalLight('#ff0000', 9);
    const fill = new THREE.DirectionalLight('#ff0000', 9);
    const ambient = new THREE.AmbientLight('#ff0000', 9);
    dock.light(key, fill, ambient);
    expect(key.intensity).toBe(9);
    dock.start({ station, mouth, ship, model, kind: 'falcon' });
    await flush();
    fly(dock);
    dock.light(key, fill, ambient);
    expect(key.intensity).toBe(INDOORS.key.intensity);
    expect(key.position.y).toBeGreaterThan(40); // (from the roof)
    expect(ambient.intensity).toBe(INDOORS.ambient.intensity);
    expect(ambient.intensity).toBeLessThan(fill.intensity); // (a lit side and a shaded one)
  });

  it('has the hangar and the ship lent to it wear a hangar’s reflections while it hides the map, never the scene', async () => {
    const scene = new THREE.Scene();
    const map = new THREE.Group();
    scene.add(map);
    const group = new THREE.Group();
    const hull = new THREE.MeshStandardMaterial();
    group.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.26), hull));
    map.add(group);
    let rim = null;
    const model = { group, update: () => {}, park: () => {}, rim: (r) => (rim = r) };
    const made = [];
    const indoor = new THREE.Texture();
    const env = { make: (glow) => (made.push(glow), { texture: indoor, dispose: () => {} }), dispose: () => {} };
    const space = new THREE.Texture();
    scene.environment = space;
    const dock = createDock({ scene, map, load: async () => face, reduced: true, env, inside: { load: () => null, forget: () => {}, sky: false } });
    const key = new THREE.DirectionalLight();
    const fill = new THREE.DirectionalLight();
    const ambient = new THREE.AmbientLight();
    dock.start({ station, mouth, ship, model, kind: 'falcon' });
    await flush();
    expect(made).toEqual([LOOKS.own.glow]); // (made as the inside is built, in its glow)
    dock.light(key, fill, ambient);
    expect(hull.envMap).toBe(null); // (the run in: the map's)
    fly(dock);
    dock.frame(1 / 60, {}); // (the ship lent to the lift)
    dock.light(key, fill, ambient);
    expect(hull.envMap).toBe(indoor);
    const deck = scene.getObjectByName('lift-deck');
    expect(deck.material.envMap).toBe(indoor);
    expect(scene.environment).toBe(space); // (the scene's own left alone)
    expect(rim.colour.getHexString()).not.toBe('000000'); // (the ship's edges in the station's colour)
    expect(rim.dir.dot(fill.position.clone().normalize())).toBeCloseTo(1);
    wait(dock, () => dock.phase === 'inside');
    dock.light(key, fill, ambient);
    expect(hull.envMap).toBe(indoor);
    dock.abort();
    expect(hull.envMap).toBe(null); // (the ship back on the map with the space's)
    expect(scene.environment).toBe(space);
  });
});

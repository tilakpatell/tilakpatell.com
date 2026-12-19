import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BOOM, boomIn, createFlightScene } from './scene';
import { SHIP, stepShip } from './flightRules';
import { chaseOf } from './flownShip';
import { planetSpecOf } from './planets';
import { STRIP } from './look';
import { FOOT_FOV, METRE } from '../../universe/shared/foot';
import { loadHeroShip } from '../../universe/shared/ship';
import { GROUND_CLEAR } from './walker';

// whether the camera's projection is the one its fov, near and far make
const projected = (camera) => {
  const c = camera.clone();
  c.updateProjectionMatrix();
  return c.projectionMatrix.equals(camera.projectionMatrix);
};

const ship = { x: 100, y: 300, z: -50, pitch: 0, yaw: 0.4, roll: 0, speed: 0 };
const at = [90, 0, -40];

describe('the flight’s camera', () => {
  it('chases the ship, as it always has', () => {
    const view = createFlightScene({ spec: planetSpecOf('hoth'), palette: STRIP });
    view.place(ship, at, 0);
    expect(view.camera.fov).toBe(62);
    // (behind the ship and over it, the ship where it is less the origin)
    expect(view.ship.position.toArray()).toEqual([10, 300, -10]);
    expect(view.camera.position.distanceTo(view.ship.position)).toBeGreaterThan(20);
    expect(view.camera.position.y).toBeGreaterThan(view.ship.position.y);
    view.dispose();
  });

  it.each([false, true])('keeps the same framing from rest through the burn and back (seated %s)', (seated) => {
    const view = createFlightScene({ spec: planetSpecOf('hoth'), palette: STRIP });
    view.seat(seated);
    view.place(ship, at, 1);
    const offset = () => view.camera.position.clone().sub(view.ship.position);
    const start = offset();
    let flying = ship;
    for (const speed of [40, SHIP.speedMax, SHIP.burn, SHIP.burn, SHIP.speedMax, 40, 0]) {
      const dt = speed === SHIP.burn ? 1 / 30 : 1 / 60;
      flying = stepShip({ ...flying, speed }, { throttle: speed > SHIP.speedMax ? 1 : 0 }, dt);
      view.place(flying, at, dt);
      expect(offset().distanceTo(start)).toBeLessThan(1e-6);
      expect(view.camera.fov).toBe(62);
    }
    view.dispose();
  });

  it('still eases a turn across a floating origin shift', () => {
    const view = createFlightScene({ spec: planetSpecOf('hoth'), palette: STRIP });
    view.place({ ...ship, yaw: 0 }, at, 0);
    view.shift([50000, 0, 0]);
    view.place(ship, [at[0] + 50000, 0, at[2]], 1 / 60);
    const turning = view.camera.position.x - view.ship.position.x;
    view.place(ship, at, 0);
    expect(turning).toBeGreaterThan(0);
    expect(turning).toBeLessThan(view.camera.position.x - view.ship.position.x);
    view.dispose();
  });

  it.each(['cruiser', 'destroyer'])('follows a %s through a tight turn and resets only on a jump', async (kind) => {
    const view = createFlightScene({ spec: planetSpecOf('hoth'), palette: STRIP });
    // The built hull arrives over the wedge, before its model file.
    const hero = await loadHeroShip({ kind, saves: {}, textures: () => ({}), take: () => null });
    view.place(ship, at, 0);
    view.wear(hero.group, { scale: 1 / METRE, chase: chaseOf(hero) });
    const dt = 1 / 60;
    let s = { ...ship, speed: SHIP.speedMax };
    view.place(s, at, dt);
    expect(view.sight().boom).toBeGreaterThan(hero.length / METRE);
    view.place(s, at, 0); // finish the change of boom length before measuring its turn
    const angle = () => Math.atan2(view.camera.position.x - view.ship.position.x, view.camera.position.z - view.ship.position.z);
    let previous = angle();
    for (let i = 0; i < 60; i++) {
      // Exercise the camera at the same angular rate even on the longest boom.
      s = stepShip(s, { yaw: 1 }, dt);
      view.place(s, at, dt);
      const now = angle();
      expect(now - previous).toBeGreaterThan(0);
      expect(now - previous).toBeLessThanOrEqual(SHIP.yawRate * dt + 1e-9);
      previous = now;
    }
    view.place({ ...s, x: s.x + 1000, yaw: 0 }, at, dt);
    expect(angle()).toBeCloseTo(0, 9);
    hero.dispose();
    view.dispose();
  });

  it('keeps the chase camera over the rock or the ground it would sit in, and lets it be where there’s none', () => {
    const view = createFlightScene({ spec: planetSpecOf('hoth'), palette: STRIP });
    view.place(ship, at, 0);
    const free = view.camera.position.y;
    // (a rock taller than the camera where it is: held above the f + 0.35 safety floor immediately and smoothly damped up to f + 1.5)
    view.setFloor(() => free + 10);
    view.place(ship, at, 1 / 30);
    expect(view.camera.position.y).toBeGreaterThanOrEqual(free + 10 + 0.35 - 1e-5);
    expect(view.camera.position.y).toBeLessThan(free + 10 + 1.5);
    for (let i = 0; i < 30; i++) view.place(ship, at, 1 / 30);
    expect(view.camera.position.y).toBeCloseTo(free + 10 + 1.5, 3);
    expect(view.ship.position.toArray()).toEqual([10, 300, -10]);
    // (lower ground, or none known: the chase as ever)
    view.setFloor(() => free - 50);
    view.place(ship, at, 1);
    view.place(ship, at, 1);
    expect(view.camera.position.y).toBeCloseTo(free, 1);
    view.setFloor(() => NaN);
    view.place(ship, at, 1);
    expect(view.camera.position.y).toBeCloseTo(free, 1);
    // (on foot, the walker's own view: it keeps its own ground)
    view.setFloor(() => 1000);
    view.look({ pos: [1, 2, 3], look: [1, 2, -5], up: [0, 1, 0] });
    view.place(ship, at, 1 / 30);
    expect(view.camera.position.toArray()).toEqual([1, 2, 3]);
    view.dispose();
  });

  it('comes in along the boom where a rock stands between it and the ship, and goes back out past it', () => {
    const view = createFlightScene({ spec: planetSpecOf('hoth'), palette: STRIP });
    view.place(ship, at, 0);
    const free = view.camera.position.clone();
    const s = view.ship.position.clone();
    const far = free.distanceTo(s);
    // (a rock 12 m tall across the boom, half way along it, 3 m round)
    const mid = free.clone().lerp(s, 0.5);
    const rock = (x, z) => (Math.hypot(x - mid.x, z - mid.z) < 3 ? 312 : 280);
    view.setFloor(rock);
    view.place(ship, at, 1 / 30);
    const near = view.camera.position.distanceTo(s);
    expect(near).toBeLessThan(far * 0.55);
    expect(near).toBeGreaterThanOrEqual(BOOM.min - 1e-6);
    // (the ship in sight: nothing along the boom stands over it)
    const e = view.camera.position;
    for (let t = 0.05; t < 1; t += 0.05) expect(e.y + (s.y - e.y) * t).toBeGreaterThan(rock(e.x + (s.x - e.x) * t, e.z + (s.z - e.z) * t));
    // (the rock gone: back out on the chase's lag)
    view.setFloor(() => 280);
    for (let i = 0; i < 4; i++) view.place(ship, at, 1);
    expect(view.camera.position.distanceTo(free)).toBeLessThan(0.1);
    view.dispose();
  });

  it('holds the boom in a moment after the rock has passed, so trees going by don’t pump it', () => {
    const view = createFlightScene({ spec: planetSpecOf('hoth'), palette: STRIP });
    view.place(ship, at, 0);
    const s = view.ship.position.clone();
    const mid = view.camera.position.clone().lerp(s, 0.5);
    view.setFloor((x, z) => (Math.hypot(x - mid.x, z - mid.z) < 3 ? 312 : 280));
    view.place(ship, at, 1 / 30);
    const near = view.camera.position.distanceTo(s);
    view.setFloor(() => 280);
    // (inside the hold: still in)
    for (let t = 0; t < BOOM.hold - 0.15; t += 0.1) view.place(ship, at, 0.1);
    expect(view.camera.position.distanceTo(s)).toBeCloseTo(near, 5);
    // (past it: out on the chase's lag)
    for (let i = 0; i < 4; i++) view.place(ship, at, 0.1);
    expect(view.camera.position.distanceTo(s)).toBeGreaterThan(near + 2);
    view.dispose();
  });

  it('comes in no nearer than the hull it wears reaches, and turns to the ship as it does', () => {
    const view = createFlightScene({ spec: planetSpecOf('hoth'), palette: STRIP });
    // (a ship 24 m long: 12 m from its place to its tail)
    const big = new THREE.Mesh(new THREE.BoxGeometry(10, 4, 24));
    view.wear(big);
    view.place(ship, at, 0);
    const s = view.ship.position.clone();
    const ahead = new THREE.Vector3();
    view.camera.getWorldDirection(ahead);
    const off = (v) => ahead.angleTo(v.clone().sub(view.camera.position).normalize());
    const freeAngle = off(s);
    // (a rock over the boom right the way along it, 330 m tall)
    view.setFloor((x, z, y) => (y > 330 ? NaN : 330));
    for (let i = 0; i < 20; i++) view.place(ship, at, 1 / 30);
    expect(view.camera.position.distanceTo(s)).toBeGreaterThanOrEqual(12 + 1 - 1e-6);
    view.camera.getWorldDirection(ahead);
    expect(off(s)).toBeLessThan(freeAngle);
    view.dispose();
  });

  it('stays under a tree’s crown where the ship rests under it, not lifted over the tree', () => {
    const view = createFlightScene({ spec: planetSpecOf('hoth'), palette: STRIP });
    view.place(ship, at, 0);
    const free = view.camera.position.clone();
    // (a crown from 330 m to 345 m over everything round the ship: a point inside it is under its top)
    view.setFloor((x, z, y) => (y >= 330 ? 345 : 280));
    for (let i = 0; i < 5; i++) view.place(ship, at, 1 / 30);
    expect(view.camera.position.distanceTo(free)).toBeLessThan(0.5);
    view.dispose();
  });

  it('keeps the boom out where the ship rests inside a tree: no line from it is clear', () => {
    const view = createFlightScene({ spec: planetSpecOf('hoth'), palette: STRIP });
    view.place(ship, at, 0);
    const free = view.camera.position.clone();
    const s = view.ship.position.clone();
    // (a tree 4 m round round the ship, 320 m tall; nothing anywhere else)
    view.setFloor((x, z) => (Math.hypot(x - s.x, z - s.z) < 4 ? 320 : 280));
    view.place(ship, at, 1 / 30);
    expect(view.camera.position.distanceTo(free)).toBeLessThan(0.5);
    view.dispose();
  });

  it('says for the checks where the ship falls in the picture and whether anything stands between', () => {
    const view = createFlightScene({ spec: planetSpecOf('hoth'), palette: STRIP });
    view.place(ship, at, 0);
    const open = view.sight();
    expect(open.chase).toBe(true);
    expect(open.clear).toBe(true);
    expect(Math.abs(open.ndc[0])).toBeLessThan(0.5);
    expect(open.ndc[2]).toBeLessThan(1);
    expect(open.boom).toBeCloseTo(view.camera.position.distanceTo(view.ship.position), 5);
    // (a wall across the line, where the camera may not come in for: blocked)
    const mid = view.camera.position.clone().lerp(view.ship.position, 0.5);
    view.setFloor((x, z) => (Math.hypot(x - mid.x, z - mid.z) < 3 ? 330 : 280));
    expect(view.sight().clear).toBe(false);
    view.dispose();
  });

  it('takes a view’s own lens when it brings one, and gives the chase’s back with the chase', () => {
    const view = createFlightScene({ spec: planetSpecOf('hoth'), palette: STRIP });
    view.place(ship, at, 0);
    view.look({ pos: [30, 340, 20], look: [10, 300, -10], up: [0, 1, 0], fov: 50, near: 1 });
    view.place(ship, at, 0.016);
    expect(view.camera.fov).toBe(50);
    expect(view.camera.near).toBe(1);
    expect(projected(view.camera)).toBe(true);
    // (an arrival's camera let go: the chase's lens, not the arrival's, from the next frame)
    view.look(null);
    view.place(ship, at, 0);
    expect(view.camera.fov).toBe(62);
    expect(view.camera.near).toBe(1);
    expect(projected(view.camera)).toBe(true);
    // (a walker's view brings none: the foot's lens, as ever)
    view.look({ pos: [12, 302, -8], look: [10, 301, -20], up: [0, 1, 0] });
    view.place(ship, at, 0.016);
    expect(view.camera.fov).toBe(FOOT_FOV);
    view.dispose();
  });

  it('stands on foot where a walker’s view puts it, and gives the chase back', () => {
    const view = createFlightScene({ spec: planetSpecOf('hoth'), palette: STRIP });
    view.place(ship, at, 0);
    const chased = view.camera.position.clone();
    // (a view minus the origin, as the walker hands it: over its shoulder, looking on)
    view.look({ pos: [1, 2, 3], look: [1, 2, -5], up: [0, 1, 0] });
    view.place(ship, at, 1 / 30);
    expect(view.camera.position.toArray()).toEqual([1, 2, 3]);
    expect(view.camera.fov).toBe(FOOT_FOV);
    const ahead = view.camera.getWorldDirection(view.camera.position.clone());
    expect(ahead.z).toBeCloseTo(-1, 9);
    // the sky round the camera, the parked ship where it stands
    expect(view.sky.position.toArray()).toEqual([1, 2, 3]);
    expect(view.ship.position.toArray()).toEqual([10, 300, -10]);
    view.look(null);
    view.place(ship, at, 1 / 30);
    expect(view.camera.fov).toBe(62);
    expect(view.camera.position.distanceTo(chased)).toBeLessThan(1e-6);
    view.dispose();
  });

  it('draws the ground in front of the lens on foot, where the walker’s camera stands so near it', () => {
    const view = createFlightScene({ spec: planetSpecOf('hoth'), palette: STRIP });
    view.place(ship, at, 0);
    expect(view.camera.near).toBe(1);
    view.look({ pos: [1, 2, 3], look: [1, 2, -5], up: [0, 1, 0] });
    view.place(ship, at, 1 / 30);
    // (held GROUND_CLEAR over the ground: the near plane well inside that, its corners too)
    expect(view.camera.near).toBeLessThan(GROUND_CLEAR / 2);
    expect(projected(view.camera)).toBe(true);
    view.look(null);
    view.place(ship, at, 1 / 30);
    expect(view.camera.near).toBe(1);
    expect(projected(view.camera)).toBe(true);
    view.dispose();
  });

  it('flies from the seat on V: under the canopy, down the nose, banking with the ship, the ship not drawn', () => {
    const view = createFlightScene({ spec: planetSpecOf('hoth'), palette: STRIP });
    const banked = { ...ship, pitch: 0.2, roll: 0.5 };
    view.place(banked, at, 0);
    const chased = view.camera.position.clone();
    const level = view.camera.quaternion.clone();
    expect(view.ship.visible).toBe(true);
    view.seat(true);
    // (a second on: the blend is all the way there)
    view.place(banked, at, 1);
    view.place(banked, at, 1 / 30);
    expect(view.ship.visible).toBe(false);
    expect(view.camera.position.distanceTo(view.ship.position)).toBeLessThan(2);
    expect(view.camera.fov).toBe(62);
    // (the lens is the ship's own frame: its nose, and its roll)
    const q = view.camera.quaternion;
    expect(Math.abs(q.dot(view.ship.quaternion))).toBeCloseTo(1, 6);
    // on foot the parked ship is drawn again, and back in it the seat is where it was left
    view.look({ pos: [1, 2, 3], look: [1, 2, -5], up: [0, 1, 0] });
    view.place(banked, at, 1 / 30);
    expect(view.ship.visible).toBe(true);
    expect(view.camera.position.toArray()).toEqual([1, 2, 3]);
    view.look(null);
    view.place(banked, at, 1 / 30);
    expect(view.ship.visible).toBe(false);
    // and the chase again, just as it was
    view.seat(false);
    view.place(banked, at, 1);
    view.place(banked, at, 1);
    view.place(banked, at, 1);
    expect(view.ship.visible).toBe(true);
    expect(view.camera.position.distanceTo(chased)).toBeLessThan(1e-3);
    expect(Math.abs(view.camera.quaternion.dot(level))).toBeCloseTo(1, 6);
    expect(view.camera.up.toArray()).toEqual([0, 1, 0]);
    view.dispose();
  });
});

describe('the flight’s ship', () => {
  const box = (w, h, d) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial());

  it('is a wedge until it wears another, which flies in its place', () => {
    const view = createFlightScene({ spec: planetSpecOf('hoth'), palette: STRIP });
    const wedge = view.ship.children[0];
    expect(view.ship.name).toBe('flight-ship');
    expect(wedge.visible).toBe(true);
    const model = new THREE.Group();
    model.add(box(2, 1, 4));
    const worn = view.wear(model, { scale: 3, rest: 2.5 });
    expect(wedge.visible).toBe(false);
    const holder = view.ship.getObjectByName('flight-ship-worn');
    expect(holder.scale.x).toBe(3);
    expect(holder.children).toEqual([model]);
    // (it moves and turns as the ship does)
    view.place(ship, at, 0);
    expect(holder.getWorldPosition(new THREE.Vector3()).x).toBeCloseTo(10, 6);
    worn.off();
    expect(wedge.visible).toBe(true);
    expect(view.ship.getObjectByName('flight-ship-worn')).toBeUndefined();
    expect(model.parent).toBeNull();
    view.dispose();
  });

  it('stands what it wears on the ground a parked ship rests over, by what shows of it', () => {
    const view = createFlightScene({ spec: planetSpecOf('hoth'), palette: STRIP });
    const model = new THREE.Group();
    model.add(box(2, 1, 4)); // (a metre high about its middle: three once it's drawn three times the size)
    const standIn = box(2, 40, 4);
    standIn.visible = false; // (put away: not what it is measured by)
    model.add(standIn);
    // (banked as it comes: measured level all the same)
    view.place({ ...ship, roll: 1.2, pitch: 0.4 }, at, 0);
    const worn = view.wear(model, { scale: 3, rest: 2.5 });
    const holder = view.ship.getObjectByName('flight-ship-worn');
    expect(holder.position.y).toBeCloseTo(-2.5 + 1.5, 6);
    // (its own model, another shape: stood again)
    model.children[0].geometry = new THREE.BoxGeometry(2, 4, 4);
    worn.fit();
    expect(holder.position.y).toBeCloseTo(-2.5 + 6, 6);
    expect(holder.parent).toBe(view.ship);
    worn.off();
    view.dispose();
  });

  it('brings the chase nearer a ship smaller than the wedge, and gives it back', () => {
    const view = createFlightScene({ spec: planetSpecOf('hoth'), palette: STRIP });
    view.place(ship, at, 0);
    const far = view.camera.position.distanceTo(view.ship.position);
    const worn = view.wear(new THREE.Group(), { chase: 0.5 });
    view.place(ship, at, 0);
    expect(view.camera.position.distanceTo(view.ship.position)).toBeCloseTo(far / 2, 6);
    worn.off();
    view.place(ship, at, 0);
    expect(view.camera.position.distanceTo(view.ship.position)).toBeCloseTo(far, 6);
    view.dispose();
  });
});

describe('the chase camera’s boom', () => {
  const eyeAt = () => new THREE.Vector3(0, 10, 20);
  it('leaves the eye where nothing stands across it', () => {
    const eye = eyeAt();
    expect(boomIn(eye, 0, 0, 0, () => -5)).toBe(false);
    expect(eye.toArray()).toEqual([0, 10, 20]);
    expect(boomIn(eye, 0, 0, 0, () => NaN)).toBe(false);
  });
  it('brings it in to short of the first thing across it with binary refinement, never nearer than BOOM.min', () => {
    const eye = eyeAt();
    // (a wall at z 15 to 17, 20 m tall; 5 bisection steps narrow the ~1.25 m step to < 0.05 m)
    expect(boomIn(eye, 0, 0, 0, (x, z) => (z > 15 && z < 17 ? 20 : -5))).toBe(true);
    expect(eye.z).toBeLessThanOrEqual(15);
    expect(eye.z).toBeGreaterThan(14.9);
    const close = eyeAt();
    boomIn(close, 0, 0, 0, () => 50);
    expect(close.length()).toBeCloseTo(BOOM.min, 5);
  });
});

it('keeps the Destroyer’s keel over its site as the origin moves and a new model comes in', () => {
  const view = createFlightScene({ spec: planetSpecOf('hoth'), palette: STRIP });
  view.hideStandIn();
  view.place(ship, at);
  expect(view.ship.children.some((o) => o.visible)).toBe(false);
  const hull = new THREE.Mesh(new THREE.BoxGeometry(970, 300, 1600));
  const site = { mode: 'hover', x: 120, z: 10, keel: 700, heading: 0.5 };
  const carrier = view.wear(hull, { site, rest: 2.5, chase: 120 });
  const fighter = view.wear(new THREE.Mesh(new THREE.BoxGeometry(8, 8, 7)), { rest: 2.5 });
  for (const origin of [at, [1000, 200, 3000]]) {
    hull.scale.y *= 1.1;
    carrier.fit();
    view.place(ship, origin);
    view.scene.updateMatrixWorld(true);
    expect(new THREE.Box3().setFromObject(hull).min.y).toBeCloseTo(site.keel - origin[1]);
    expect(view.sight().boom).toBeLessThan(40);
  }
  fighter.off();
  carrier.off();
  expect(view.scene.getObjectByName('flight-carrier')).toBeUndefined();
  view.dispose();
});

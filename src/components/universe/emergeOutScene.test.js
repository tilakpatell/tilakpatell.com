import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { EMERGE_LENGTH, EMERGE_SHOT } from '../../lib/emergeShot';
import { EMERGE_OUT, emergeStart } from './emergeOut';
import { createEmergeShot } from './emergeOutScene';
import { chaseViewOf } from './flightRig';
import { GUN } from './gunPortal';
import { goalAt, noseOf, spawn } from './ship';

// a crossing as lib/emerge.js hands one over: `out()` is the overlay’s way out beginning
function crossing(name) {
  const fns = new Set();
  const asked = [];
  return {
    asked,
    taken: (names) => (asked.push(names), name ? { name, onOut: (fn) => (fns.add(fn), () => fns.delete(fn)) } : null),
    out: () => [...fns].forEach((fn) => fn()),
    get heard() {
      return fns.size;
    },
  };
}
// the chase view as the scene makes it, the camera’s way round on the ship’s own
const camQOf = (s) => new THREE.Quaternion().setFromEuler(new THREE.Euler(s.pitch || 0, s.heading, -(s.bank || 0), 'YXZ'));
const chase = (s) => chaseViewOf(s, camQOf(s), { pace: s.speed });
// where a view puts the camera (applyView’s, the map unturned)
const eyeOf = (v) => v.target.clone().addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat), -v.dist);
// a point in the ship’s own frame: x right, y up, z behind
const inShip = (s, p) => p.clone().sub(new THREE.Vector3(s.x, s.y, s.z)).applyQuaternion(camQOf(s).invert());

function setUp(name, sel, o = {}) {
  const c = crossing(name);
  const parent = new THREE.Group();
  let woken = 0;
  const shot = createEmergeShot({ parent, taken: c.taken, invalidate: () => woken++, ...o });
  const start = shot.begin(sel);
  return { c, parent, shot, start, woken: () => woken };
}

describe('the way out of a great portal, in the scene', () => {
  it('takes the crossing once, as the ship is placed, and only where it comes out', () => {
    const none = setUp(null, 'starwars');
    expect(none.start).toBeNull();
    expect(none.shot.on).toBe(false);
    expect(none.c.asked).toEqual([['gatehome', 'rifthome']]);
    // (taken, so no later visit is taken for it, but somewhere else: an arrival like any other)
    const wrong = setUp('gatehome', 'rickmorty');
    expect(wrong.start).toBeNull();
    expect(wrong.shot.on).toBe(false);
    expect(wrong.c.heard).toBe(0);
  });

  it('puts the ship in the gate’s mouth, nose out, the gate lit, held till the way out begins', () => {
    const { shot, start, c } = setUp('gatehome', 'starwars');
    expect(start).toEqual(emergeStart('gatehome').ship);
    expect(shot.on).toBe(true);
    expect(c.heard).toBe(1);
    shot.frame(1 / 60);
    expect(shot.flash).toBe(1);
    const s = spawn(null, start);
    for (let i = 0; i < 30; i++) {
      const held = shot.ship(s, 1 / 60);
      expect([held.x, held.y, held.z]).toEqual([s.x, s.y, s.z]);
      expect(held.speed).toBe(0);
    }
    expect(shot.take()).toBe(0); // (not seen yet: nothing cuts it)
    expect(shot.on).toBe(true);
  });

  it('waits a little ahead of the ship, to its side and above, looking at it, the gate behind it', () => {
    const { shot, start } = setUp('gatehome', 'starwars');
    const s = spawn(null, start);
    const base = chase(s);
    const v = shot.view(base, s);
    const eye = inShip(s, eyeOf(v));
    expect(eye.z).toBeLessThan(0); // (ahead: the ship’s nose is −z)
    expect(eye.x).toBeGreaterThan(0); // (to its right: EMERGE_OUT.side)
    expect(eye.y).toBeGreaterThan(0);
    expect(eye.length()).toBeCloseTo(base.dist * EMERGE_SHOT.dist, 6);
    expect(v.target.distanceTo(new THREE.Vector3(s.x, s.y, s.z))).toBeLessThan(1e-9);
    // (the camera’s up is the ship’s, near enough: upright)
    expect(new THREE.Vector3(0, 1, 0).applyQuaternion(v.quat).y).toBeGreaterThan(0.8);
    // (the gate’s middle is behind the ship from where it looks)
    const g = goalAt('starwars').at;
    const toGate = new THREE.Vector3(...g).sub(eyeOf(v)).normalize();
    const looks = new THREE.Vector3(0, 0, -1).applyQuaternion(v.quat);
    expect(toGate.dot(looks)).toBeGreaterThan(0);
  });

  it('flies the ship out at its own cruise once the way out begins, and coasts smoothly after', () => {
    const { shot, start, c, woken } = setUp('gatehome', 'starwars');
    let s = spawn(null, start);
    c.out();
    expect(woken()).toBe(1);
    const dt = 1 / 60;
    let last = null;
    let t = 0;
    for (; shot.on && t < 5; t += dt) {
      s = shot.ship(s, dt, 7.5);
      shot.frame(dt);
      const base = chase(s);
      const v = shot.view(base, s);
      // (no jolt from one frame to the next: the camera moves with the ship, and round it smoothly)
      if (last) expect(eyeOf(v).distanceTo(last)).toBeLessThan(0.35);
      last = eyeOf(v);
      if (!shot.on) break;
    }
    expect(t).toBeCloseTo(EMERGE_LENGTH, 1);
    // (and on the last frame it is the chase view, to the number)
    const base = chase(s);
    expect(shot.view(base, s)).toBe(base);
    expect(last.distanceTo(eyeOf(base))).toBeLessThan(0.35);
    expect(s.speed).toBeCloseTo(7.5, 6);
    expect(shot.coast).toBeGreaterThan(0.9);
    expect(noseOf(s)[0] * (s.x - start.x) + noseOf(s)[2] * (s.z - start.z)).toBeGreaterThan(5);
    // (the gate’s flare dies down and coast finishes)
    for (let i = 0; i < 160; i++) shot.frame(dt);
    expect(shot.flash).toBe(0);
    expect(shot.coast).toBe(0);
    expect(shot.frame(dt)).toBe(false);
  });

  it('ends a swing a key or the stick cuts short, the camera eased on to the chase view', () => {
    const { shot, start, c } = setUp('gatehome', 'starwars');
    let s = spawn(null, start);
    c.out();
    for (let i = 0; i < 40; i++) s = shot.ship(s, 1 / 60);
    expect(shot.take()).toBe(EMERGE_OUT.take);
    expect(shot.on).toBe(false);
    const base = chase(s);
    expect(shot.view(base, s)).toBe(base);
    expect(shot.take()).toBe(0);
  });

  it('stands Rick’s portal open by the planet, the ship behind its goo, and shuts it a second after it’s out', () => {
    const { shot, start, c, parent } = setUp('rifthome', 'rickmorty');
    expect(start).toEqual(emergeStart('rifthome').ship);
    expect(parent.children.length).toBe(1);
    const carrier = parent.children[0];
    const door = carrier.getObjectByName('gun-portal');
    expect(door.visible).toBe(true);
    // (where the ship would have parked, carried with the planet: its frame is the planet’s place)
    expect(carrier.position.toArray()).toEqual(goalAt('rickmorty').at);
    // (held, it waits open with the ship, however long the overlay holds)
    for (let i = 0; i < 1200; i++) expect(shot.frame(1 / 60)).toBe(true);
    expect(door.visible).toBe(true);
    c.out();
    let s = spawn(null, start);
    const dt = 1 / 60;
    let shutBy = null;
    for (let t = 0; t < 3; t += dt) {
      if (shot.on) s = shot.ship(s, dt);
      if (!shot.frame(dt) && shutBy === null) shutBy = t;
    }
    expect(shutBy).toBeGreaterThan(EMERGE_OUT.shut);
    expect(shutBy).toBeLessThan(EMERGE_OUT.shut + GUN.close + 0.1);
    expect(parent.children.length).toBe(0); // (gone, and its pieces let go)
    expect(shot.flash).toBe(0); // (no gate here)
  });

  it('shuts Rick’s portal at once when the pilot takes the ship before then', () => {
    const { shot, c, parent } = setUp('rifthome', 'rickmorty');
    c.out();
    shot.frame(0.2);
    shot.take();
    let t = 0;
    while (shot.frame(1 / 60) && t < 3) t += 1 / 60;
    expect(t).toBeLessThan(GUN.close + 0.1);
    expect(parent.children.length).toBe(0);
  });

  it('with less motion, puts the ship out of the mouth, nose out, with no shot', () => {
    const { shot, start, c, parent } = setUp('rifthome', 'rickmorty', { reduced: true });
    expect(start).toEqual(emergeStart('rifthome').ship);
    expect(shot.on).toBe(false);
    expect(c.heard).toBe(0);
    expect(parent.children.length).toBe(0);
  });

  it('stops listening for the way out when the map goes first', () => {
    const { shot, c, parent } = setUp('rifthome', 'rickmorty');
    shot.dispose();
    expect(c.heard).toBe(0);
    expect(shot.on).toBe(false);
    expect(parent.children.length).toBe(0);
  });
});

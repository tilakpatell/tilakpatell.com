import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { THROWN, createOddityScene } from './oddityScene';
import { ODD, ZONES } from './sectorOddities';
import { HOME_SHIPS, HOME_THINGS, SHIPS, THINGS } from './portalSpillPlan';
import { portalById } from './portals';
import { SHOWS, surgeAt } from './portalShow';

const [RIFT, GATE] = ZONES;
const setup = () => {
  const parent = new THREE.Group();
  const events = [];
  const opened = [];
  const made = [];
  let burps = 0;
  const burped = [];
  const scene = createOddityScene(parent, {
    make: (kind) => (made.push(kind), { group: new THREE.Group(), fit: 1, update() {}, dispose() {} }),
    emit: (e) => events.push(e),
    burp: (id) => (burps++, burped.push(id)),
    portals: (points) => opened.push(points),
    rand: () => 0.5,
  });
  const camera = new THREE.PerspectiveCamera();
  const near = (zone, far = 800) => {
    const ship = { x: zone.at[0] + far, y: zone.at[1], z: zone.at[2], heading: 0.4 };
    camera.position.set(ship.x + 30, ship.y + 10, ship.z);
    camera.lookAt(...zone.at);
    camera.updateMatrixWorld(true);
    return ship;
  };
  const fly = (ship, from, to) => {
    for (let t = from; t < to; t += 0.05) scene.update(t, camera, ship);
  };
  const nearHome = (far = 300) => {
    const at = portalById('rmportal-back').at;
    camera.position.set(at[0] + far, at[1] + 10, at[2]);
    camera.lookAt(...at);
    camera.updateMatrixWorld(true);
    return { x: at[0] + far, y: at[1], z: at[2], heading: 0.4 };
  };
  return { parent, scene, events, opened, made, camera, near, nearHome, fly, burps: () => burps, burped };
};

describe('the odd things near the gates, made to happen', () => {
  it('throws only what the portal has, for oddities the rift has', () => {
    for (const [kind, list] of Object.entries(THROWN)) {
      expect([RIFT.first, ...RIFT.kinds]).toContain(kind);
      for (const what of list) expect([...THINGS, ...SHIPS]).toContain(what);
    }
  });

  it('greets a ship near the portal with a rush of things, the crew remarking on it, calmly', () => {
    const { scene, events, near, fly } = setup();
    const ship = near(RIFT);
    fly(ship, 0, ODD.first + 2);
    expect(events).toEqual([{ type: 'event', id: 'riftodd', sub: 'burp', calm: true }]);
    // the three of the rush are out, in the places kept for what is asked for
    const things = scene.spill.group.children.filter((o) => o.isMesh);
    expect(things.slice(-3).every((m) => m.visible)).toBe(true);
  });

  it('burps the portal for everything that comes out, the trickle’s too', () => {
    const { near, fly, burps } = setup();
    fly(near(RIFT), 0, 12);
    expect(burps()).toBeGreaterThan(4);
  });

  it('goes through the rift’s oddities: each thing or ship thrown out, little portals opened ahead of the ship', () => {
    const { events, opened, made, near, fly } = setup();
    const ship = near(RIFT);
    fly(ship, 0, 160);
    expect(events.map((e) => e.sub).sort()).toEqual([RIFT.first, ...RIFT.kinds].sort());
    for (const kind of ['meeseeks', 'gromflomite', 'zigerion']) expect(made).toContain(kind);
    expect(opened).toHaveLength(1);
    expect(opened[0]).toHaveLength(3);
    for (const p of opened[0]) {
      const d = p.distanceTo(new THREE.Vector3(ship.x, ship.y, ship.z));
      expect(d).toBeGreaterThan(80);
      expect(d).toBeLessThan(260);
    }
  });

  it('only speaks at the hyperspace gate: nothing thrown, nothing opened', () => {
    const { events, opened, near, fly, burps } = setup();
    fly(near(GATE, 3000), 0, 80);
    expect(events.map((e) => e.id)).toEqual(new Array(events.length).fill('gateodd'));
    expect(events[0].sub).toBe('hail');
    expect(events.length).toBe(1 + GATE.kinds.length);
    expect(opened).toHaveLength(0);
    expect(burps()).toBe(0); // (the portal is across the map: nothing comes out unseen)
  });

  it('spits one of somebody’s things out of the rift as each of its surges ends, flown past or not', () => {
    const { scene, camera, near } = setup();
    near(RIFT, 2000);
    let end = 0;
    while (surgeAt(SHOWS.rift, end) === 0) end += 0.01;
    while (surgeAt(SHOWS.rift, end) > 0) end += 0.01;
    const asked = () => scene.spill.group.children.filter((o) => o.isMesh).slice(-3).filter((m) => m.visible).length;
    for (let t = 0; t < end - 0.1; t += 0.05) scene.update(t, camera, null);
    expect(asked()).toBe(0);
    for (let t = end - 0.1; t < end + 1; t += 0.05) scene.update(t, camera, null);
    expect(asked()).toBe(1);
  });

  it('does nothing with nobody flying, and takes its spill with it when it goes', () => {
    const { parent, scene, events, near, camera } = setup();
    near(RIFT);
    for (let t = 0; t < 30; t += 0.05) scene.update(t, camera, null);
    expect(events).toEqual([]);
    scene.dispose();
    expect(parent.children).toHaveLength(0);
  });

  it('has the way home by the Citadel leak its own things, burping its own portal, and nothing near the rift', () => {
    const { scene, nearHome, fly, burped, events, made } = setup();
    fly(nearHome(), 0, 70);
    expect(scene.home.group.visible).toBe(true);
    expect(scene.spill.group.visible).toBe(false);
    expect(burped.length).toBeGreaterThan(5);
    expect(new Set(burped)).toEqual(new Set(['rmportal-back']));
    for (const kind of made) expect(HOME_SHIPS).toContain(kind);
    expect(events).toEqual([]); // (only the rift has oddities)
  });

  it('spits one of the Citadel’s things out of the way home as each of its surges ends', () => {
    const { scene, camera, nearHome } = setup();
    nearHome(500);
    let end = 0;
    while (surgeAt(SHOWS.back, end) === 0) end += 0.01;
    while (surgeAt(SHOWS.back, end) > 0) end += 0.01;
    const asked = () => scene.home.group.children.filter((o) => o.isMesh).slice(-3).filter((m) => m.visible);
    for (let t = 0; t < end - 0.1; t += 0.05) scene.update(t, camera, null);
    expect(asked()).toHaveLength(0);
    for (let t = end - 0.1; t < end + 1; t += 0.05) scene.update(t, camera, null);
    expect(asked()).toHaveLength(1);
    expect(HOME_THINGS.length).toBeGreaterThan(0);
  });
});

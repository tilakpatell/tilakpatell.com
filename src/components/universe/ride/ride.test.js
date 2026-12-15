import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MOUNTS } from '../../../lib/flight/turret';
import { createLiveProbe } from '../../cockpit/liveProbe';
import { createRide } from './ride';
import { crewOf, hasGunSeat, pairFor, pairOf } from './pairs';

// (a station's live probe, seen from outside: what it was asked to take and fit)
const { live, freeGenerator } = vi.hoisted(() => ({ live: {}, freeGenerator: () => {} }));
vi.mock('../../cockpit/liveProbe', () => ({ createLiveProbe: vi.fn(() => live.probe), sharpen: vi.fn() }));
vi.mock('three', async (original) => ({ ...await original(), PMREMGenerator: class { dispose = freeGenerator; } }));

// (no DOM: a canvas whose 2D context takes every call, enough for a station's textures)
const fakeCanvas = () => {
  const ctx = new Proxy(() => ctx, {
    get: (_, key) => (key === 'getImageData' || key === 'createImageData' ? () => ({ data: new Uint8ClampedArray(4 * 512 * 512), width: 512, height: 512 }) : key === 'measureText' ? () => ({ width: 10 }) : ctx),
    set: () => true,
    apply: () => ctx,
  });
  return { width: 0, height: 0, style: {}, getContext: () => ctx, addEventListener() {} };
};
let had;
beforeAll(() => {
  had = globalThis.document;
  globalThis.document = { createElement: () => fakeCanvas(), createElementNS: () => fakeCanvas(), addEventListener() {}, removeEventListener() {}, pointerLockElement: null };
});
afterAll(() => {
  globalThis.document = had;
});

const seat = (role, kind = 'falcon', aim = null) => ({ role, n: 3, pilot: { id: 'pilot', name: 'Alpha' }, gunner: { id: 'me', name: 'Bravo' }, kind, jump: false, aim, pair: pairOf(kind) });
// a client: the pack's seat in its snapshot, and the pilot flying a straight line
const clientWith = (s, poses = []) => ({
  x: { snapshot: () => [{ id: 'crew', view: { seat: s } }] },
  peers: new Map([['pilot', { snaps: poses }]]),
});
const pose = (i, at) => ({ x: 0, y: 0, z: -i * 10, heading: 0, pitch: 0, bank: 0, speed: 100, vy: 0, shield: 80, hidden: false, at });
const flush = () => new Promise((r) => setTimeout(r, 0));
const e2 = (key) => ({ key, preventDefault() {} });

describe('who has a gunner’s seat', () => {
  it('is every ship with a turret’s mount and its station: all but the Star Destroyer, which has its two and no seat built', () => {
    for (const kind of ['cruiser', 'falcon', 'xwing', 'rv']) expect(hasGunSeat(kind), kind).toBe(true);
    expect(pairOf('destroyer')).toMatchObject({ pilot: 'Vader', gunner: 'Piett', face: 'piett', pilotFace: 'vader' });
    expect(hasGunSeat('destroyer')).toBe(false);
    for (const kind of [null, undefined, 'tie', 'constructor']) expect(hasGunSeat(kind)).toBe(false);
  });
});

describe('the ride, in the scene', () => {
  it('tells the pack its kit as it changes, and once a second', () => {
    const act = vi.fn(() => true);
    const ride = createRide({ act });
    const client = clientWith(null);
    ride.tick(0, client, { flying: true, kind: 'rv' });
    ride.tick(100, client, { flying: true, kind: 'rv' });
    ride.tick(200, client, { flying: true, kind: 'rv', jump: true });
    ride.tick(1300, client, { flying: true, kind: 'rv', jump: true });
    expect(act.mock.calls.filter(([n]) => n === 'kit').map(([, k]) => k.jump)).toEqual([false, true, true]);
    ride.dispose();
  });
  it('tells the pack who you played in your cruiser, and seats the gunner’s word and faces as the crew link has them', () => {
    const act = vi.fn(() => true);
    const ride = createRide({ act });
    const crewed = { ...seat('pilot', 'cruiser'), pw: 'morty', gw: 'morty', pair: pairFor('cruiser', crewOf('cruiser', { pilot: 'morty', gunner: 'morty' })) };
    const client = clientWith(crewed);
    ride.tick(0, client, { flying: true, kind: 'cruiser', who: 'rick' });
    ride.tick(100, client, { flying: true, kind: 'cruiser', who: 'morty' });
    expect(act.mock.calls.filter(([n]) => n === 'kit').map(([, k]) => k.who)).toEqual(['rick', 'morty']);
    ride.tick(400, client, { flying: true, kind: 'cruiser', who: 'morty' });
    expect(ride.gunnerWho()).toBe('morty');
    // (the HUD: each place's face, by the one in that seat)
    const els = {};
    const root = { dataset: {}, style: { setProperty() {} }, querySelector: (sel) => { const g = /data-g="([^"]+)"/.exec(sel)[1]; return g === 'mark' ? null : (els[g] ??= { dataset: {}, textContent: '', hidden: true }); } };
    ride.place(root);
    expect(els.face.dataset.face).toBe('morty');
    expect(els.pilotFace.dataset.face).toBe('morty');
    expect(els.crew.textContent).toBe('Gunner: Morty · Bravo');
    ride.dispose();
  });
  it('rides the pilot’s ship once seated as the gunner, in its station', async () => {
    const note = vi.fn();
    const ride = createRide({ note, act: () => true });
    const poses = [pose(0, 1000), pose(1, 1100), pose(2, 1200), pose(3, 1300)];
    const client = clientWith(seat('gunner'), poses);
    ride.tick(1300, client, { flying: true, kind: 'xwing' });
    await flush();
    expect(note).toHaveBeenCalledWith('You’re Chewie, on Han’s guns');
    expect(ride.gunner()).toBe(false); // (no pose ridden yet)
    const ship = { x: 99, y: 0, z: 0, heading: 1, pitch: 0, bank: 0, speed: 0, vy: 0 };
    expect(ride.drive(ship, 1 / 60, 1450, client)).toBe(true);
    expect(ride.gunner()).toBe(true);
    expect(ship.x).toBeCloseTo(0, 6);
    expect(ship.z).toBeLessThan(-10);
    expect(ship.heading).toBe(0);
    expect(ride.pilotId()).toBe('pilot');
    await vi.dynamicImportSettled();
    expect(ride.debug().built).toBe('falcon');
    ride.dispose();
  });
  it('fires at the turret’s cadence while the trigger’s held, and locks hot', async () => {
    const fire = vi.fn();
    const act = vi.fn(() => true);
    const ride = createRide({ fire, act });
    const client = clientWith(seat('gunner', 'cruiser'), [pose(0, 0), pose(1, 100), pose(2, 200)]);
    ride.tick(200, client, { flying: true, kind: 'rv' });
    const ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0, speed: 0, vy: 0 };
    ride.drive(ship, 1 / 60, 300, client);
    await vi.waitFor(() => expect(ride.debug().built).toBe('cruiser'));
    // (the cruiser's belly gun points down: aim it there first)
    ride.pointer({ pointerType: 'touch', pointerId: 1, clientX: 0, clientY: 0 }, 'down');
    ride.pointer({ pointerType: 'touch', pointerId: 1, clientX: 0, clientY: 120 }, 'move');
    for (let i = 0; i < 60; i++) ride.step(1 / 60, 300 + i * 16, ship, []);
    expect(ride.key({ key: 'f', preventDefault() {} }, true)).toBe(true);
    const m = MOUNTS.cruiser;
    let now = 2000;
    for (let i = 0; i < 600; i++, now += 1000 / 60) ride.step(1 / 60, now, ship, []);
    const shots = fire.mock.calls.length;
    expect(shots).toBeGreaterThan(5);
    // never faster than its cadence
    expect(shots).toBeLessThanOrEqual(Math.ceil(10 / m.cadence) + 1);
    // held long enough, the guns lock and vent: some of the time not firing
    expect(shots).toBeLessThan(Math.floor(10 / m.cadence) - 5);
    // each shot along the aim, from the mount, at the turret's weapon
    const [at, dir, weapon, speed] = fire.mock.calls[0];
    expect(at).toHaveLength(3);
    expect(Math.hypot(...dir)).toBeCloseTo(1, 6);
    expect(dir[1]).toBeLessThan(0);
    expect(weapon).toBe('blaster');
    expect(speed).toBeGreaterThan(0);
    // and the gunner's aim said to the pack
    expect(act.mock.calls.some(([n, a]) => n === 'aim' && a.f === true)).toBe(true);
    ride.dispose();
  });
  it('keeps the flight’s keys while seated, and Esc leaves', async () => {
    const act = vi.fn(() => true);
    const ride = createRide({ act });
    const e = (key) => ({ key, preventDefault() {} });
    expect(ride.key(e('w'), true)).toBe(false); // (not seated: the flight's)
    ride.tick(0, clientWith(seat('gunner')), { flying: true, kind: 'rv' });
    await vi.dynamicImportSettled();
    expect(ride.debug().built).toBe('falcon');
    expect(ride.key(e('w'), true)).toBe(true);
    expect(ride.key(e('m'), true)).toBe(false); // (the map's still yours)
    ride.key(e('Escape'), true);
    expect(act).toHaveBeenCalledWith('leave');
    ride.dispose();
  });
  it('sits a well alone: its own mount’s guns from your own ship held still, nothing said to the room, Esc back up', async () => {
    const fire = vi.fn();
    const act = vi.fn(() => true);
    const note = vi.fn();
    const leave = vi.fn();
    const ride = createRide({ fire, act, note });
    expect(ride.solo('xwing', 'dorsal', { leave })).toBe(false); // (no wells walked to in an X-wing)
    expect(ride.solo('falcon', 'ventral', { leave })).toBe(true);
    ride.tick(0, null, { flying: true, kind: 'falcon' });
    await vi.dynamicImportSettled();
    expect(ride.seated()).toBe('gunner');
    const ship = { x: 5, y: 1, z: -3, heading: 0.4, pitch: 0, bank: 0, speed: 0, vy: 0 };
    let now = 0;
    for (let i = 0; i < 30; i++, now += 1000 / 60) ride.drive(ship, 1 / 60, now, null);
    expect(ride.gunner()).toBe(true);
    expect([ship.x, ship.y, ship.z]).toEqual([5, 1, -3]); // (your own ship, where it holds)
    // (the ventral well aims below the hull: its arc is the dorsal's mirrored)
    expect(ride.debug().aim.p).toBeLessThan(0);
    ride.key(e2('f'), true);
    for (let i = 0; i < 60; i++, now += 1000 / 60) ride.step(1 / 60, now, ship, []);
    expect(fire.mock.calls.length).toBeGreaterThan(2);
    const [at, dir, weapon] = fire.mock.calls[0];
    expect(dir[1]).toBeLessThan(0);
    expect(at[1]).toBeLessThan(ship.y);
    expect(weapon).toBe('blaster');
    expect(act.mock.calls.filter(([n]) => n === 'aim' || n === 'leave' || n === 'swap')).toEqual([]);
    ride.key(e2('Escape'), true);
    expect(leave).toHaveBeenCalledTimes(1);
    ride.solo(null);
    ride.tick(1000, null, { flying: true, kind: 'falcon' });
    expect(ride.seated()).toBe(null);
    expect([ship.x, ship.z]).toEqual([5, -3]); // (up from your own seat, not stepped out of someone else's ship)
    expect(note).not.toHaveBeenCalledWith('Back in your own ship');
    ride.dispose();
  });
  it('gets up from the guns on the page’s Esc as on its own, whichever hears the key first, and only once', async () => {
    const leave = vi.fn();
    const ride = createRide({ act: vi.fn(() => true) });
    expect(ride.escape()).toBe(false); // (not on the guns: Esc is the page's)
    ride.solo('falcon', 'dorsal', { leave });
    ride.tick(0, null, { flying: true, kind: 'falcon' });
    await vi.dynamicImportSettled();
    // the page heard it first (its Esc asks the scene's escape()), and took it: the guns' own keydown then lets it be
    expect(ride.escape()).toBe(true);
    const taken = { key: 'Escape', defaultPrevented: true, preventDefault() {} };
    expect(ride.key(taken, true)).toBe(true);
    expect(leave).toHaveBeenCalledTimes(1);
    // the guns heard it first: they take it, and the page's then sees it taken
    const fresh = { key: 'Escape', defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    ride.key(fresh, true);
    expect(fresh.defaultPrevented).toBe(true);
    expect(leave).toHaveBeenCalledTimes(2);
    ride.dispose();
  });
  it('changes seats on C, and flies on from where the ship was once the controls are handed over', async () => {
    const note = vi.fn();
    const act = vi.fn(() => true);
    const ride = createRide({ note, act });
    const e = (key) => ({ key, preventDefault() {} });
    let s = seat('gunner');
    const client = { ...clientWith(null, [pose(0, 0), pose(1, 100), pose(2, 200)]), x: { snapshot: () => [{ id: 'crew', view: { seat: s } }] } };
    ride.tick(200, client, { flying: true, kind: 'xwing' });
    const ship = { x: 50, y: 0, z: 0, heading: 0, pitch: 0, bank: 0, speed: 0, vy: 0 };
    ride.drive(ship, 1 / 60, 300, client);
    await vi.dynamicImportSettled();
    expect(ride.debug().built).toBe('falcon');
    ride.key(e('c'), true);
    expect(act).toHaveBeenCalledWith('swap');
    // handed over: the pilot now, the ship where it was (no step out of the hold)
    const at = { x: ship.x, z: ship.z };
    s = { ...seat('pilot', 'xwing'), pilot: { id: 'me', name: 'Bravo' }, gunner: { id: 'pilot', name: 'Alpha' } };
    ride.tick(600, client, { flying: true, kind: 'xwing' }, ship);
    expect(ride.seated()).toBe('pilot');
    expect(ship).toMatchObject(at);
    expect(note).toHaveBeenLastCalledWith('You’ve the controls · Gunner: Artoo');
    // and a pilot offers the controls on C too
    act.mockClear();
    expect(ride.key(e('c'), true)).toBe(true);
    expect(act).toHaveBeenCalledWith('swap');
    ride.dispose();
  });
  it('tells the pack the gunner’s target, never its own pilot’s ship, and warns of one closing from behind', async () => {
    const act = vi.fn(() => true);
    const ride = createRide({ act });
    const client = clientWith(seat('gunner'), [pose(0, 0), pose(1, 100), pose(2, 200)]);
    ride.tick(200, client, { flying: true, kind: 'rv' });
    const ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0, speed: 0, vy: 0 };
    ride.drive(ship, 1 / 60, 300, client);
    await vi.dynamicImportSettled();
    expect(ride.debug().built).toBe('falcon');
    // the pilot's own ship dead ahead, a foe beside it, another on the tail coming on
    const at = (x, y, z) => ({ x: ship.x + x, y: ship.y + y, z: ship.z + z });
    const targets = [
      { id: 'p:pilot', at: at(0, 0, -20), vel: { x: 0, y: 0, z: 0 } },
      { id: 'h:pilot:4', at: at(2, 0, -24), vel: { x: 0, y: 0, z: 0 } },
      { id: 'p:cy', at: at(0, 0, 25), vel: { x: 0, y: 0, z: -200 } },
    ];
    ride.key(e2('t'), true);
    ride.step(1 / 60, 400, ship, targets);
    expect(ride.debug().target).toBe('h:pilot:4');
    expect(act.mock.calls.filter(([n]) => n === 'aim').at(-1)[1].x).toBe('h:pilot:4');
    expect(ride.debug().behind).toMatchObject({ id: 'p:cy', clock: 6 });
    ride.dispose();
  });
  it('turns a turret on the pilot’s ship where the gunner aims', () => {
    const ride = createRide({ act: () => true });
    ride.tick(0, clientWith(seat('pilot', 'falcon', { y: 1, p: 0.5, f: false })), { flying: true, kind: 'falcon' });
    const pivot = new THREE.Group();
    for (let i = 0; i < 120; i++) ride.pilotFrame({ pivot, kind: 'falcon' }, 1 / 60);
    expect(pivot.children).toHaveLength(1);
    expect(pivot.children[0].rotation.y).toBeCloseTo(1, 6);
    ride.dispose();
  });

  it('gives a station live reflections from mid up: the sky alone first, fitted, then the station a face a frame', async () => {
    const env = new THREE.Texture();
    let turning = false;
    live.probe = {
      get turning() {
        return turning;
      },
      box: vi.fn(),
      take: vi.fn(() => new THREE.Texture()),
      fit: vi.fn(),
      face: vi.fn(() => ((turning = true), null)),
      dispose: vi.fn(),
    };
    const renderer = { capabilities: { getMaxAnisotropy: () => 16 }, shadowMap: { autoUpdate: true } };
    const ride = createRide({ renderer, tier: 'high', env: () => env, act: () => true });
    const poses = [pose(0, 1000), pose(1, 1100), pose(2, 1200), pose(3, 1300)];
    const client = clientWith(seat('gunner', 'xwing'), poses);
    ride.tick(1300, client, { flying: true, kind: 'falcon' });
    // (the station's module comes in its own time)
    await vi.waitFor(() => expect(live.probe.fit).toHaveBeenCalled(), { timeout: 4000 });
    expect(createLiveProbe).toHaveBeenCalledWith(expect.objectContaining({ size: 128 }));
    const [outside, inside] = live.probe.take.mock.calls[0];
    // (what's out there is the map's own environment; nothing of the station yet, its shaders not made)
    expect(outside.background).toBe(env);
    expect(inside.children).toHaveLength(0);
    expect(live.probe.fit).toHaveBeenCalledTimes(1);
    const ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0, speed: 0, vy: 0 };
    ride.drive(ship, 1 / 60, 1450, client);
    const light = { key: new THREE.Vector3(0, 0, -1), keyColour: new THREE.Color(1, 1, 1), keyIntensity: 1, fill: new THREE.Vector3(0, 1, 0), fillColour: new THREE.Color(1, 1, 1), fillIntensity: 0.2, yaw: 0 };
    expect(ride.frame(1 / 60, 1.5, new THREE.PerspectiveCamera(), light)).not.toBeNull();
    expect(live.probe.face).toHaveBeenCalledTimes(1);
    ride.dispose();
    expect(live.probe.dispose).toHaveBeenCalledTimes(1);
  });
});

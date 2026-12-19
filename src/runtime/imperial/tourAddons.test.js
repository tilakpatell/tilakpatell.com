import { describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { CLOSE, CONNECT, PALPATINE_PAD } from './palpatineRules';
import { createTourAddons } from './tourAddons';

// a stand-in for the drawn hologram: callable, and remembering what it was made with
const fakeHolo = ({ busy = () => false } = {}) => {
  const made = [];
  const make = vi.fn((opts) => {
    const h = { opts, callable: () => true, busy, update: vi.fn(), dispose: vi.fn() };
    made.push(h);
    return h;
  });
  return { make, made };
};
// the holocomm chamber (./holocomm.js), its walker stood on the kneeling mark facing the dais
const chamber = () => {
  const camera = new T.PerspectiveCamera(62, 1, 0.06, 100);
  camera.rotation.order = 'YXZ';
  const { x, z, yaw } = PALPATINE_PAD.stand;
  camera.position.set(x, PALPATINE_PAD.floor + 1.89, z);
  camera.rotation.set(0, yaw, 0);
  return { id: 'holocomm', scene: new T.Scene(), camera, holocomm: { mount: new T.Object3D(), glow: vi.fn(), dim: vi.fn() } };
};
const steps = (addons, room, seconds, dt = 1 / 30) => { for (let t = 0; t < seconds; t += dt) addons.update(dt, room); };

describe('the tour’s add-ons', () => {
  it('mounts the Emperor’s holocomm on the chamber’s dais alone, and frees it elsewhere', () => {
    const { make, made } = fakeHolo();
    const addons = createTourAddons({ makeHolo: make });
    addons.show({ id: 'corridor', scene: new T.Scene(), camera: new T.PerspectiveCamera() });
    // (the bridge is a command bridge alone now: no holocomm on it)
    addons.show({ id: 'bridge', scene: new T.Scene(), camera: new T.PerspectiveCamera() });
    expect(make).not.toHaveBeenCalled();
    const room = chamber();
    addons.show(room);
    expect(made[0].opts).toMatchObject({ scene: room.scene, mount: room.holocomm.mount, glow: room.holocomm.glow });
    made[0].opts.setRoomLight(0.35);
    expect(room.holocomm.dim).toHaveBeenCalledWith(0.35);
    addons.show({ id: 'corridor', scene: new T.Scene(), camera: new T.PerspectiveCamera() });
    expect(made[0].dispose).toHaveBeenCalled();
  });
  it('offers the call where one stands to it, holds the walker through it, and gives him back his eye after', () => {
    const { make } = fakeHolo();
    const addons = createTourAddons({ makeHolo: make, reduced: true });
    const room = chamber();
    addons.show(room);
    const before = room.camera.position.clone();
    expect(addons.nearby(room)).toBe('palpatine');
    expect(addons.locked()).toBe(false);
    expect(addons.enter('helm')).toBe(false);
    expect(addons.enter('palpatine')).toBe(true);
    expect(addons.mode()).toBe('palpatine');
    expect(addons.locked()).toBe(true);
    expect(addons.nearby(room)).toBeNull();
    // every key is the call’s while it is up; the walk’s do nothing
    expect(addons.key('KeyW')).toBe(true);
    steps(addons, room, CONNECT + 0.1);
    // (the chamber's low camera behind Vader, the camera off the mark)
    expect(room.camera.position.distanceTo(before)).toBeGreaterThan(0.5);
    const hud = addons.hud().call;
    expect(hud.line.text.length).toBeGreaterThan(0);
    expect(hud.choices.map((c) => c.id)).toContain('report');
    expect(addons.key('KeyG')).toBe(true);
    expect(addons.hud().call.choices.map((c) => c.id)).not.toContain('report');
    // Escape says goodbye; again, it closes at once
    addons.key('Escape');
    addons.key('Escape');
    steps(addons, room, CLOSE + 0.1);
    expect(addons.mode()).toBeNull();
    expect(addons.hud()).toBeNull();
    expect(room.camera.position.distanceTo(before)).toBeLessThan(1e-9);
    expect(addons.key('KeyG')).toBe(false);
  });
  it('holds the walker and the camera until Vader has risen, then gives his eye back', () => {
    let rising = false;
    const { make } = fakeHolo({ busy: () => rising });
    const addons = createTourAddons({ makeHolo: make, reduced: true });
    const room = chamber();
    addons.show(room);
    const before = room.camera.position.clone();
    addons.enter('palpatine');
    steps(addons, room, CONNECT + 0.1);
    addons.key('Escape');
    addons.key('Escape');
    rising = true;
    steps(addons, room, CLOSE + 0.1);
    // (the call is over; he is still getting up)
    expect(addons.hud()).toBeNull();
    expect(addons.mode()).toBe('palpatine');
    expect(addons.locked()).toBe(true);
    expect(addons.nearby(room)).toBeNull();
    expect(room.camera.position.distanceTo(before)).toBeGreaterThan(0.5);
    rising = false;
    steps(addons, room, 1 / 30);
    expect(addons.mode()).toBeNull();
    expect(room.camera.position.distanceTo(before)).toBeLessThan(1e-9);
  });
  it('takes the HUD’s buttons as it takes the keys, and none while idle', () => {
    const { make } = fakeHolo();
    const addons = createTourAddons({ makeHolo: make, reduced: true });
    const room = chamber();
    addons.show(room);
    expect(addons.act('view')).toBe(false);
    addons.enter('palpatine');
    steps(addons, room, CONNECT + 0.1);
    expect(addons.act('view')).toBe(true);
    expect(addons.hud().call.view).toBe('first');
    expect(addons.act('choose', 'broadside')).toBe(true);
    addons.dispose();
    expect(addons.mode()).toBeNull();
  });
});

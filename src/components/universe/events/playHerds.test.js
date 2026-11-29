import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { EVENTS } from '../director';
import { purrgilBody } from '../leviathans';
import { SIDES } from '../sides';
import { EVENT } from '../words';
import { BLOOM, MIGRATION, herdPast } from './herds';
import { createHerdsPlay } from './playHerds';

// The herds played: a migration's two instanced meshes on a purrgil's merged
// body, and a bloom's one of glowing domes; nothing shown at rest.

const seeded = (seed = 21) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const DT = 0.25;

function rig({ at = [2e5, 300, -1e5], heading = 0.7, pitch = 0, small = false, reduced = false } = {}) {
  const r = {};
  r.group = new THREE.Group();
  r.ship = { x: at[0], y: at[1], z: at[2], heading, pitch, bank: 0, speed: 0 };
  r.deps = { group: r.group, small, reduced, emit: vi.fn(), note: vi.fn(), prepare: vi.fn(), solids: () => [] };
  r.p = createHerdsPlay(r.deps);
  r.ctx = (o = {}) => ({ side: SIDES.starwars, here: { system: null, holder: null, core: false }, zones: [], life: null, solids: [], force: false, rand: seeded(), budget: { events: 3 }, at: null, ...o });
  r.clock = 0;
  r.run = (s, live = () => r.ship) => {
    let moving = false;
    for (let k = 0; k < Math.round(s / DT); k++) {
      r.clock += DT;
      if (r.p.update(DT, r.clock, live(), r.ctx())) moving = true;
    }
    return moving;
  };
  r.meshes = () => r.group.children.filter((o) => o.isInstancedMesh);
  r.shown = () => r.group.children.filter((o) => o.visible);
  return r;
}

describe('the herds played', () => {
  it('plays the two, with nothing made or shown before a start, and holds nothing', () => {
    const r = rig();
    expect(r.p.kinds).toEqual(['migration', 'bloom']);
    expect(r.group.children).toHaveLength(0);
    expect(r.p.running()).toEqual([]);
    expect(r.p.count).toBe(0);
    expect(r.p.busy).toBe(false);
    expect(r.p.update(DT, 0, r.ship, r.ctx())).toBe(false);
    expect(r.p.start('tidal', r.ship, r.ctx())).toBe(false);
    expect(r.p.start('migration', null, r.ctx())).toBe(false);
  });
});

describe('a migration, played', () => {
  it('is two instanced meshes on a purrgil’s merged body, sharing their matrices, n of them crossing, then none', () => {
    const r = rig();
    expect(r.p.start('migration', r.ship, r.ctx())).toBe(true);
    const [run] = r.p.running();
    expect(run).toMatchObject({ kind: 'migration', name: EVENT.name.migration, big: true });
    expect(run.id).toMatch(/^migration:\d+$/);
    expect(run.from).toEqual([r.ship.x, r.ship.y, r.ship.z]);
    expect(r.p.busy).toBe(EVENTS.migration.holds);
    expect(r.deps.note).toHaveBeenCalledWith(EVENT.migration);
    expect(r.deps.emit).toHaveBeenCalledWith({ type: 'event', id: 'migration' });
    expect(r.group.children).toHaveLength(2);
    const [back, belly] = r.meshes();
    expect(r.meshes()).toHaveLength(2);
    const body = purrgilBody();
    expect(back.geometry.attributes.position.count).toBe(body.back.attributes.position.count);
    expect(belly.geometry.attributes.position.count).toBe(body.belly.attributes.position.count);
    expect(back.material.color.getHexString()).toBe(body.colours.back.slice(1));
    expect(belly.material.color.getHexString()).toBe(body.colours.belly.slice(1));
    expect(back.material.isMeshStandardMaterial && belly.material.isMeshStandardMaterial).toBe(true);
    expect(belly.instanceMatrix).toBe(back.instanceMatrix);
    expect(r.deps.prepare).toHaveBeenCalledTimes(2);
    const path = r.p.herd();
    expect(path.n).toBeGreaterThanOrEqual(MIGRATION.n[0]);
    expect(back.count).toBe(path.n);
    expect(belly.count).toBe(path.n);
    expect(back.visible && belly.visible).toBe(true);
    // (on its way: the lead's matrix where it is, a member's size its scale or under)
    expect(r.run(2)).toBe(true);
    const m = new THREE.Matrix4();
    const at = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    back.getMatrixAt(0, m);
    m.decompose(at, q, s);
    expect(s.x).toBeGreaterThan(0);
    expect(s.x).toBeLessThanOrEqual(path.scale * (1 + 1e-5)); // (a matrix is held in 32-bit floats)
    expect(at.distanceTo(new THREE.Vector3(...r.p.running()[0].at))).toBeLessThan(1e-5 * at.length());
    // (its nose, −z, along its way, nodding a little; its back up)
    expect(new THREE.Vector3(0, 0, -1).applyQuaternion(q).angleTo(new THREE.Vector3(...path.along))).toBeLessThan(0.1);
    expect(new THREE.Vector3(0, 1, 0).applyQuaternion(q).angleTo(new THREE.Vector3(...path.up))).toBeLessThan(0.1);
    // (one at a time)
    expect(r.p.start('migration', r.ship, r.ctx())).toBe(false);
    // (once the last of them is past its far end: let go, none shown)
    let t = path.start + 2;
    while (!herdPast(path, t)) t += DT;
    r.run(t - path.start - 2 + DT * 2);
    expect(r.p.running()).toEqual([]);
    expect(back.visible || belly.visible).toBe(false);
    expect(back.count + belly.count).toBe(0);
    // (a second one makes nothing new)
    expect(r.p.start('migration', r.ship, r.ctx())).toBe(true);
    expect(r.group.children).toHaveLength(2);
    expect(r.deps.prepare).toHaveBeenCalledTimes(2);
  });

  it('forced with no room to cross: a note, and nothing', () => {
    const r = rig();
    const wall = [{ id: 'wall', at: [r.ship.x, r.ship.y, r.ship.z], r: 1e5 }];
    expect(r.p.start('migration', r.ship, r.ctx({ force: true, solids: wall }))).toBe(false);
    expect(r.deps.note).toHaveBeenCalledWith(EVENT.noRoom);
    expect(r.p.running()).toEqual([]);
    expect(r.shown()).toHaveLength(0);
    // (unforced, no word: the director just picks again)
    r.deps.note.mockClear();
    expect(r.p.start('migration', r.ship, r.ctx({ solids: wall }))).toBe(false);
    expect(r.deps.note).not.toHaveBeenCalled();
  });

  it('is hidden by a clear or a drop, and let go after half as long again as the most its row lasts', () => {
    const r = rig();
    r.p.start('migration', r.ship, r.ctx());
    r.p.clear();
    expect(r.p.running()).toEqual([]);
    expect(r.shown()).toHaveLength(0);
    r.p.start('migration', r.ship, r.ctx());
    r.p.drop(r.p.running()[0].id);
    expect(r.p.running()).toEqual([]);
    expect(r.shown()).toHaveLength(0);
    r.p.start('migration', r.ship, r.ctx());
    r.run(1.5 * EVENTS.migration.lasts[1] + 1, () => null);
    expect(r.p.running()).toEqual([]);
    expect(r.shown()).toHaveLength(0);
  });
});

describe('a bloom, played', () => {
  it('is one instanced mesh of glowing domes, lifted past the bloom’s threshold, ahead of you for its life', () => {
    const r = rig();
    expect(r.p.start('bloom', r.ship, r.ctx())).toBe(true);
    const [run] = r.p.running();
    expect(run).toMatchObject({ kind: 'bloom', name: EVENT.name.bloom, big: false });
    expect(r.p.busy).toBe(false);
    expect(r.deps.note).toHaveBeenCalledWith(EVENT.bloom);
    expect(r.deps.emit).toHaveBeenCalledWith({ type: 'event', id: 'bloom' });
    const meshes = r.meshes();
    expect(meshes).toHaveLength(1);
    const [jelly] = meshes;
    expect(jelly.material.isMeshBasicMaterial).toBe(true);
    expect(jelly.material.blending).toBe(THREE.AdditiveBlending);
    expect(jelly.count).toBe(r.p.bloom().n);
    expect(jelly.visible).toBe(true);
    expect(r.deps.prepare).toHaveBeenCalledTimes(1);
    // (a dome: the top half of a sphere)
    jelly.geometry.computeBoundingBox();
    expect(jelly.geometry.boundingBox.min.y).toBeGreaterThan(-1e-6);
    // (its colours hot: some channel over 1)
    const c = new THREE.Color();
    jelly.getColorAt(0, c);
    expect(Math.max(c.r, c.g, c.b)).toBeGreaterThan(1);
    expect(r.run(5)).toBe(true);
    r.run(BLOOM.life);
    expect(r.p.running()).toEqual([]);
    expect(jelly.visible).toBe(false);
  });

  it('is half as many on a phone', () => {
    const big = rig();
    const small = rig({ small: true });
    big.p.start('bloom', big.ship, big.ctx());
    small.p.start('bloom', small.ship, small.ctx());
    expect(small.meshes()[0].count).toBe(Math.ceil(big.meshes()[0].count / 2));
  });

  it('is let go once you’ve left it well behind, and hidden by a clear', () => {
    const r = rig();
    r.p.start('bloom', r.ship, r.ctx());
    r.run(1, () => ({ ...r.ship, x: r.ship.x + 5000 }));
    expect(r.p.running()).toEqual([]);
    expect(r.shown()).toHaveLength(0);
    r.p.start('bloom', r.ship, r.ctx());
    r.p.clear();
    expect(r.shown()).toHaveLength(0);
    r.p.dispose();
    expect(r.group.children).toHaveLength(0);
  });

  it('pulses but not for a visitor who asks for less motion', () => {
    const sizeOf = (mesh) => {
      const m = new THREE.Matrix4();
      const s = new THREE.Vector3();
      mesh.getMatrixAt(0, m);
      m.decompose(new THREE.Vector3(), new THREE.Quaternion(), s);
      return s.x;
    };
    for (const reduced of [false, true]) {
      const r = rig({ reduced });
      r.p.start('bloom', r.ship, r.ctx());
      const [mesh] = r.meshes();
      r.run(10);
      const a = sizeOf(mesh);
      r.run(1.5);
      const b = sizeOf(mesh);
      if (reduced) expect(a).toBeCloseTo(b, 9);
      else expect(a).not.toBeCloseTo(b, 6);
    }
  });
});

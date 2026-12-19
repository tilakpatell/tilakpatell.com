import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sectorAt } from '../../../lib/space/address.js';
import { clearGLTFCache } from '../../../lib/three/gltfCache';
import { hot } from '../../../lib/three/canvasTexture';
import { EVENTS } from '../director';
import { purrgilBody } from '../leviathans';
import { clearProps } from '../meshyProps';
import { regionOf } from '../regionOf';
import { SIDES } from '../sides';
import { EVENT } from '../words';
import { BLOOM, MIGRATION, herdPast } from './herds';
import { JELLY, createHerdsPlay } from './playHerds';
import { SPECIES, bloomTints, migrantOf } from './species';
import { TEMPER } from './temper';

// The herds played: a migration's two instanced meshes on a purrgil's merged
// body (a species' own model from mid up), and a bloom's one of glowing
// domes; nothing shown at rest; each taking you as its kind does.

const seeded = (seed = 21) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const DT = 0.25;

// a model as the loader gives one: a long box under its scene
const modelLoader = () => ({
  loadAsync: vi.fn(async () => {
    const scene = new THREE.Group();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 1), new THREE.MeshStandardMaterial()));
    return { scene };
  }),
});
const settle = async () => {
  for (let k = 0; k < 10; k++) await new Promise((done) => setTimeout(done, 0));
};
afterEach(() => {
  clearGLTFCache();
  clearProps();
});

function rig({ at = [2e5, 300, -1e5], heading = 0.7, pitch = 0, small = false, reduced = false, tier = 'low', loader } = {}) {
  const r = {};
  r.group = new THREE.Group();
  r.ship = { x: at[0], y: at[1], z: at[2], heading, pitch, bank: 0, speed: 0 };
  r.deps = { group: r.group, small, reduced, tier, loader, emit: vi.fn(), note: vi.fn(), prepare: vi.fn(), solids: () => [] };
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
    const purrgil = () => r.ctx({ species: 'purrgil' });
    expect(r.p.start('migration', r.ship, purrgil())).toBe(true);
    const [run] = r.p.running();
    expect(run).toMatchObject({ kind: 'migration', name: EVENT.name.migration, big: true });
    expect(run.id).toMatch(/^migration:\d+$/);
    expect(run.from).toEqual([r.ship.x, r.ship.y, r.ship.z]);
    expect(r.p.busy).toBe(EVENTS.migration.holds);
    expect(r.deps.note).toHaveBeenCalledWith(SPECIES.purrgil.note);
    expect(r.deps.emit).toHaveBeenCalledWith({ type: 'event', id: 'migration', species: 'purrgil' });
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
    expect(path.species).toBe('purrgil');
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
    expect(r.p.start('migration', r.ship, purrgil())).toBe(false);
    // (once the last of them is past its far end: let go, none shown)
    let t = path.start + 2;
    while (!herdPast(path, t)) t += DT;
    r.run(t - path.start - 2 + DT * 2);
    expect(r.p.running()).toEqual([]);
    expect(back.visible || belly.visible).toBe(false);
    expect(back.count + belly.count).toBe(0);
    // (a second one makes nothing new)
    expect(r.p.start('migration', r.ship, purrgil())).toBe(true);
    expect(r.group.children).toHaveLength(2);
    expect(r.deps.prepare).toHaveBeenCalledTimes(2);
  });

  it('is the kind that lives where you are (the crew’s own, for a Star Wars crew’s purrgil), each in its own colours', () => {
    const r = rig();
    expect(r.p.start('migration', r.ship, r.ctx())).toBe(true);
    const region = regionOf(sectorAt(r.ship.x, r.ship.y, r.ship.z));
    const want = migrantOf({ region, side: SIDES.starwars, u: seeded()() });
    expect(r.p.herd().species).toBe(want);
    expect(r.deps.note).toHaveBeenCalledWith(SPECIES[want].note);
    r.p.clear();
    // (a check's own: a herd of rime rays, in the rays' colours, made beside the first)
    expect(r.p.start('migration', r.ship, r.ctx({ species: 'ray' }))).toBe(true);
    expect(r.p.herd().species).toBe('ray');
    const rays = r.meshes().filter((m) => m.visible);
    expect(rays).toHaveLength(2);
    expect(rays[0].material.color.getHexString()).toBe(SPECIES.ray.colours.back.slice(1));
    expect(rays[1].material.color.getHexString()).toBe(SPECIES.ray.colours.belly.slice(1));
    expect(r.deps.note).toHaveBeenCalledWith(SPECIES.ray.note);
    // (no such kind: the place's)
    r.p.clear();
    expect(r.p.start('migration', r.ship, r.ctx({ species: 'nobody' }))).toBe(true);
    expect(SPECIES[r.p.herd().species]).toBeTruthy();
  });

  it('on every tier, is its own model in the built body’s place (painted, the belly hidden): one draw call', async () => {
    const r = rig({ tier: 'mid', loader: modelLoader() });
    r.p.start('migration', r.ship, r.ctx({ species: 'purrgil' }));
    const [back, belly] = r.meshes();
    const built = back.geometry;
    expect(r.shown()).toHaveLength(0); // (its model not in yet: not drawn as the built body first)
    await settle();
    expect(back.geometry).not.toBe(built);
    expect(back.geometry.getAttribute('color')).toBeTruthy();
    expect(back.material.vertexColors).toBe(true);
    r.run(1);
    expect(back.visible).toBe(true);
    expect(belly.visible).toBe(false);
    expect(r.shown()).toHaveLength(1);
    // (swimming, each a beat apart)
    expect(back.geometry.morphAttributes.position).toHaveLength(2);
    const w = back.morphTexture.source.data.data;
    expect([w[1], w[2]]).not.toEqual([w[4], w[5]]);
    // (on the low tier too, its own model, as mid's: every level draws the owner's models, made cheaper,
    // never the built stand-in, 2026-12-15; meshyProps.js fetches it when it's wanted, with nothing warmed ahead)
    const low = rig({ loader: modelLoader() });
    low.p.start('migration', low.ship, low.ctx({ species: 'purrgil' }));
    const [lowBack, lowBelly] = low.meshes();
    await settle();
    // (mid's fetch of it above, kept: meshyProps.js fetches a model once, and one in already is put in place at once)
    expect(lowBack.userData.prop).toBe('purrgil');
    expect(lowBack.geometry.getAttribute('color')).toBeTruthy();
    expect(lowBack.material.vertexColors).toBe(true);
    low.run(1);
    expect(lowBack.visible).toBe(true);
    expect(lowBelly.visible).toBe(false);
    expect(low.shown()).toHaveLength(1);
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

// where member i is drawn now, and the way its nose (−z) points
const memberOf = (mesh, i) => {
  const m = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const q = new THREE.Quaternion();
  mesh.getMatrixAt(i, m);
  m.decompose(at, q, new THREE.Vector3());
  return { at, nose: new THREE.Vector3(0, 0, -1).applyQuaternion(q) };
};

describe('a migration, taking you as its kind does', () => {
  // (the ship put a few of the herd's scales above its lead, still or as fast as given)
  const near = (r, speed = 0, k = 3) => {
    const lead = r.p.running()[0].at;
    const { up, scale } = r.p.herd();
    return { ...r.ship, x: lead[0] + up[0] * k * scale, y: lead[1] + up[1] * k * scale, z: lead[2] + up[2] * k * scale, speed };
  };

  it('drift whales: the nearest comes to pace a slow ship, facing it; a fast one sends them diving', () => {
    const r = rig();
    r.p.start('migration', r.ship, r.ctx({ species: 'whale' }));
    r.run(2);
    const ship = near(r);
    r.run(5, () => ship);
    const mood = r.p.mood('migration');
    expect(mood.temper).toBe('curious');
    expect(mood.lure).toBe(1);
    const [back] = r.meshes();
    const { scale } = r.p.herd();
    const lead = memberOf(back, mood.lead);
    const s = new THREE.Vector3(ship.x, ship.y, ship.z);
    expect(lead.at.distanceTo(s)).toBeLessThan(TEMPER.curious.keep * scale * 1.05);
    expect(lead.nose.angleTo(s.clone().sub(lead.at))).toBeLessThan(0.15);
    expect(r.deps.note).toHaveBeenCalledWith(SPECIES.whale.drawn);
    r.run(1, () => ({ ...ship, speed: 12 }));
    expect(mood.alarm).toBeGreaterThan(0.5);
    expect(mood.lure).toBe(0);
    expect(r.deps.note).toHaveBeenCalledWith(SPECIES.whale.startled);
    // (each line once)
    r.run(1, () => ({ ...ship, speed: 12 }));
    expect(r.deps.note.mock.calls.filter(([t]) => t === SPECIES.whale.startled)).toHaveLength(1);
  });

  it('rime rays: a fast ship inside their flight distance sends them wheeling away as one, quicker', () => {
    const slow = rig();
    const fast = rig();
    for (const r of [slow, fast]) {
      r.p.start('migration', r.ship, r.ctx({ species: 'ray' }));
      r.run(2);
    }
    const ship = near(fast, 300);
    slow.run(3, () => ({ ...ship, speed: 0 }));
    fast.run(3, () => ship);
    expect(slow.p.mood('migration').alarm).toBe(0);
    expect(fast.p.mood('migration').alarm).toBeGreaterThan(0.5);
    // (turned away from the ship, and further on their way)
    const s = new THREE.Vector3(ship.x, ship.y, ship.z);
    const ray = memberOf(fast.meshes()[0], 0);
    expect(ray.nose.angleTo(ray.at.clone().sub(s))).toBeLessThan(0.3);
    expect(fast.p.running()[0].at).not.toEqual(slow.p.running()[0].at);
    expect(fast.deps.note).toHaveBeenCalledWith(SPECIES.ray.startled);
  });

  it('the purrgil let a ship be, but jump one after another when shot at: and the crossing ends', () => {
    const r = rig();
    r.p.start('migration', r.ship, r.ctx({ species: 'purrgil' }));
    r.run(2);
    // (boosting past them is nothing to a purrgil)
    r.run(1, () => near(r, 300));
    expect(r.p.mood('migration').jumpAt).toBe(null);
    // (a bolt that misses them all: nothing hit; nothing running, nothing to hit)
    const [back] = r.meshes();
    const { at } = memberOf(back, 0);
    const s = new THREE.Vector3(r.ship.x, r.ship.y, r.ship.z);
    expect(r.p.hit(s, s.clone().addScalar(1))).toBe(null);
    expect(r.p.mood('migration').jumpAt).toBe(null);
    // (one through the lead: struck, not downed)
    const struck = r.p.hit(s, at.clone().add(at.clone().sub(s).setLength(10)));
    expect(struck.down).toBe(false);
    expect(struck.at.distanceTo(at)).toBeLessThan(1e-3 * at.length());
    const { n } = r.p.herd();
    r.run(DT);
    expect(r.p.mood('migration').jumpAt).not.toBe(null);
    expect(r.deps.note).toHaveBeenCalledWith(SPECIES.purrgil.startled);
    r.run((n - 1) * TEMPER.jumper.gap + TEMPER.jumper.blink + DT);
    expect(r.p.running()).toEqual([]);
    expect(r.shown()).toHaveLength(0);
    const quiet = rig();
    expect(quiet.p.hit([0, 0, 0], [1, 1, 1])).toBe(null);
  });
});

describe('a bloom, played', () => {
  it('is one instanced mesh of glowing domes, lifted past the bloom’s threshold, ahead of you for its life', () => {
    const r = rig();
    expect(r.p.start('bloom', r.ship, r.ctx())).toBe(true);
    const [run] = r.p.running();
    expect(run).toMatchObject({ kind: 'bloom', name: EVENT.name.bloom, big: false });
    expect(r.p.busy).toBe(false);
    expect(r.deps.note).not.toHaveBeenCalled();
    expect(r.deps.emit).not.toHaveBeenCalled();
    const meshes = r.meshes();
    expect(meshes).toHaveLength(1);
    const [jelly] = meshes;
    expect(jelly.material.isMeshBasicMaterial).toBe(true);
    expect(jelly.material.blending).toBe(THREE.AdditiveBlending);
    expect(jelly.material.forceSinglePass).toBe(true);
    expect(jelly.count).toBe(r.p.bloom().n);
    expect(jelly.visible).toBe(true);
    expect(r.deps.prepare).toHaveBeenCalledTimes(1);
    // (a dome: the top half of a sphere)
    jelly.geometry.computeBoundingBox();
    expect(jelly.geometry.boundingBox.min.y).toBeGreaterThan(-1e-6);
    // (unlit as it starts: each jelly lights from nothing, never there in a frame)
    const c = new THREE.Color();
    jelly.getColorAt(0, c);
    expect(Math.max(c.r, c.g, c.b)).toBe(0);
    expect(r.run(5)).toBe(true);
    // (and its colours hot once it's lit: some channel over 1)
    r.run(BLOOM.light + BLOOM.fade[0] - 5 + 1);
    jelly.getColorAt(0, c);
    expect(Math.max(c.r, c.g, c.b)).toBeGreaterThan(1);
    expect(r.deps.note).not.toHaveBeenCalled();
    const [x, y, z] = r.p.bloom().at;
    r.run(1, () => ({ ...r.ship, x, y, z }));
    expect(r.deps.note).toHaveBeenCalledWith(SPECIES.jelly.note);
    expect(r.deps.emit.mock.calls).toEqual([[{ type: 'event', id: 'bloom', species: 'jelly' }]]);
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

  it('is the place’s colours, between its two', () => {
    const r = rig();
    r.p.start('bloom', r.ship, r.ctx());
    const [from, to] = bloomTints(regionOf(sectorAt(r.ship.x, r.ship.y, r.ship.z))).map((c) => hot(c, JELLY.glow));
    const [mesh] = r.meshes();
    const c = new THREE.Color();
    // (once it's lit)
    r.run(BLOOM.light + BLOOM.fade[0] + 1);
    mesh.getColorAt(0, c);
    const want = from.clone().lerp(to, r.p.bloom().jellies[0].hue);
    expect(Math.abs(c.r - want.r) + Math.abs(c.g - want.g) + Math.abs(c.b - want.b)).toBeLessThan(1e-3);
  });

  it('lantern jellies: drawn in to a slow ship’s lights, in step; a boost through them is a flash and a scatter', () => {
    const r = rig();
    r.p.start('bloom', r.ship, r.ctx());
    const middle = r.p.bloom().at;
    const ship = { ...r.ship, x: middle[0], y: middle[1], z: middle[2] };
    const [mesh] = r.meshes();
    const c = new THREE.Color();
    r.run(BLOOM.fade[0], () => ship);
    expect(r.deps.note.mock.calls).toEqual([[SPECIES.jelly.note]]);
    r.run(BLOOM.fade[0], () => ship);
    const mood = r.p.mood('bloom');
    expect(mood.temper).toBe('drawn');
    expect(mood.lure).toBeGreaterThan(0.5);
    expect(mood.drift).toBeGreaterThan(0);
    expect(r.deps.note).toHaveBeenCalledWith(SPECIES.jelly.drawn);
    mesh.getColorAt(0, c);
    const calm = Math.max(c.r, c.g, c.b);
    r.run(DT, () => ({ ...ship, speed: 12 }));
    expect(mood.flash).toBeGreaterThan(0.9);
    mesh.getColorAt(0, c);
    expect(Math.max(c.r, c.g, c.b)).toBeGreaterThan(calm * 2);
    expect(r.deps.note).toHaveBeenCalledWith(SPECIES.jelly.startled);
    // (a bolt through the middle startles them the same)
    const again = rig();
    again.p.start('bloom', again.ship, again.ctx());
    expect(again.p.hit([again.ship.x, again.ship.y, again.ship.z], again.p.bloom().at)).toBe(null);
    again.run(DT);
    expect(again.p.mood('bloom').flash).toBeGreaterThan(0.9);
  });

  it('from mid up, is Meshy’s jelly in the dome’s place, painted', async () => {
    const r = rig({ tier: 'mid', loader: modelLoader() });
    r.p.start('bloom', r.ship, r.ctx());
    const [mesh] = r.meshes();
    expect(r.shown()).toHaveLength(0); // (not drawn as the domes first)
    const [x, y, z] = r.p.bloom().at;
    r.run(5, () => ({ ...r.ship, x, y, z }));
    expect(r.deps.note).not.toHaveBeenCalled();
    expect(r.deps.emit).not.toHaveBeenCalled();
    await settle();
    r.run(1);
    expect(mesh.geometry.getAttribute('color')).toBeTruthy();
    expect(mesh.geometry.getAttribute('uv')).toBeTruthy(); // (its ribs)
    expect(mesh.material.vertexColors).toBe(true);
    expect(mesh.material.blending).toBe(THREE.AdditiveBlending);
    expect(r.shown()).toHaveLength(1);
    // (each pulsing on its own beat: the instanced morph weights differ jelly to jelly)
    expect(mesh.geometry.morphAttributes.position).toHaveLength(2);
    const w = mesh.morphTexture.source.data.data;
    expect([w[1], w[2]]).not.toEqual([w[4], w[5]]);
  });

  it('waits for an async prepare() promise to resolve before marking a herd or bloom ready', async () => {
    let release;
    const pending = new Promise((resolve) => (release = resolve));
    const group = new THREE.Group();
    const prepare = vi.fn((mesh) => (mesh.userData.prop ? pending : undefined));
    const p = createHerdsPlay({ group, tier: 'mid', loader: modelLoader(), prepare, emit: vi.fn(), note: vi.fn(), solids: () => [] });
    const ship = { x: 2e5, y: 300, z: -1e5, heading: 0.7, pitch: 0, bank: 0, speed: 0 };
    const ctx = { side: SIDES.starwars, here: { system: null, holder: null, core: false }, zones: [], life: null, solids: [], force: false, rand: seeded(), budget: { events: 3 }, at: null, species: 'purrgil' };
    p.start('migration', ship, ctx);
    await settle();
    p.update(DT, DT, ship);
    expect(group.children.filter((o) => o.visible)).toHaveLength(0);
    release();
    await settle();
    p.update(DT, DT * 2, ship);
    expect(group.children.filter((o) => o.visible)).toHaveLength(1);
    p.dispose();
  });
});

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { addBodies } from '../gen/systems';
import { moonAt, orbitAt } from '../gen/orbits';
import { LOOKS } from '../../galaxy/bodies';
import { PLANET_TYPES } from '../gen/tables';
import { AHEAD, STAR_STRENGTH, TYPE_LOOK, buildReach, createNear } from './near';

const planet = (id, type, at, extra = {}) => ({ id, name: id, type, radius: 30, color: '#888888', at, orbit: 400, moons: 0, rings: false, seed: 7n, ...extra });
const SECTOR = addBodies({
  id: 'E:5,0',
  systems: [
    { id: 'A', at: [390000, 0, 0], star: { class: 'G', color: '#fff4ea', size: 150 }, planets: [planet('A:0', 'ringed', [390450, 0, 0], { radius: 60, moons: 2, rings: true }), planet('A:1', 'rock', [390000, 0, 900])] },
    { id: 'B', at: [390800, 0, 0], star: { class: 'M', color: '#ffb56c', size: 90 }, planets: [planet('B:0', 'ocean', [391200, 0, 0])] },
  ],
});
const [A, B] = SECTOR.systems;

const fakeBuild = () => {
  const made = [];
  const build = (look, opts) => {
    const b = { look, opts, group: new THREE.Group(), reach: opts.r * 1.05, suns: null, update: vi.fn(), setDetail: vi.fn(), dispose: vi.fn() };
    b.setSuns = (list) => (b.suns = list.map((x) => ({ dir: x.dir.clone(), color: x.color.clone() }))); // (as buildBody does: copied)
    made.push(b);
    return b;
  };
  return { made, build };
};
const named = (g, prefix) => {
  const out = [];
  g.traverse((o) => o.name.startsWith(prefix) && out.push(o));
  return out;
};

describe('the nearest systems, built whole', () => {
  it('has a look for every planet type, and every look is real', () => {
    for (const { type } of PLANET_TYPES) expect(LOOKS[TYPE_LOOK[type]], type).toBeTruthy();
    for (const id of Object.values(TYPE_LOOK)) expect(LOOKS[id], id).toBeTruthy();
  });

  it('builds a system before any of its bodies would be a disc past 512 px', () => {
    expect(buildReach(A)).toBe(A.reach + AHEAD * 150);
    // a body r across, AHEAD radii off, on a 1,080 px screen at flight.js's 34°
    const px = (2 * 150) / (2 * AHEAD * 150 * Math.tan((34 * Math.PI) / 360)) * 1080;
    expect(px).toBeLessThan(530);
  });

  it('builds nothing with the camera outside every reach', () => {
    const group = new THREE.Group();
    const { build, made } = fakeBuild();
    const near = createNear(group, { budget: { systemsBuilt: 1 }, build, perFrame: Infinity });
    near.update(SECTOR.systems, [0, 0, 0], 0, null);
    expect(made).toHaveLength(0);
    expect(near.built().size).toBe(0);
    expect(near.stars()).toEqual([]);
  });

  it('builds a system whose reach holds the camera: its star, planets, moons and rings, on their orbits', async () => {
    const group = new THREE.Group();
    const { build, made } = fakeBuild();
    const prepare = vi.fn(() => Promise.resolve());
    const near = createNear(group, { budget: { systemsBuilt: 1 }, build, prepare, perFrame: Infinity });
    const cam = [A.at[0] - 200, 0, 0];
    near.update(SECTOR.systems, cam, 0, null);
    expect([...near.built()]).toEqual([]); // (made, but not yet readied)
    await Promise.resolve();
    near.update(SECTOR.systems, cam, 0, null);
    expect([...near.built()]).toEqual(['A']);
    expect(named(group, 'star:')).toHaveLength(1);
    const moons = A.planets[0].moonList;
    expect(moons.length).toBeGreaterThan(0);
    expect(made.filter((b) => b.opts.small)).toHaveLength(moons.length);
    // (each planet its own look, planetLook.js's, in its type's shader family; each moon a moon's)
    expect(made.filter((b) => !b.opts.small).map((b) => [b.look.name, b.look.family])).toEqual([
      [A.planets[0].id.toLowerCase(), 'gas'],
      [A.planets[1].id.toLowerCase(), 'moon'], // (a rock world: a moon's family, as its old look was)
    ]);
    expect(made.filter((b) => b.opts.small).every((b) => b.look.family === 'moon')).toBe(true);
    expect(named(group, 'ring:')).toHaveLength(A.planets.filter((p) => p.ringBand).length);
    // (every mesh readied before it's shown)
    expect(prepare).toHaveBeenCalledTimes(1 + made.length + named(group, 'ring:').length);
    for (const t of [0, 1000]) {
      near.update(SECTOR.systems, cam, t, null);
      expect(made[0].group.position.toArray()).toEqual(orbitAt(A.planets[0], t));
      const m = made.find((b) => b.opts.small);
      expect(m.group.position.toArray()).toEqual(moonAt(moons[0], A.planets[0], t));
    }
    expect(near.stars()).toEqual([{ id: 'A', at: A.at, r: 150, colour: '#fff4ea', strength: STAR_STRENGTH.G, reach: A.reach * 3 }]);
    const solids = near.solids();
    expect(solids.map((s) => s.id)).toEqual(['A', 'A:0', ...moons.map((m) => m.id), 'A:1']);
    const row = solids[1];
    near.update(SECTOR.systems, cam, 2000, null);
    expect(near.solids()[1]).toBe(row); // (moved in place)
    expect(row.at).toEqual(orbitAt(A.planets[0], 2000));
  });

  it('makes a system’s bodies a few a frame, and calls it built only when all are made', () => {
    const { build, made } = fakeBuild();
    const near = createNear(new THREE.Group(), { budget: { systemsBuilt: 1 }, build, perFrame: 1 });
    const bodies = A.planets.length + A.planets.reduce((n, p) => n + p.moonList.length, 0);
    const cam = [A.at[0] - 200, 0, 0];
    for (let i = 1; i <= bodies; i++) {
      near.update(SECTOR.systems, cam, 0, null);
      expect(made).toHaveLength(i);
      expect(near.built().has('A')).toBe(i === bodies);
    }
    expect(near.stars().map((s) => s.id)).toEqual(['A']); // (its light from the first frame)
  });

  it('lights each body from its star', () => {
    const { build, made } = fakeBuild();
    const near = createNear(new THREE.Group(), { budget: { systemsBuilt: 1 }, build, perFrame: Infinity });
    near.update(SECTOR.systems, [A.at[0] - 200, 0, 0], 0, null);
    const [{ dir }] = made[0].suns;
    const at = orbitAt(A.planets[0], 0);
    const want = new THREE.Vector3(A.at[0] - at[0], A.at[1] - at[1], A.at[2] - at[2]).normalize();
    expect(dir.distanceTo(want)).toBeLessThan(1e-9);
  });

  // the universe turns its map with the ship, and a body's shader works in the world's axes:
  // handed the way to its star in the map's, its day side swung round as the ship steered
  it('lights each body from its star however the map is turned', () => {
    const map = new THREE.Group();
    map.rotation.y = 1.1;
    const root = new THREE.Group();
    map.add(root);
    const { build, made } = fakeBuild();
    const near = createNear(root, { budget: { systemsBuilt: 1 }, build, perFrame: Infinity });
    near.update(SECTOR.systems, [A.at[0] - 200, 0, 0], 0, null);
    const at = orbitAt(A.planets[0], 0);
    const want = new THREE.Vector3(A.at[0] - at[0], A.at[1] - at[1], A.at[2] - at[2]).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), 1.1);
    expect(made[0].suns[0].dir.distanceTo(want)).toBeLessThan(1e-9);
  });

  it('gives a mined-out moon its workings, in its group, drawn only from near and never before the moon is readied', async () => {
    const mined = addBodies({ id: 'E:6,0', systems: [{ id: 'M', at: [0, 0, 0], star: { class: 'G', color: '#fff4ea', size: 150 }, planets: [planet('M:0', 'gas', [450, 0, 0], { radius: 60, moons: 2 })] }] }).systems[0];
    const moon = mined.planets[0].moonList[0];
    moon.mined = true;
    const group = new THREE.Group();
    const { build } = fakeBuild();
    const waiting = [];
    const prepare = () => new Promise((res) => waiting.push(res));
    const near = createNear(group, { budget: { systemsBuilt: 1 }, build, prepare, perFrame: Infinity });
    const far = [450, 0, 0]; // (its planet's place at t = 0: the moon is two or three of the planet's radii off, hundreds of its own)
    near.update([mined], far, 0, null);
    const works = named(group, 'workings:');
    expect(works.map((o) => o.name)).toEqual([`workings:${moon.id}`]);
    expect(works[0].parent.name).toBe(`moon:${moon.id}`);
    // (not readied yet: it stays as made, so the moon's readying makes its program, and the moon's group hides it)
    near.update([mined], far, 0, null);
    expect(works[0].visible).toBe(true);
    expect(works[0].parent.visible).toBe(false);
    for (const done of waiting) done();
    await Promise.resolve();
    await Promise.resolve();
    near.update([mined], [-700, 0, 0], 0, null); // (across its star from it: still in the system, 45 of its radii and more off)
    expect(works[0].parent.visible).toBe(true);
    expect(works[0].visible).toBe(false);
    const at = moonAt(moon, mined.planets[0], 0);
    near.update([mined], [at[0] + moon.radius * 5, at[1], at[2]], 0, null);
    expect(works[0].visible).toBe(true);
    near.dispose();
    expect(works[0].parent).toBeNull();
  });

  it('keeps a system to 1.3 × its reach, then lets it go and frees it', () => {
    const group = new THREE.Group();
    const { build, made } = fakeBuild();
    const near = createNear(group, { budget: { systemsBuilt: 1 }, build, perFrame: Infinity });
    near.update(SECTOR.systems, [A.at[0] - 200, 0, 0], 0, null);
    near.update(SECTOR.systems, [A.at[0] - buildReach(A) * 1.2, 0, 0], 0, null);
    expect(near.built().has('A')).toBe(true);
    near.update(SECTOR.systems, [A.at[0] - buildReach(A) * 1.4, 0, 0], 0, null);
    expect(near.built().has('A')).toBe(false);
    expect(made.every((b) => b.dispose.mock.calls.length === 1)).toBe(true);
    expect(named(group, 'star:')).toHaveLength(0);
    expect(near.solids()).toEqual([]);
  });

  it('builds as many as the budget allows where reaches overlap', () => {
    const cam = [(A.at[0] + B.at[0]) / 2, 0, 0];
    expect(Math.hypot(cam[0] - A.at[0])).toBeLessThan(A.reach);
    expect(Math.hypot(cam[0] - B.at[0])).toBeLessThan(B.reach);
    const one = createNear(new THREE.Group(), { budget: { systemsBuilt: 1 }, build: fakeBuild().build, perFrame: Infinity });
    one.update(SECTOR.systems, cam, 0, null);
    expect(one.built().size).toBe(1);
    const two = createNear(new THREE.Group(), { budget: { systemsBuilt: 2 }, build: fakeBuild().build, perFrame: Infinity });
    two.update(SECTOR.systems, cam, 0, null);
    expect([...two.built()].sort()).toEqual(['A', 'B']);
  });

  it('hands each body the frame’s step beside the orbit clock, which may stand still', () => {
    const { build, made } = fakeBuild();
    const near = createNear(new THREE.Group(), { budget: { systemsBuilt: 1 }, build, perFrame: Infinity });
    const camera = new THREE.PerspectiveCamera();
    near.update(SECTOR.systems, [A.at[0] - 200, 0, 0], 0, camera, 0.05);
    expect(made.length).toBeGreaterThan(0);
    for (const b of made) expect(b.update).toHaveBeenLastCalledWith(0, camera, 0.05);
  });

  it('moves bodies on the shared clock while their surface shaders advance by a frame', () => {
    const { build, made } = fakeBuild();
    const near = createNear(new THREE.Group(), { budget: { systemsBuilt: 1 }, build, perFrame: Infinity });
    const cam = [A.at[0] - 200, 0, 0];
    const epoch = 1_800_000_000;
    const dt = 1 / 60;
    for (const age of [0, dt]) {
      near.update(SECTOR.systems, cam, epoch + age, null, dt, age);
      expect(made[0].group.position.toArray()).toEqual(orbitAt(A.planets[0], epoch + age));
      for (const body of made) expect(body.update).toHaveBeenLastCalledWith(age, null, dt);
    }
  });

  it('dresses each body through dress, with its of', () => {
    const { build, made } = fakeBuild();
    const seen = [];
    const dress = vi.fn((look, opts, b) => {
      seen.push({ look, opts, b });
      return b(look, opts);
    });
    const near = createNear(new THREE.Group(), { budget: { systemsBuilt: 1 }, build, dress, perFrame: Infinity });
    near.update(SECTOR.systems, [A.at[0] - 200, 0, 0], 0, null);
    const moons = A.planets.flatMap((p) => p.moonList.map((m) => [m, p]));
    expect(moons.length).toBeGreaterThan(0);
    expect(seen).toHaveLength(A.planets.length + moons.length);
    expect(made).toHaveLength(seen.length); // (each made once, by the build dress was handed)
    expect(seen.every((s) => s.b === build)).toBe(true);
    for (const p of A.planets) {
      const s = seen.find((x) => x.opts.of?.id === p.id);
      expect(s.opts).toEqual({ r: p.radius, tier: 'mid', of: { id: p.id, row: p, system: A } });
      expect(s.opts.of.row).toBe(p);
      expect(s.opts.of.system).toBe(A);
      expect(s.look.name).toBe(p.id.toLowerCase()); // (its own look, planetLook.js's)
    }
    for (const [m, p] of moons) {
      const s = seen.find((x) => x.opts.of?.id === m.id);
      expect(s.opts).toEqual({ r: m.radius, small: true, tier: 'mid', of: { id: m.id, row: m, system: A, planet: p } });
      expect(s.opts.of.planet).toBe(p);
      expect(s.look.family).toBe('moon');
    }
    // (without dress, the build is called directly, with the same options: buildBody reads no `of`)
    const direct = fakeBuild();
    createNear(new THREE.Group(), { budget: { systemsBuilt: 1 }, build: direct.build, perFrame: Infinity }).update(SECTOR.systems, [A.at[0] - 200, 0, 0], 0, null);
    expect(direct.made.map((b) => b.opts)).toEqual(seen.map((s) => s.opts));
  });

  it('takes the ground’s octaves down with the quality step', () => {
    const { build, made } = fakeBuild();
    const near = createNear(new THREE.Group(), { budget: { systemsBuilt: 1 }, build, perFrame: Infinity });
    near.update(SECTOR.systems, [A.at[0] - 200, 0, 0], 0, null);
    near.setStep(2);
    expect(made[0].setDetail).toHaveBeenLastCalledWith(0.5);
    near.dispose();
    expect(near.built().size).toBe(0);
  });
});

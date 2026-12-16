import { starHex } from '../../../lib/space/starSpectrum';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { addBodies } from '../gen/systems';
import { beltOf } from '../gen/belts';
import { companionAt, companionsOf } from '../gen/companions';
import { moonAt, orbitAt } from '../gen/orbits';
import { LOOKS } from '../../galaxy/bodies';
import { PLANET_TYPES } from '../gen/tables';
import { AHEAD, FORM, STAR_STRENGTH, TYPE_LOOK, axisOf, buildReach, createNear } from './near';
import { STARLIGHT, fullOf, lightShare } from '../../../lib/space/starlight';
import { SPIN_CYCLE } from '../../../lib/space/spin';
import { FINE, ORBIT_CYCLE, REV_K, revsFor } from '../gen/orbits';
import { WORLD_CYCLE, YEAR_CYCLE, YEAR_K, revsAt } from '../../../lib/space/year';

const planet = (id, type, at, extra = {}) => ({ id, name: id, type, radius: 30, color: '#888888', at, orbit: 400, moons: 0, rings: false, seed: 7n, ...extra });
const SECTOR = addBodies({
  id: 'E:5,0',
  systems: [
    { id: 'A', at: [390000, 0, 0], star: { class: 'G', color: '#fff4ea', size: 150 }, planets: [planet('A:0', 'ringed', [390450, 0, 0], { radius: 60, moons: 2, rings: true }), planet('A:1', 'rock', [390000, 0, 900])] },
    { id: 'B', at: [390800, 0, 0], star: { class: 'M', color: '#ffb56c', size: 90 }, planets: [planet('B:0', 'ocean', [391200, 0, 0])] },
  ],
});
const [A, B] = SECTOR.systems;
// The third system has two companions, with a planet and moon outside both.
const [C] = addBodies({
  id: 'E:5,0',
  systems: [{ id: 'C', seed: 10n, at: [390000, 0, 0], star: A.star, planets: [planet('C:0', 'rock', [390900, 0, 0], { orbit: 900, moons: 1 })] }],
}).systems;

const fakeBuild = () => {
  const made = [];
  const build = (look, opts) => {
    const b = { look, opts, group: new THREE.Group(), reach: opts.r * 1.05, suns: null, update: vi.fn(), setDetail: vi.fn(), dispose: vi.fn() };
    b.setSuns = (list) => (b.suns = list.map((x) => ({ dir: x.dir.clone(), color: x.color.clone(), disc: x.disc }))); // (as buildBody does: copied)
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
  it('spins on the orbits’ cycle, so a day and a year meet their own starts together', () => {
    expect(SPIN_CYCLE).toBe(ORBIT_CYCLE);
  });

  it('keeps the year’s law the hand-made worlds read the generator’s own', () => {
    expect(YEAR_CYCLE).toBe(ORBIT_CYCLE);
    expect(YEAR_K).toBe(REV_K);
    expect(WORLD_CYCLE).toBe(ORBIT_CYCLE * FINE);
    for (let out = 60; out < 60000; out *= 1.17) expect(revsAt(out)).toBe(revsFor(out));
  });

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
    expect(near.stars()).toEqual([{ id: 'A', at: A.at, r: 150, colour: starHex(A.star), strength: STAR_STRENGTH.G, reach: A.reach * 3, full: fullOf(A.star), system: A }]);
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

  it('measures each star’s disc at its planet and each moon as they orbit', () => {
    const { build, made } = fakeBuild();
    const near = createNear(new THREE.Group(), { tier: 'high', budget: { systemsBuilt: 1 }, build, perFrame: Infinity });
    for (const time of [0, 120]) {
      near.update([A], [A.at[0] - 200, 0, 0], time, null);
      expect(made.length).toBeGreaterThan(2);
      for (const body of made) {
        const distance = body.group.position.distanceTo(new THREE.Vector3(...A.at));
        expect(body.suns[0].disc).toBeCloseTo(Math.min(.3, A.star.size / distance), 8);
      }
    }
    near.dispose();
  });

  it.each(['high', 'ultra'])('lights each body from the larger apparent companion on %s as the orbits turn', (tier) => {
    const { build, made } = fakeBuild();
    const group = new THREE.Group();
    group.rotation.y = 1.1;
    const near = createNear(group, { tier, build, perFrame: Infinity });
    const companions = companionsOf(C);
    expect(companions).toHaveLength(2);
    // At the second instant, the nearer companion overtakes the larger one
    // for the planet, while its moon still sees the larger disc on the first.
    for (const [time, picks] of [[1000, [0, 0]], [15000, [1, 0]]]) {
      near.update([C], C.at, time, null);
      expect(made).toHaveLength(2);
      made.forEach((body, index) => {
        expect(body.suns).toHaveLength(2);
        const c = companions[picks[index]];
        const to = new THREE.Vector3(...companionAt(c, C, time)).sub(body.group.position);
        const disc = c.size / to.length();
        const [primary, second] = body.suns;
        expect(second.dir.distanceTo(to.transformDirection(group.matrixWorld))).toBeLessThan(1e-9);
        expect(second.disc).toBeCloseTo(disc, 8);
        const strength = lightShare(900, fullOf(C.star)) * 0.6 * disc / primary.disc;
        const colour = new THREE.Color(starHex(c)).multiplyScalar(strength);
        second.color.toArray().forEach((value, i) => expect(value).toBeCloseTo(colour.toArray()[i], 8));
      });
    }
    near.dispose();
  });

  it.each(['low', 'mid'])('keeps a single source on %s even in a trinary', (tier) => {
    const { build, made } = fakeBuild();
    const near = createNear(new THREE.Group(), { tier, build, perFrame: Infinity });
    near.update([C], C.at, 1000, null);
    expect(made.map(body => body.suns.length)).toEqual([1, 1]);
    near.dispose();
  });

  it('hands a body the way to its star in the world’s axes, however the map it is in is turned', () => {
    const { build, made } = fakeBuild();
    const map = new THREE.Group();
    map.rotation.y = 1.1; // (the universe map turns with the ship's heading)
    const group = new THREE.Group();
    map.add(group);
    const near = createNear(group, { budget: { systemsBuilt: 1 }, build, perFrame: Infinity });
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

  it('lights a world by the square of how far out it goes round: the inner bright, the outer dim, a moon as its planet', () => {
    const { build, made } = fakeBuild();
    const near = createNear(new THREE.Group(), { budget: { systemsBuilt: 1 }, build, perFrame: Infinity });
    near.update(SECTOR.systems, [A.at[0] - 200, 0, 0], 0, null);
    const by = (id) => made.find((b) => b.opts.of.id === id).suns[0].color;
    const full = fullOf(A.star);
    const star = new THREE.Color(A.star.color);
    // (A:0 goes round 450 out, inside the star's full distance: the most; A:1 900 out)
    expect(by('A:0').r).toBeCloseTo(star.r * STARLIGHT.most, 6);
    expect(by('A:1').r).toBeCloseTo(star.r * lightShare(900, full), 6);
    expect(by('A:1').r).toBeLessThan(by('A:0').r);
    // (its colour stays the star's: only how much of it)
    expect(by('A:1').g / by('A:1').r).toBeCloseTo(star.g / star.r, 6);
    for (const m of A.planets[0].moonList) expect(by(m.id).r).toBeCloseTo(by('A:0').r, 9);
    // and the star tells what else it lights how far its full light goes (rogues.js)
    expect(near.stars()[0].full).toBe(full);
  });

  it('turns every planet and moon on an axis of its own, on the shared clock', () => {
    const { build, made } = fakeBuild();
    const near = createNear(new THREE.Group(), { budget: { systemsBuilt: 1 }, build, perFrame: Infinity });
    const cam = [A.at[0] - 200, 0, 0];
    const epoch = 1_800_000_000;
    near.update(SECTOR.systems, cam, epoch, null, 0, 0);
    const then = made.map((b) => b.group.quaternion.clone());
    near.update(SECTOR.systems, cam, epoch + 7, null, 0, 0);
    const y = new THREE.Vector3(0, 1, 0);
    made.forEach((b, i) => {
      const id = b.opts.of.id;
      expect(b.group.quaternion.length(), id).toBeCloseTo(1, 9);
      // it has turned, about a pole that has not moved
      expect(b.group.quaternion.angleTo(then[i]), id).toBeGreaterThan(0.05);
      expect(y.clone().applyQuaternion(b.group.quaternion).distanceTo(y.clone().applyQuaternion(then[i])), id).toBeLessThan(1e-9);
    });
    // each its own axis and its own day
    const poles = new Set(made.map((b) => y.clone().applyQuaternion(b.group.quaternion).toArray().map((v) => v.toFixed(3)).join()));
    expect(poles.size).toBe(made.length);
    // a ringed world stands upright in its ring
    const ringed = made.find((b) => b.opts.of.id === 'A:0');
    expect(y.clone().applyQuaternion(ringed.group.quaternion).distanceTo(axisOf(A.planets[0]))).toBeLessThan(1e-9);
    // and the same clock gives the same face, whoever asks
    const other = fakeBuild();
    const again = createNear(new THREE.Group(), { budget: { systemsBuilt: 1 }, build: other.build, perFrame: Infinity });
    again.update(SECTOR.systems, cam, epoch + 7, null, 0, 0);
    other.made.forEach((b, i) => expect(b.group.quaternion.angleTo(made[i].group.quaternion)).toBeLessThan(1e-9));
  });

  it('gives a system its belt, if the generator gives it one: round its star, readied with it, freed with it', () => {
    const row = (seed) => addBodies({ id: 'E:6,0', systems: [{ id: 'S', seed, at: [0, 0, 0], star: { class: 'G', color: '#fff4ea', size: 150 }, planets: [planet('S:0', 'rock', [600, 0, 0])] }] }).systems[0];
    let withBelt = null;
    let without = null;
    for (let k = 1n; k < 200n && !(withBelt && without); k++) {
      const s = row(k);
      if (beltOf(s)) withBelt ??= s;
      else without ??= s;
    }
    const group = new THREE.Group();
    const near = createNear(group, { budget: { systemsBuilt: 1 }, build: fakeBuild().build, perFrame: Infinity });
    near.update([without], [100, 0, 0], 0, null);
    expect(named(group, 'belt:')).toHaveLength(0);
    near.dispose();
    near.update([withBelt], [100, 0, 0], 0, null);
    const [belt] = named(group, 'belt:');
    expect(belt.name).toBe('belt:S');
    expect(belt.position.toArray()).toEqual([0, 0, 0]);
    expect(belt.parent.name).toBe('system:S');
    expect(near.built().has('S')).toBe(true);
    near.dispose();
    expect(belt.parent).toBeNull();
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

  it('puts a disturbed world where the physics has it, carries its ring, and draws a gone one nowhere', async () => {
    const group = new THREE.Group();
    const { build, made } = fakeBuild();
    // (universe/cataclysm/cosmos.js's place: 0 on its orbit, 1 moved (written in), 2 gone)
    const ringed = A.planets[0];
    const plan = { how: 0, at: [390000, 300, 0] };
    const disturb = {
      place: vi.fn((row, planet, sys, at) => {
        if (row.id !== ringed.id) return 0;
        if (plan.how === 1) [at[0], at[1], at[2]] = plan.at;
        return plan.how;
      }),
    };
    const near = createNear(group, { budget: { systemsBuilt: 1 }, build, prepare: () => Promise.resolve(), perFrame: Infinity, disturb });
    const cam = [A.at[0] - 200, 0, 0];
    near.update(SECTOR.systems, cam, 0, null);
    await Promise.resolve();
    near.update(SECTOR.systems, cam, 0, null);
    const body = made.find((b) => b.opts.of.id === ringed.id);
    const ring = named(group, 'ring:')[0];
    expect(body.group.position.toArray()).toEqual(orbitAt(ringed, 0));
    expect(disturb.place).toHaveBeenCalledWith(ringed, null, A, expect.any(Array), 0);
    // (a moon is asked with its planet)
    const moon = ringed.moonList[0];
    expect(disturb.place).toHaveBeenCalledWith(moon, ringed, A, expect.any(Array), 0);
    plan.how = 1;
    near.update(SECTOR.systems, cam, 5, null);
    expect(body.group.position.toArray()).toEqual(plan.at);
    expect(ring.position.toArray()).toEqual(plan.at);
    expect(near.solids().find((s) => s.id === ringed.id).at).toEqual(plan.at);
    expect(near.bodies().map((b) => b.row.id)).toContain(ringed.id);
    expect(near.bodies().find((b) => b.row.id === ringed.id).system).toBe(A);
    plan.how = 2;
    near.update(SECTOR.systems, cam, 6, null);
    expect(body.group.visible).toBe(false);
    expect(ring.visible).toBe(false);
    expect(near.solids().some((s) => s.id === ringed.id)).toBe(false);
    // (and back, should the physics let it go: shown as it was, solid again)
    plan.how = 0;
    near.update(SECTOR.systems, cam, 7, null);
    expect(body.group.visible).toBe(true);
    expect(ring.visible).toBe(true);
    expect(near.solids().some((s) => s.id === ringed.id)).toBe(true);
    // (re-formed: it, its ring and its solid swell from nothing to its size over FORM seconds, and its ring is
    // no ring to fly through till it has)
    const solid = () => near.solids().find((s) => s.id === ringed.id);
    expect(body.group.scale.x).toBeLessThan(0.05);
    expect(ring.scale.x).toBe(body.group.scale.x);
    expect(solid().r).toBeLessThan(ringed.radius * 0.05);
    expect(near.rings().some((r) => r.id === `ring:${ringed.id}`)).toBe(false);
    near.update(SECTOR.systems, cam, 7, null, FORM / 2);
    expect(body.group.scale.x).toBeCloseTo(0.5, 5);
    expect(solid().r).toBeCloseTo(ringed.radius * 0.5, 5);
    near.update(SECTOR.systems, cam, 7, null, FORM);
    expect(body.group.scale.x).toBe(1);
    expect(ring.scale.x).toBe(1);
    expect(solid().r).toBe(ringed.radius);
    expect(near.rings().some((r) => r.id === `ring:${ringed.id}`)).toBe(true);
    // (one never gone is its size from the start)
    const other = made.find((b) => b.opts.of.id !== ringed.id && b.opts.of.planet == null);
    expect(other.group.scale.x).toBe(1);
  });

  it('swells a star something heats, and hides a gone one: no light, no solid, its worlds in the dark', async () => {
    const group = new THREE.Group();
    const { build, made } = fakeBuild();
    // (universe/cataclysm/cosmos.js's star: { heat, gone }, or null for a star nobody touched)
    const look = { heat: 0, gone: false };
    const disturb = { place: () => 0, star: vi.fn((sys) => (sys.id === A.id ? look : null)) };
    const near = createNear(group, { budget: { systemsBuilt: 1 }, build, prepare: () => Promise.resolve(), perFrame: Infinity, disturb });
    const cam = [A.at[0] - 200, 0, 0];
    near.update(SECTOR.systems, cam, 0, null);
    await Promise.resolve();
    near.update(SECTOR.systems, cam, 0, null);
    const star = named(group, 'star:')[0];
    const body = made.find((b) => b.opts.of.id === A.planets[1].id);
    expect(disturb.star).toHaveBeenCalledWith(A);
    expect(star.scale.x).toBe(150);
    const glow = star.material.uniforms.uGlow.value;
    const lit = body.suns[0].color.r;
    // (the star in the list carries its system, so the powers can aim at it)
    expect(near.stars().find((s) => s.id === A.id).system).toBe(A);
    look.heat = 0.8;
    near.update(SECTOR.systems, cam, 1, null);
    expect(star.scale.x).toBeGreaterThan(150);
    expect(star.material.uniforms.uGlow.value).toBeGreaterThan(glow);
    expect(body.suns[0].color.r).toBeGreaterThan(lit);
    look.heat = 0;
    near.update(SECTOR.systems, cam, 2, null);
    expect(star.scale.x).toBe(150);
    expect(star.material.uniforms.uGlow.value).toBe(glow);
    look.gone = true;
    near.update(SECTOR.systems, cam, 3, null);
    expect(star.visible).toBe(false);
    expect(near.stars().some((s) => s.id === A.id)).toBe(false);
    expect(near.solids().some((s) => s.id === A.id)).toBe(false);
    expect(body.suns[0].color.r).toBeLessThan(lit * 0.2);
    // (back: it swells to its size over FORM seconds, as a world does)
    look.gone = false;
    near.update(SECTOR.systems, cam, 4, null, FORM / 2);
    expect(star.visible).toBe(true);
    expect(star.scale.x).toBeGreaterThan(0);
    expect(star.scale.x).toBeLessThan(150);
    near.update(SECTOR.systems, cam, 5, null, FORM);
    expect(star.scale.x).toBe(150);
  });

  it('takes a gone star’s companions with it: none drawn, none a solid, and back with it', async () => {
    const group = new THREE.Group();
    const { build, made } = fakeBuild();
    const look = { heat: 0, gone: false };
    const disturb = { place: () => 0, star: () => look };
    const near = createNear(group, { tier: 'high', budget: { systemsBuilt: 1 }, build, prepare: () => Promise.resolve(), perFrame: Infinity, disturb });
    const cam = [C.at[0] - 200, 0, 0];
    near.update([C], cam, 0, null);
    await Promise.resolve();
    near.update([C], cam, 0, null);
    const balls = named(group, 'companion:');
    const hot = () => near.solids().filter((s) => s.hot);
    expect(balls).toHaveLength(2);
    expect(hot()).toHaveLength(2);
    expect(made[0].suns).toHaveLength(2);
    look.gone = true;
    near.update([C], cam, 1, null);
    expect(balls.every((b) => !b.visible)).toBe(true);
    expect(hot()).toHaveLength(0);
    expect(made[0].suns).toHaveLength(1);
    expect(made[0].suns[0].disc).toBe(0);
    look.gone = false;
    near.update([C], cam, 2, null);
    expect(balls.every((b) => b.visible)).toBe(true);
    expect(hot()).toHaveLength(2);
    expect(made[0].suns).toHaveLength(2);
    near.dispose();
  });
});

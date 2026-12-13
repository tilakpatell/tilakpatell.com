import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createSectorPortals } from './sectorPortals';
import { PORTALS } from './portals';
import { SHOWS, crackleAt, gooAt, sinceSurge, spinAt, surgeAt } from './portalShow';

const make = (o) => {
  const parent = new THREE.Group();
  return { parent, portals: createSectorPortals(parent, o) };
};
const meshes = (g) => g.children.filter((c) => c.isMesh);

describe('the sector portals, drawn', () => {
  it('stands one at each portal’s place, named for it', () => {
    const { parent, portals } = make();
    expect(parent.children).toEqual([portals.group]);
    expect(portals.group.children.map((g) => g.name)).toEqual(PORTALS.map((p) => `portal-${p.id}`));
    PORTALS.forEach((p, i) => expect(portals.group.children[i].position.toArray()).toEqual(p.at));
  });

  it('draws each as a haze, the goo falling in and its face, in that order', () => {
    const { portals } = make();
    for (const g of portals.group.children) {
      const drawn = meshes(g).sort((a, b) => a.renderOrder - b.renderOrder);
      expect(drawn).toHaveLength(3);
      const [haze, gobs, face] = drawn;
      expect(haze.material.blending).toBe(THREE.AdditiveBlending);
      expect(gobs.geometry.isInstancedBufferGeometry).toBe(true);
      expect(face.material.blending).toBe(THREE.CustomBlending);
      // light and goo over space: none of it writes depth but the goo, which is solid
      expect(haze.material.depthWrite).toBe(false);
      expect(face.material.depthWrite).toBe(false);
      expect(gobs.material.depthWrite).toBe(true);
    }
  });

  it('draws the Curve Rift as big as it’s shown, not as it takes you', () => {
    const { portals } = make();
    const face = (id) =>
      meshes(portals.group.children[PORTALS.findIndex((p) => p.id === id)])
        .filter((m) => !m.geometry.isInstancedBufferGeometry)
        .sort((a, b) => b.renderOrder - a.renderOrder)[0];
    const rift = PORTALS.find((p) => p.id === 'rmportal');
    const back = PORTALS.find((p) => p.id === 'rmportal-back');
    expect(rift.show).toBeGreaterThan(rift.r);
    expect(face('rmportal').scale.x / face('rmportal-back').scale.x).toBeCloseTo(rift.show / back.r);
  });

  it('gives every gob a seed of its own, and fewer of them on a small device', () => {
    const count = (o) => meshes(make(o).portals.group.children[0]).find((m) => m.geometry.isInstancedBufferGeometry).geometry;
    const big = count();
    const little = count({ small: true });
    expect(little.instanceCount).toBeLessThan(big.instanceCount);
    const seeds = big.getAttribute('aSeed');
    expect(seeds.count).toBe(big.instanceCount);
    for (let i = 0; i < seeds.count; i++) {
      for (const v of [seeds.getX(i), seeds.getY(i), seeds.getZ(i)]) expect(v >= 0 && v < 1).toBe(true);
      expect(seeds.getW(i)).toBeGreaterThan(0);
    }
    expect(new Set(Array.from({ length: seeds.count }, (_, i) => seeds.getX(i))).size).toBe(seeds.count);
  });

  it('turns every portal to the camera, the great one drawn lopsided', () => {
    const { parent, portals } = make();
    parent.rotation.y = 0.7;
    parent.updateMatrixWorld(true);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(100, 15, -200);
    camera.rotation.set(0.2, -0.4, 0.1);
    portals.update(3, camera);
    portals.group.children.forEach((g, i) => {
      const towardEye = camera.position.clone().sub(g.getWorldPosition(new THREE.Vector3())).normalize();
      expect(g.getWorldDirection(new THREE.Vector3()).dot(towardEye)).toBeCloseTo(1, 5);
      if (PORTALS[i].show) expect(g.scale.y).toBeGreaterThan(g.scale.x);
      else expect(g.scale.toArray()).toEqual([1, 1, 1]);
    });
  });

  it('says where a portal’s lip shows, for the crossing through it to open its mouth right there', () => {
    const { parent, portals } = make();
    parent.updateMatrixWorld(true);
    const rift = PORTALS.find((p) => p.id === 'rmportal');
    const r = (rift.show ?? rift.r) * 0.92; // (its lip)
    // (looking straight at it from 4 lip radii off, level: it's in the middle, as wide as its lip, taller, lopsided)
    const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 1e5);
    camera.position.set(rift.at[0], rift.at[1], rift.at[2] + 4 * r);
    camera.lookAt(...rift.at);
    portals.update(3, camera);
    const seen = portals.onScreen('rmportal', camera);
    const crossing = portals.crossing('rmportal', camera);
    expect(crossing).toEqual({ frame: seen, t: 3, seed: 2.3, spin: spinAt(SHOWS.rift, 3), burp: 1, surge: 0, arc: crackleAt(SHOWS.rift, 3).k, bolt: crackleAt(SHOWS.rift, 3).bolt });
    expect(portals.crossing('nowhere', camera)).toBeNull();
    const half = 1 / (4 * Math.tan((17 * Math.PI) / 180)); // (a lip radius 4 off, in half-heights)
    const g = portals.group.children[PORTALS.indexOf(rift)];
    expect(seen.at[0]).toBeCloseTo(0, 9);
    expect(seen.at[1]).toBeCloseTo(0, 9);
    expect(seen.x[0]).toBeCloseTo(half * g.scale.x, 2);
    expect(seen.y[1]).toBeCloseTo(half * g.scale.y, 2);
    expect(Math.abs(seen.x[1]) + Math.abs(seen.y[0])).toBeLessThan(1e-9);
    // (behind the camera, or not a portal: none)
    camera.lookAt(rift.at[0], rift.at[1], rift.at[2] + 8 * r);
    expect(portals.onScreen('rmportal', camera)).toBeNull();
    expect(portals.onScreen('nowhere', camera)).toBeNull();
  });

  it('shares one clock across its shaders, and lets everything go', () => {
    const { parent, portals } = make();
    portals.update(12.5, null);
    const mats = portals.group.children.flatMap((g) => meshes(g).map((m) => m.material));
    for (const m of mats) expect(m.uniforms.uTime.value).toBe(12.5);
    let gone = 0;
    for (const m of mats) m.addEventListener('dispose', () => gone++);
    portals.dispose();
    expect(gone).toBe(mats.length);
    expect(parent.children).toHaveLength(0);
  });

  it('burps when something comes out of a portal: its lip swells, a ring runs out, and it settles', () => {
    const parent = new THREE.Group();
    const portals = createSectorPortals(parent);
    const face = (id) => {
      let u = null;
      portals.group.getObjectByName(`portal-${id}`).traverse((o) => (u ??= o.material?.uniforms?.uBurp ?? null));
      return u;
    };
    portals.update(10, null);
    expect(face('rmportal').value).toBe(1); // (settled)
    expect(portals.burp('rmportal')).toBe(true);
    expect(portals.burp('nowhere')).toBe(false);
    portals.update(10.1, null);
    expect(face('rmportal').value).toBe(0);
    expect(face('rmportal-back').value).toBe(1); // (only the one asked)
    portals.update(10.5, null);
    const half = face('rmportal').value;
    expect(half).toBeGreaterThan(0.3);
    expect(half).toBeLessThan(0.7);
    // (another on its heels doesn't start it again)
    portals.burp('rmportal');
    portals.update(10.6, null);
    expect(face('rmportal').value).toBeGreaterThan(half);
    portals.update(12, null);
    expect(face('rmportal').value).toBe(1);
    portals.dispose();
  });

  it('plays each portal’s show: turning all the time, surging, and spitting by itself as a surge ends', () => {
    const parent = new THREE.Group();
    const portals = createSectorPortals(parent);
    const uniform = (id, name) => {
      let u = null;
      portals.group.getObjectByName(`portal-${id}`).traverse((o) => (u ??= o.material?.uniforms?.[name] ?? null));
      return u;
    };
    // (the rift's first surge at its height, and the moment it ends)
    let height = 0;
    while (surgeAt(SHOWS.rift, height) < 0.99) height += 0.01;
    let end = height;
    while (surgeAt(SHOWS.rift, end) > 0) end += 0.01;
    portals.update(1, null);
    const calm = uniform('rmportal', 'uSpin').value;
    expect(uniform('rmportal', 'uSurge').value).toBe(0);
    portals.update(height, null);
    expect(uniform('rmportal', 'uSpin').value).toBeCloseTo(spinAt(SHOWS.rift, height), 6);
    expect(uniform('rmportal', 'uSpin').value).toBeGreaterThan(calm);
    expect(uniform('rmportal', 'uSurge').value).toBeGreaterThan(0.99);
    expect(uniform('rmportal', 'uGoo').value).toBeCloseTo(gooAt(SHOWS.rift, height), 6);
    // (the way home keeps its own: not surging with it)
    expect(uniform('rmportal-back', 'uSurge').value).toBe(surgeAt(SHOWS.back, height));
    expect(uniform('rmportal', 'uBurp').value).toBe(1);
    portals.update(end + 0.3, null);
    const spit = uniform('rmportal', 'uBurp').value;
    expect(spit).toBeGreaterThan(0.2);
    expect(spit).toBeLessThan(0.6);
    expect(sinceSurge(SHOWS.back, end + 0.3)).toBe(Infinity);
    expect(uniform('rmportal-back', 'uBurp').value).toBe(1);
    portals.update(end + 2, null);
    expect(uniform('rmportal', 'uBurp').value).toBe(1);
    portals.dispose();
  });
});

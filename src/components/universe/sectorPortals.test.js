import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createSectorPortals } from './sectorPortals';
import { PORTALS } from './portals';
import { SHOWS, crackleAt, sinceSurge, spinAt, surgeAt } from './portalShow';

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

  it('draws each as the goo falling in and the one portal’s face on its funnel, its drops before it', () => {
    const { portals } = make();
    for (const g of portals.group.children) {
      const drawn = meshes(g).sort((a, b) => a.renderOrder - b.renderOrder);
      expect(drawn).toHaveLength(2);
      const [gobs, face] = drawn;
      // (the face never a flat card: Houdini’s fluid on a funnel whose throat goes down away from the camera)
      expect(face.geometry.type).not.toBe('PlaneGeometry');
      expect(face.geometry.userData.portal.depth).toBeGreaterThan(0);
      expect(face.material.uniforms.uSwirl).toBeDefined();
      expect(face.material.premultipliedAlpha).toBe(true);
      expect(face.material.toneMapped).toBe(false);
      // (as light, for the map’s film: no output transform of its own)
      expect(face.material.fragmentShader).not.toContain('colorspace_fragment');
      const drops = face.children.find((c) => c.isInstancedMesh);
      expect(drops.renderOrder).toBeGreaterThan(face.renderOrder);
      expect(drops.material.uniforms.uFade).toBe(face.material.uniforms.uFade);
      // the goo falling in: the face’s own globules, solid
      expect(gobs.isInstancedMesh).toBe(true);
      expect(gobs.material.uniforms.uBlue).toBe(face.material.uniforms.uBlue);
      // light over space: the face writes no depth; the goo is solid, and does
      expect(face.material.transparent).toBe(true);
      expect(face.material.depthWrite).toBe(false);
      expect(gobs.material.transparent).toBe(false);
      expect(gobs.material.depthWrite).toBe(true);
    }
  });

  it('draws the Curve Rift as big as it’s shown, not as it takes you, each lip where the old face had it', () => {
    const { portals } = make();
    const lip = (id) => meshes(portals.group.children[PORTALS.findIndex((p) => p.id === id)]).find((m) => m.geometry.userData.portal).geometry.userData.portal.lip;
    const rift = PORTALS.find((p) => p.id === 'rmportal');
    const back = PORTALS.find((p) => p.id === 'rmportal-back');
    expect(rift.show).toBeGreaterThan(rift.r);
    expect(lip('rmportal') / lip('rmportal-back')).toBeCloseTo(rift.show / back.r);
    for (const p of PORTALS) expect(lip(p.id)).toBeCloseTo((p.show ?? p.r) * 0.92, 9);
    expect(portals.lip('rmportal-back')).toBeCloseTo(lip('rmportal-back'), 9);
  });

  it('gives every gob a place of its own on its spiral in, and fewer of them on a small device', () => {
    const gobsOf = (o) => {
      const { portals } = make(o);
      portals.update(7.5, null);
      const g = portals.group.children[0];
      return { gobs: meshes(g).find((m) => m.isInstancedMesh), lip: meshes(g).find((m) => m.geometry.userData.portal).geometry.userData.portal.lip };
    };
    const big = gobsOf();
    const little = gobsOf({ small: true });
    expect(little.gobs.count).toBeLessThan(big.gobs.count);
    const m = big.gobs.instanceMatrix.array;
    const spots = new Set();
    for (let i = 0; i < big.gobs.count; i++) {
      const [x, y, z] = [m[i * 16 + 12], m[i * 16 + 13], m[i * 16 + 14]].map((v) => v / big.lip);
      // (from 1.9 lip radii in to just inside the lip, and off the plane no more than 0.7 either side)
      expect(Math.hypot(x, y)).toBeGreaterThan(0.87);
      expect(Math.hypot(x, y)).toBeLessThan(1.91);
      expect(Math.abs(z)).toBeLessThanOrEqual(0.7);
      spots.add(`${x.toFixed(4)},${y.toFixed(4)}`);
    }
    expect(spots.size).toBe(big.gobs.count);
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

  it('drives every face by the portals’ one clock, and lets everything go', () => {
    const { parent, portals } = make();
    portals.update(12.5, null);
    const faces = portals.group.children.map((g) => meshes(g).find((m) => m.geometry.userData.portal));
    for (const f of faces) expect(f.material.uniforms.uTime.value).toBe(12.5);
    const mats = new Set();
    portals.group.traverse((o) => o.material && mats.add(o.material));
    // (each a face, its drops and its goo falling in)
    expect(mats.size).toBe(portals.group.children.length * 3);
    let gone = 0;
    for (const m of mats) m.addEventListener('dispose', () => gone++);
    portals.dispose();
    expect(gone).toBe(mats.size);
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
    // (the gobs, how far each moved over a twentieth of a second: the median, so one coming round again counts for nothing)
    const gobs = portals.group.getObjectByName('portal-rmportal').children.find((c) => c.isInstancedMesh && !c.geometry.userData.portal);
    const moved = (t) => {
      portals.update(t, null);
      const a = Float32Array.from(gobs.instanceMatrix.array);
      portals.update(t + 0.05, null);
      const b = gobs.instanceMatrix.array;
      const d = Array.from({ length: gobs.count }, (_, i) => Math.hypot(b[i * 16 + 12] - a[i * 16 + 12], b[i * 16 + 13] - a[i * 16 + 13], b[i * 16 + 14] - a[i * 16 + 14]));
      return d.sort((p, q) => p - q)[d.length >> 1];
    };
    const calmFall = moved(1);
    portals.update(1, null);
    // (at rest the fluid turns of itself: the face is handed no turn over it)
    const calm = uniform('rmportal', 'uSpin').value;
    expect(calm).toBe(0);
    expect(uniform('rmportal', 'uSurge').value).toBe(0);
    const surgeFall = moved(height);
    portals.update(height, null);
    // (what the surge has added over the show’s own pace)
    expect(uniform('rmportal', 'uSpin').value).toBeCloseTo(spinAt(SHOWS.rift, height) - SHOWS.rift.turn * height, 6);
    expect(uniform('rmportal', 'uSpin').value).toBeGreaterThan(calm);
    expect(uniform('rmportal', 'uSurge').value).toBeGreaterThan(0.99);
    // (its goo falling in faster: on gooAt’s clock, which runs at 1 + rush at a surge’s height)
    expect(surgeFall).toBeGreaterThan(calmFall * 1.8);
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

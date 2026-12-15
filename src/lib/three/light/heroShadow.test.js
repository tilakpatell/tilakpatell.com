import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SOFT, createHeroShadow, heroSignature, heroSphere, shadowBounds, shadowRoles, softTexels, BOTH_SIZE, STATION_REACH, fitOf, sizeFor } from './heroShadow';

// three's own shadow camera, as DirectionalLightShadow.updateMatrices places it
function shadowCamera(light, b) {
  const cam = new THREE.OrthographicCamera(b.left, b.right, b.top, b.bottom, b.near, b.far);
  cam.position.setFromMatrixPosition(light.matrixWorld);
  cam.lookAt(new THREE.Vector3().setFromMatrixPosition(light.target.matrixWorld));
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}
const ndc = (cam, p) => p.clone().project(cam);

describe('shadowBounds', () => {
  it('frames a sphere far from where the light is, in three’s own shadow camera', () => {
    const light = new THREE.DirectionalLight();
    light.position.set(-0.6, 0.62, 0.48).normalize().multiplyScalar(50);
    light.updateMatrixWorld(true);
    light.target.updateMatrixWorld(true);
    const centre = new THREE.Vector3(812.4, -37.2, -1290.7);
    const r = 0.15;
    const cam = shadowCamera(light, shadowBounds(light.position, light.target.position, centre, r));
    const c = ndc(cam, centre);
    expect(Math.abs(c.x)).toBeLessThan(1e-3);
    expect(Math.abs(c.y)).toBeLessThan(1e-3);
    expect(Math.abs(c.z)).toBeLessThan(1e-3);
    // the sphere's edge, across the light and along it, at the box's edges
    const dir = light.position.clone().normalize();
    const side = new THREE.Vector3(0, 1, 0).cross(dir).normalize();
    expect(Math.abs(ndc(cam, centre.clone().addScaledVector(side, r)).x)).toBeCloseTo(1, 2);
    expect(Math.abs(ndc(cam, centre.clone().addScaledVector(dir, r)).z)).toBeCloseTo(1, 2);
  });
});

describe('createHeroShadow', () => {
  it('turns the light’s shadow on at its size and fits it, the light where it was', () => {
    const light = new THREE.DirectionalLight();
    light.position.set(0, 50, 0.1);
    light.updateMatrixWorld(true);
    const s = createHeroShadow(light, { size: 1024, radius: 3 });
    expect(light.castShadow).toBe(true);
    expect(light.shadow.mapSize.x).toBe(1024);
    s.fit(new THREE.Vector3(10, 0, 5), 0.2);
    expect(light.position.toArray()).toEqual([0, 50, 0.1]);
    expect(light.shadow.camera.right - light.shadow.camera.left).toBeCloseTo(0.42, 6);
    // (a texel of the box across, in the world's units)
    expect(light.shadow.normalBias).toBeCloseTo(0.42 / 1024, 9);
  });
  it('keeps its edge as wide on the hull whatever the map’s size', () => {
    expect(softTexels(2048)).toBeCloseTo(SOFT * 2048, 9);
    expect(softTexels(4096)).toBeCloseTo(2 * softTexels(2048), 9);
    expect(softTexels(1024)).toBe(1.5); // (a coarse map's edge kept wide enough to hide its steps)
    const light = new THREE.DirectionalLight();
    const s = createHeroShadow(light, { size: 4096 });
    expect(light.shadow.radius).toBeCloseTo(softTexels(4096), 9);
    s.setSize(2048);
    expect(light.shadow.radius).toBeCloseTo(softTexels(2048), 9);
  });
  it('fits where the light is now, though it moved since it was last drawn', () => {
    const light = new THREE.DirectionalLight();
    light.position.set(0, 50, 0.1);
    light.updateMatrixWorld(true);
    const s = createHeroShadow(light);
    // (the map turned this frame: the key's way moved, its matrix not yet worked out)
    light.position.set(-0.6, 0.62, 0.48).normalize().multiplyScalar(50);
    const centre = new THREE.Vector3(12, -3, 7);
    s.fit(centre, 0.5);
    const c = light.shadow.camera;
    const cam = shadowCamera(light, { left: c.left, right: c.right, top: c.top, bottom: c.bottom, near: c.near, far: c.far });
    const at = ndc(cam, centre);
    expect(Math.hypot(at.x, at.y, at.z)).toBeLessThan(1e-3);
  });
  it('changes its map’s size without touching anything that compiles', () => {
    const light = new THREE.DirectionalLight();
    const s = createHeroShadow(light, { size: 2048 });
    const map = { dispose: () => (map.gone = true) };
    light.shadow.map = map;
    s.setSize(1024);
    expect(map.gone).toBe(true);
    expect(light.shadow.map).toBe(null);
    expect(light.shadow.mapSize.x).toBe(1024);
    expect(light.castShadow).toBe(true);
  });
});

// a hull four long with a wing across it, and a pane of glass
function ship() {
  const group = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 4), new THREE.MeshStandardMaterial());
  const wing = new THREE.Mesh(new THREE.BoxGeometry(6, 0.2, 1), new THREE.MeshStandardMaterial());
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, 0.1), new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.4 }));
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.3, 8), new THREE.MeshBasicMaterial());
  group.add(hull, wing, glass, glow);
  return { group, hull, wing, glass, glow };
}

describe('heroSphere', () => {
  it('is the same ball in the ship’s own frame however the ship is turned, scaled or placed', () => {
    const a = ship();
    const b = ship();
    b.group.position.set(900, -40, 1200);
    b.group.rotation.set(0.4, 0.9, -0.6, 'YXZ');
    b.group.scale.setScalar(0.07);
    const parent = new THREE.Group();
    parent.rotation.y = 2.2;
    parent.add(b.group);
    const sa = heroSphere(a.group, { at: new THREE.Vector3() });
    const sb = heroSphere(b.group, { at: new THREE.Vector3() });
    expect(sb.at.distanceTo(sa.at)).toBeLessThan(1e-4);
    expect(sb.r).toBeCloseTo(sa.r, 4);
    expect(sb.reach).toBeCloseTo(sa.reach, 4);
  });
  it('reaches its furthest part and no further: tighter than the box’s own corner', () => {
    const { group } = ship();
    const s = heroSphere(group, { at: new THREE.Vector3() });
    expect(s.at.length()).toBeLessThan(1e-9);
    expect(s.r).toBeCloseTo(Math.hypot(3, 0.5, 2), 9); // (the box round all of it, corner to middle)
    expect(s.reach).toBeCloseTo(Math.hypot(3, 0.1, 0.5), 9); // (the wing’s tip)
    expect(s.reach).toBeLessThan(s.r);
  });
  it('reaches only what counts, when told what does: a flash round the ship widens its box, not its reach', () => {
    const { group } = ship();
    const flash = new THREE.Mesh(new THREE.SphereGeometry(9, 8, 6), new THREE.MeshBasicMaterial({ transparent: true }));
    group.add(flash);
    const s = heroSphere(group, { at: new THREE.Vector3() }, (o) => shadowRoles(o.material).receive);
    expect(s.r).toBeGreaterThan(9);
    expect(s.reach).toBeCloseTo(Math.hypot(3, 0.1, 0.5), 6);
    // (nothing counted: the whole box, never a box of no size)
    expect(heroSphere(group, { at: new THREE.Vector3() }, () => false).reach).toBe(s.r);
  });
  it('leaves out what is hidden inside it, and is nothing with nothing in it', () => {
    const { group, wing } = ship();
    wing.visible = false;
    expect(heroSphere(group, { at: new THREE.Vector3() }).reach).toBeCloseTo(Math.hypot(1, 0.5, 2), 9);
    group.visible = false; // (the ship itself hidden, in the seat: still measured)
    expect(heroSphere(group, { at: new THREE.Vector3() }).r).toBeGreaterThan(0);
    expect(heroSphere(new THREE.Group(), { at: new THREE.Vector3() }).r).toBe(0);
  });
});

describe('heroSignature', () => {
  it('changes as a mesh comes, goes or is hidden, and not otherwise', () => {
    const { group, wing } = ship();
    const was = heroSignature(group);
    group.rotation.y = 1;
    group.visible = false;
    expect(heroSignature(group)).toBe(was);
    const model = new THREE.Group();
    model.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
    group.add(model);
    const mounted = heroSignature(group);
    expect(mounted).not.toBe(was);
    wing.visible = false;
    expect(heroSignature(group)).not.toBe(mounted);
    wing.visible = true;
    expect(heroSignature(group)).toBe(mounted);
  });
});

describe('shadowRoles', () => {
  it('casts from what is lit and solid, and falls on whatever is lit: glass takes it and casts none', () => {
    const { hull, glass, glow } = ship();
    expect(shadowRoles(hull.material)).toEqual({ cast: true, receive: true });
    expect(shadowRoles(glass.material)).toEqual({ cast: false, receive: true });
    expect(shadowRoles(glow.material)).toEqual({ cast: false, receive: false });
    expect(shadowRoles([hull.material, glass.material])).toEqual({ cast: false, receive: true });
    expect(shadowRoles([hull.material, glow.material])).toEqual({ cast: false, receive: false });
    expect(shadowRoles(null)).toEqual({ cast: false, receive: false });
  });

  it('frames a station that stands by the ship with it, one sphere round both, and the ship alone otherwise', () => {
    const ship = { at: [0, 0, 0], r: 2 };
    expect(fitOf(ship, null)).toEqual({ at: [0, 0, 0], r: 2, both: false });
    // (far off: the ship alone)
    expect(fitOf(ship, { at: [0, 0, 100 * STATION_REACH], r: 99 }).both).toBe(false);
    // (by it: the sphere reaches both far sides, on the line between them)
    const f = fitOf(ship, { at: [30, 0, 0], r: 20 });
    expect(f.both).toBe(true);
    expect(f.r).toBeCloseTo((30 + 2 + 20) / 2, 9);
    expect(f.at[0] - f.r).toBeCloseTo(-2, 9);
    expect(f.at[0] + f.r).toBeCloseTo(50, 9);
    // (in its hangar, inside the station's sphere: the station's)
    expect(fitOf(ship, { at: [3, 0, 0], r: 20 })).toEqual({ at: [3, 0, 0], r: 20, both: true });
    // (the map grows on High alone while it frames both)
    expect(sizeFor(2048, true)).toBe(BOTH_SIZE);
    expect(sizeFor(2048, false)).toBe(2048);
    for (const s of [512, 1024, 4096]) expect(sizeFor(s, true)).toBe(s);
  });
});

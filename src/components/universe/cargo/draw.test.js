import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { UNIVERSE, fullSector } from '../../expanse/shared/gen';
import { MOTE, createDriftDraw, DUST_BOX, moteLook, trailOnScreen } from './draw';
import { inRing, ringCoords, ringFrame, ringPoint } from './rigs';

const moon = fullSector(UNIVERSE, 1, 0, 0, { lattice: false })
  .systems.flatMap((s) => (s.planets ?? []).flatMap((p) => p.moonList ?? []))
  .find((m) => m.mined);
const ring = ringFrame(moon, [1000, -40, 2500], 777.25);
const at = (a, b, h) => {
  const [x, y, z] = ringPoint(ring, a, b, h);
  return { x, y, z };
};

describe('a mined-out moon’s band of dust, laid in its ring', () => {
  const draw = createDriftDraw(new THREE.Group());
  const mid = (ring.inner + ring.outer) / 2;

  it('lights only motes inside the ring (its width and its thickness), round the ship', () => {
    const ship = at(mid * 0.6, mid * 0.8, 0);
    draw.dust(ship, moon.radius, ring);
    const { shown, lit } = draw.dustNow();
    expect(shown).toBe(true);
    expect(lit.length).toBeGreaterThan(300); // (every mote laid in the ring: most of them within the box's reach)
    for (const p of lit) {
      expect(inRing(ring, p, 1e-6)).toBe(true);
      expect(Math.hypot(p[0] - ship.x, p[1] - ship.y, p[2] - ship.z)).toBeLessThanOrEqual(DUST_BOX);
    }
  });

  it('at the ring’s inner edge, lights none inside it', () => {
    draw.dust(at(ring.inner, 0, 0), moon.radius, ring);
    const { lit } = draw.dustNow();
    expect(lit.length).toBeGreaterThan(0);
    for (const p of lit) expect(ringCoords(ring, p).rho).toBeGreaterThanOrEqual(ring.inner - 1e-6);
  });

  it('keeps each mote where it is in the ring as the ship goes round it (only those wrapped past the box move)', () => {
    const th = 0.3;
    draw.dust(at(mid * Math.cos(th), mid * Math.sin(th), 0), moon.radius, ring);
    const was = draw.dustNow().lit;
    const step = 1 / mid; // (a unit on round the ring)
    draw.dust(at(mid * Math.cos(th + step), mid * Math.sin(th + step), 0), moon.radius, ring);
    const now = new Set(draw.dustNow().lit.map((p) => p.map((v) => v.toFixed(4)).join()));
    const kept = was.filter((p) => now.has(p.map((v) => v.toFixed(4)).join())).length;
    expect(kept / was.length).toBeGreaterThan(0.8);
  });

  it('with no ring, is the old box of dust round the ship; with no ship, none', () => {
    draw.dust({ x: 0, y: 0, z: 0 }, moon.radius);
    expect(draw.dustNow().lit.length).toBeGreaterThan(50);
    draw.dust(null);
    expect(draw.dustNow().shown).toBe(false);
  });
});

describe('a rock’s chips, cleared when its rest ends', () => {
  it('clears only that rock’s chips, and the draw with the last of them', () => {
    const draw = createDriftDraw(new THREE.Group());
    draw.chip({ at: [0, 0, 0], out: [0, 1, 0], size: 4, id: 'a' });
    draw.chip({ at: [5, 0, 0], out: [0, 1, 0], size: 4, id: 'b' });
    draw.chip({ at: [9, 0, 0], out: [1, 0, 0], size: 4, id: 'a' });
    expect(draw.chipIds()).toEqual(['a', 'b']);
    const before = draw.draws();
    draw.heal('a');
    expect(draw.chipIds()).toEqual(['b']);
    expect(draw.draws()).toBe(before);
    draw.heal('b');
    expect(draw.chipIds()).toEqual([]);
    expect(draw.draws()).toBe(before - 1);
  });
});

describe('a mote’s look, by how near the ship it is', () => {
  it('is a size in the world, its grain’s, and firms toward the hull, gone at the edge of its box', () => {
    const at = [0.95, 0.7, 0.4, 0.1, 0];
    for (const g of [0, 0.5, 1]) {
      const looks = at.map((o) => moteLook(o, g));
      for (let i = 1; i < looks.length; i++) expect(looks[i].alpha).toBeGreaterThan(looks[i - 1].alpha);
      for (const l of looks) {
        expect(l.size).toBeGreaterThanOrEqual(MOTE.size[0]);
        expect(l.size).toBeLessThanOrEqual(MOTE.size[1]);
        expect(l.alpha).toBeLessThanOrEqual(1);
      }
    }
    expect(moteLook(0.5, 1).size).toBeGreaterThan(moteLook(0.5, 0).size);
    expect(moteLook(1).alpha).toBe(0);
    expect(moteLook(1.4).alpha).toBe(0);
  });

  it('is drawn over the scene, not added to it, its tint under 1, in one draw: never blown out on a lit moon or a sun', () => {
    const group = new THREE.Group();
    const draw = createDriftDraw(group);
    const dust = group.getObjectByName('cargo-dust');
    expect(dust.material.blending).toBe(THREE.NormalBlending);
    draw.dust({ x: 0, y: 0, z: 0 }, 40);
    const col = dust.geometry.attributes.color;
    expect(col.itemSize).toBe(4);
    for (let i = 0; i < col.count; i++) for (const c of [col.getX(i), col.getY(i), col.getZ(i), col.getW(i)]) expect(c).toBeLessThanOrEqual(1);
    expect(draw.draws()).toBe(1);
  });

  it('trails along its motion only while the ship moves, and never with motion reduced: in CSS pixels at any pixel ratio', () => {
    const group = new THREE.Group();
    const draw = createDriftDraw(group);
    const dust = group.getObjectByName('cargo-dust');
    const u = dust.material.uniforms;
    const still = new THREE.Group();
    createDriftDraw(still, { reduced: true });
    const r = (ratio) => ({ getDrawingBufferSize: (v) => v.set(1280 * ratio, 800 * ratio), getPixelRatio: () => ratio });
    still.getObjectByName('cargo-dust').onBeforeRender(r(2));
    expect(still.getObjectByName('cargo-dust').material.uniforms.uStreak.value).toBe(0);
    // (the ship's velocity in the map's frame, as it is: the shader turns it by the dust's own model-view)
    draw.dust({ x: 0, y: 0, z: 0 }, 40, null, [3, 0, -30]);
    dust.onBeforeRender(r(1));
    expect(u.uHalf.value.toArray()).toEqual([640, 400]);
    expect(u.uVel.value.toArray().map((v) => +v.toFixed(6))).toEqual([3 * MOTE.streak.s, 0, -30 * MOTE.streak.s].map((v) => +v.toFixed(6)));
    expect([u.uPx.value.x, u.uPx.value.y, u.uStreak.value]).toEqual([MOTE.px[0], MOTE.px[1], MOTE.streak.px]);
    // (on a screen at twice the pixels, the same size and trail to the eye: twice the drawing buffer's pixels)
    dust.onBeforeRender(r(2));
    expect(u.uHalf.value.toArray()).toEqual([1280, 800]);
    expect([u.uPx.value.x, u.uPx.value.y, u.uStreak.value]).toEqual([MOTE.px[0] * 2, MOTE.px[1] * 2, MOTE.streak.px * 2]);
    draw.dust({ x: 0, y: 0, z: 0 }, 40);
    dust.onBeforeRender(r(1));
    expect(u.uVel.value.length()).toBe(0);
  });

  it('trails back the way a mote came on the screen, the map turned with the ship’s heading as it is in flight', () => {
    // (the dust in the map, the map turned 90° about y as `state.yaw` turns it; the camera at the middle, looking down -z)
    const map = new THREE.Group();
    map.rotation.y = Math.PI / 2;
    const dust = new THREE.Object3D();
    map.add(dust);
    map.updateMatrixWorld(true);
    const camera = new THREE.PerspectiveCamera(34, 1.6, 0.06, 45000);
    camera.updateMatrixWorld(true);
    const modelView = new THREE.Matrix4().multiplyMatrices(camera.matrixWorldInverse, dust.matrixWorld);
    const half = [640, 400];
    const screen = (p) => {
      const v = new THREE.Vector3(...p).applyMatrix4(dust.matrixWorld).project(camera);
      return [v.x * half[0], v.y * half[1]];
    };
    const vel = [4, 0.5, -2]; // (the ship's velocity in the map's frame)
    for (const pos of [[3, -0.5, 1], [-2, 0.3, 2], [1, 0.8, -1]]) {
      // (a moment on, the ship moved by vel·dt: the mote moved by −vel·dt against it, so it slid this way on the screen)
      const dt = 0.01;
      const a = screen(pos);
      const b = screen(pos.map((v, k) => v - vel[k] * dt));
      const moved = [b[0] - a[0], b[1] - a[1]];
      const trail = trailOnScreen(modelView, camera.projectionMatrix, pos, vel.map((v) => v * dt), half);
      // (the trail runs back the way it came: opposite its motion)
      const cos = (trail[0] * moved[0] + trail[1] * moved[1]) / (Math.hypot(...trail) * Math.hypot(...moved));
      expect(cos).toBeLessThan(-0.999);
      // (turned by the camera alone, as the map's own turn left out, it points somewhere else)
      const camOnly = trailOnScreen(camera.matrixWorldInverse, camera.projectionMatrix, new THREE.Vector3(...pos).applyMatrix4(dust.matrixWorld).toArray(), vel.map((v) => v * dt), half);
      const off = (camOnly[0] * moved[0] + camOnly[1] * moved[1]) / (Math.hypot(...camOnly) * Math.hypot(...moved));
      expect(off).toBeGreaterThan(-0.99);
    }
  });;
});

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { UNIVERSE, fullSector } from '../../expanse/shared/gen';
import { MOTE, createDriftDraw, DUST_BOX, moteLook } from './draw';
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

  it('trails along its motion only while the ship moves, and never with motion reduced', () => {
    const group = new THREE.Group();
    const draw = createDriftDraw(group);
    const u = group.getObjectByName('cargo-dust').material.uniforms;
    expect(u.uStreak.value).toBe(MOTE.streak.px);
    const still = new THREE.Group();
    expect(createDriftDraw(still, { reduced: true }) && still.getObjectByName('cargo-dust').material.uniforms.uStreak.value).toBe(0);
    // (its velocity in the camera's frame, set as it's drawn: a ship flying on along -z, the camera looking down -z)
    draw.dust({ x: 0, y: 0, z: 0 }, 40, null, [0, 0, -30]);
    const dust = group.getObjectByName('cargo-dust');
    const cam = new THREE.PerspectiveCamera();
    dust.onBeforeRender({ getDrawingBufferSize: (v) => v.set(1280, 800) }, null, cam);
    expect(u.uHalf.value.toArray()).toEqual([640, 400]);
    expect(u.uVel.value.z).toBeCloseTo(-30 * MOTE.streak.s, 6);
    draw.dust({ x: 0, y: 0, z: 0 }, 40);
    dust.onBeforeRender({ getDrawingBufferSize: (v) => v.set(1280, 800) }, null, cam);
    expect(u.uVel.value.length()).toBe(0);
  });
});

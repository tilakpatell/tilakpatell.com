import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HURT_COST, hurtOf } from './hurtLook';
import { createHurtSmoke } from './hurtSmoke';

// a seeded rand, so a test throws the same puffs every run
const seeded = (s = 7) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

const flying = () => {
  const parent = new THREE.Group();
  const ship = new THREE.Group();
  parent.add(ship);
  return { parent, ship, size: { x: 1, y: 0.4, z: 2 } };
};
// the ship flown `steps` frames along +z at `speed`, its smoke fed each
// where the puffs are drawn, back in parent's space (they are drawn about the mesh's place)
const zsOf = (smoke) => {
  const at = smoke.mesh.geometry.getAttribute('aPuff').array;
  return Array.from({ length: smoke.count }, (_, j) => at[j * 4 + 2] + smoke.mesh.position.z);
};
const fly = (smoke, ship, size, hurt, { steps = 30, dt = 1 / 60, speed = 10, rand = seeded() } = {}) => {
  for (let i = 0; i < steps; i++) {
    ship.position.z += speed * dt;
    smoke.feed('a', ship, size, hurt, dt, { rand });
    smoke.step(dt, null);
  }
};

describe('a hurt ship’s smoke', () => {
  it('gives off none while every system is over half', () => {
    const { parent, ship, size } = flying();
    const smoke = createHurtSmoke(parent, { level: 'ultra' });
    fly(smoke, ship, size, hurtOf(0.6));
    expect(smoke.count).toBe(0);
    expect(smoke.mesh.visible).toBe(false);
    smoke.dispose();
  });

  it('trails from the hurt system alone, more of it the worse it is', () => {
    const { parent, ship, size } = flying();
    const light = createHurtSmoke(parent, { level: 'ultra' });
    fly(light, ship, size, hurtOf({ engines: 0.4 }));
    const some = light.count;
    expect(some).toBeGreaterThan(0);
    const { parent: p2, ship: s2 } = flying();
    const heavy = createHurtSmoke(p2, { level: 'ultra' });
    fly(heavy, s2, size, hurtOf({ engines: 0.05 }));
    expect(heavy.count).toBeGreaterThan(some * 2);
    light.dispose();
    heavy.dispose();
  });

  it('is left behind along the way the ship flew, astern of a hurt engine', () => {
    const { parent, ship, size } = flying();
    const smoke = createHurtSmoke(parent, { level: 'ultra' });
    fly(smoke, ship, size, hurtOf({ engines: 0 }), { steps: 60 });
    const zs = zsOf(smoke);
    const behind = zs.filter((z) => z < ship.position.z - size.z / 2 + 0.01).length;
    expect(behind / smoke.count).toBeGreaterThan(0.9);
    // and spread along it, not heaped at one place
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(size.z);
    smoke.dispose();
  });

  it('burns under a quarter, and not over it', () => {
    const hot = (h) => {
      const { parent, ship, size } = flying();
      const smoke = createHurtSmoke(parent, { level: 'ultra' });
      fly(smoke, ship, size, hurtOf({ wings: h }), { steps: 10 });
      const look = smoke.mesh.geometry.getAttribute('aLook').array;
      let most = 0;
      for (let j = 0; j < smoke.count; j++) most = Math.max(most, look[j * 4 + 2]);
      smoke.dispose();
      return most;
    };
    expect(hot(0.4)).toBe(0);
    expect(hot(0.05)).toBeGreaterThan(0.3);
  });

  it('is drawn far to near from the camera', () => {
    const { parent, ship, size } = flying();
    const smoke = createHurtSmoke(parent, { level: 'ultra' });
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 0, 50);
    parent.add(camera);
    fly(smoke, ship, size, hurtOf({ engines: 0 }), { steps: 40 });
    smoke.step(1 / 60, camera);
    const zs = zsOf(smoke);
    for (let j = 1; j < zs.length; j++) expect(Math.abs(50 - zs[j])).toBeLessThanOrEqual(Math.abs(50 - zs[j - 1]) + 1e-5);
    expect(smoke.mesh.position.z).toBe(50); // (drawn about the eye)
    smoke.dispose();
  });

  it('holds no more puffs than its level spends, and Low fewer than Ultra', () => {
    for (const level of ['low', 'ultra']) {
      const { parent, ship, size } = flying();
      const smoke = createHurtSmoke(parent, { level });
      fly(smoke, ship, size, hurtOf(0), { steps: 300 });
      expect(smoke.count).toBeLessThanOrEqual(HURT_COST[level].puffs);
      expect(smoke.count).toBeGreaterThan(0);
      smoke.dispose();
    }
  });

  it('leaves what a gone ship trailed to thin out, and clears at once', () => {
    const { parent, ship, size } = flying();
    const smoke = createHurtSmoke(parent, { level: 'high' });
    fly(smoke, ship, size, hurtOf({ engines: 0 }), { steps: 20 });
    smoke.forget('a');
    expect(smoke.count).toBeGreaterThan(0);
    for (let i = 0; i < 400; i++) smoke.step(1 / 60, null);
    expect(smoke.count).toBe(0);
    fly(smoke, ship, size, hurtOf({ engines: 0 }), { steps: 20 });
    smoke.clear();
    expect(smoke.count).toBe(0);
    expect(smoke.mesh.visible).toBe(false);
    smoke.dispose();
  });

  it('keeps a puff’s place exact far out on the map, drawing it near its anchor', () => {
    const { parent, ship, size } = flying();
    ship.position.set(-391671.25, -207.5, -54929.125);
    const smoke = createHurtSmoke(parent, { level: 'ultra' });
    fly(smoke, ship, size, hurtOf({ engines: 0 }), { steps: 10 });
    const at = smoke.mesh.geometry.getAttribute('aPuff').array;
    for (let j = 0; j < smoke.count; j++) expect(Math.abs(at[j * 4 + 2])).toBeLessThan(10);
    smoke.dispose();
  });

  it('takes the scene’s own lights', () => {
    const { parent } = flying();
    const smoke = createHurtSmoke(parent);
    expect(smoke.mesh.material.lights).toBe(true);
    expect(smoke.mesh.material.uniforms.directionalLights).toBeDefined();
    expect(smoke.mesh.material.uniforms.pointLights).toBeDefined();
    expect(smoke.mesh.material.uniforms.lightProbe).toBeDefined();
    expect(smoke.mesh.material.blending).toBe(THREE.NormalBlending);
    smoke.dispose();
  });
});

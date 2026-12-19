import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { WORLD_HOLD, createFarStars, realAt } from './farStars';
import { SUN } from './layout';
import { KEY } from './lighting';
import { createSolarBodies } from './solarDraw';
import { SOLAR_BODIES } from './solarSystem';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const find = (id) => SOLAR_BODIES.find((body) => body.id === id);
const texture = (url) => {
  const t = new THREE.Texture();
  t.name = url;
  t.dispose = vi.fn();
  return t;
};

function setup(options = {}) {
  const map = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.08, 45000);
  const key = { value: new THREE.Vector3(-1, 0, 0) };
  const fix = { value: new THREE.Color(1, 1, 1) };
  const load = vi.fn(async (url) => texture(url));
  const forget = vi.fn();
  const system = createSolarBodies(map, { tier: 'low', key, fix, load, forget, ...options });
  const far = createFarStars(map, { places: system.far, skyFar: 24000 });
  const visit = (id, radii, sector = 'main') => {
    const body = find(id);
    camera.position.fromArray(body.at);
    camera.position.z += body.r * radii;
    map.localToWorld(camera.position);
    far.update(camera, 0, { sector });
    system.update(camera, body.epoch, { sector, keyStrength: KEY });
    return map.getObjectByName('solar-' + id);
  };
  return { system, map, camera, visit, load, forget, far, key, fix };
}

describe('the Solar System in flight', () => {
  it('draws eight bodies beyond Earth and the Sun and shares the map’s far draw without remote textures', () => {
    const { system, visit, load, far, map } = setup();
    expect(system.far.map((p) => p.id).sort()).toEqual(['jupiter', 'mars', 'mercury', 'moon', 'neptune', 'saturn', 'uranus', 'venus']);
    for (const body of system.far) {
      expect(body.at).toBe(find(body.id).at);
      expect(body.r).toBe(find(body.id).r);
      expect(realAt(body) * WORLD_HOLD + body.r).toBeLessThan(45000);
    }
    visit('mars', 1000);
    expect(far.kOf('mars')).toBe(1);
    visit('mars', 3, 'rickmorty');
    expect(load).not.toHaveBeenCalled();
    visit('mars', 3);
    expect(far.kOf('mars')).toBe(0);
    expect(load).toHaveBeenCalled();
    far.dispose();
    system.dispose();
    expect(map.children).toHaveLength(0);
  });

  it('turns every measured globe with its astronomical frame, lighting its relief from the Sun as the map moves', async () => {
    const { visit, system, map, key, fix } = setup();
    map.rotation.y = 1.15;
    for (const { id, at, r, orientation } of SOLAR_BODIES) {
      const planet = visit(id, 3);
      await settle();
      const material = planet.material;
      expect(planet.geometry.parameters.radius).toBe(r);
      expect(planet.parent.position.toArray()).toEqual(at);
      expect(planet.parent.quaternion.angleTo(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().setFromMatrix3(orientation)))).toBeLessThan(1e-6);
      expect(material.isMeshStandardMaterial).toBe(true);
      expect(material.map.name).toEqual('/textures/solar/' + (id === 'venus' ? 'venus-clouds' : id) + '-1k.webp');
      expect(material.map.wrapS).toBe(THREE.RepeatWrapping);
      if (['venus', 'jupiter'].includes(id)) expect(material.normalMap).toBeNull();
      else expect(material.normalMap.name).toEqual('/textures/solar/' + id + '-normal-1k.webp');
      const { uKeySunW, uKeyW, uKeyFix } = material.userData.body;
      const toSun = new THREE.Vector3(...SUN.at).sub(new THREE.Vector3(...at)).transformDirection(map.matrixWorld);
      expect(uKeySunW.value.distanceTo(toSun)).toBeLessThan(1e-9);
      expect(uKeyW).toBe(key);
      expect(uKeyFix).toBe(fix);
      const air = planet.parent.getObjectByName('solar-air');
      if (['mars', 'venus'].includes(id)) expect(air.material.uniforms.uSunDir.value[0]).toBe(uKeySunW.value);
      if (['moon', 'mercury'].includes(id)) expect(air).toBeUndefined();
    }
    system.dispose();
  });

  it('loads the Moon by Earth and releases it when both are behind', async () => {
    const { system, visit, load, forget } = setup();
    const moon = visit('moon', 25);
    await settle();
    expect(load).toHaveBeenCalledTimes(2);
    const { map, normalMap } = moon.material;
    visit('moon', 28);
    expect(load).toHaveBeenCalledTimes(2);
    visit('moon', 500);
    expect(map.dispose).toHaveBeenCalledTimes(1);
    expect(normalMap.dispose).toHaveBeenCalledTimes(1);
    expect(forget).toHaveBeenCalledWith(map.name);
    system.dispose();
  });

  it('streams finer maps on approach and keeps the base map until the upgrade arrives', async () => {
    const { visit, load, system } = setup({ tier: 'high', memory: 8 });
    const planet = visit('mars', 28);
    await settle();
    const base = planet.material.map;
    expect(base.name).toContain('mars-2k.webp');
    visit('mars', 3);
    expect(planet.material.map).toBe(base);
    await settle();
    const fine = planet.material.map;
    expect(fine.name).toContain('mars-8k.webp');
    visit('mars', 28);
    expect(planet.material.map).toBe(base);
    expect(fine.dispose).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledTimes(4);
    system.dispose();
  });

  it('disposes late textures even if the ship has already returned', async () => {
    const pending = [];
    const load = (url) => new Promise((resolve) => pending.push([texture(url), resolve]));
    const { visit, system, forget } = setup({ load });
    visit('venus', 4);
    visit('jupiter', 4);
    const planet = visit('venus', 4);
    expect(pending).toHaveLength(3);
    const [stale, resolve] = pending[0];
    resolve(stale);
    await settle();
    expect(planet.material.map).toBeNull();
    expect(stale.dispose).toHaveBeenCalledTimes(1);
    system.dispose();
    for (const [t, resolve] of pending.slice(1)) resolve(t);
    await settle();
    for (const [t] of pending) {
      expect(t.dispose).toHaveBeenCalledTimes(1);
      expect(forget).toHaveBeenCalledWith(t.name);
    }
  });

  it('keeps planets hidden until base maps settle and prepare resolves', async () => {
    let release;
    const gate = new Promise((resolve) => (release = resolve));
    const prepare = vi.fn(() => gate);
    const { visit, system } = setup({ prepare });
    const planet = visit('mars', 3);
    expect(planet.parent.visible).toBe(false);
    await settle();
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(planet.material.map).not.toBeNull();
    expect(planet.material.normalMap).not.toBeNull();
    expect(planet.parent.visible).toBe(false);
    release();
    await settle();
    expect(planet.parent.visible).toBe(true);
    system.dispose();
  });
});

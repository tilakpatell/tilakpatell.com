import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createEffects } from './effects';

const parts = (scene) => {
  const group = scene.children[0];
  const bolts = group.children.find((o) => o.isInstancedMesh && o.material.isMeshBasicMaterial);
  const crystals = group.children.find((o) => o.isInstancedMesh && o.material.isMeshStandardMaterial);
  const flashes = group.children.find((o) => o.isMesh && o.material.isShaderMaterial);
  const light = group.children.find((o) => o.isPointLight) ?? null;
  return { bolts, crystals, flashes, light };
};
const shot = (o = {}) => ({ x: 0, y: 5, z: 0, vx: 0, vy: 0, vz: 90, from: 'player', ...o });

describe('the fighting’s light', () => {
  it('draws a bolt a shot in flight, none for a ram, never more than its pool', () => {
    const scene = new THREE.Scene();
    const fx = createEffects(scene);
    const { bolts } = parts(scene);
    fx.bolts([shot(), shot({ ram: true }), shot({ from: 'foe' })]);
    expect(bolts.count).toBe(2);
    const c = new THREE.Color();
    bolts.getColorAt(1, c);
    expect(c.r).toBeGreaterThan(c.b); // (theirs: red-violet)
    fx.bolts(Array.from({ length: 400 }, () => shot()));
    expect(bolts.count).toBe(bolts.instanceMatrix.count);
    fx.bolts([]);
    expect(bolts.count).toBe(0);
    fx.dispose();
    expect(scene.children.length).toBe(0);
  });

  it('ages a flash to nothing and takes its slot back', () => {
    const scene = new THREE.Scene();
    const fx = createEffects(scene);
    const { flashes } = parts(scene);
    const at = flashes.geometry.attributes.aAt;
    const kind = flashes.geometry.attributes.aKind;
    fx.hit(1, 2, 3, true);
    expect([at.getX(0), at.getY(0), at.getZ(0), at.getW(0)]).toEqual([1, 2, 3, 3.5]);
    fx.update(0.1);
    expect(kind.getX(0)).toBeCloseTo(0.4, 5); // (a hit lives a quarter of a second)
    expect(kind.getW(0)).toBe(1); // (mine)
    fx.update(1);
    expect(kind.getX(0)).toBe(1);
    expect(at.getW(0)).toBe(0);
    // more than the pool holds: the oldest slots are written over, nothing grows
    for (let k = 0; k < 200; k++) fx.spark(k, 0, 0);
    expect(at.count).toBe(48);
    // (the hit took slot 0, so spark k took slot (k + 1) % 48: the last, 199, is in slot 8)
    expect(at.getX(200 % 48)).toBe(199);
  });

  it('turns the energon still lying, and puts its light out with the last of it', () => {
    const scene = new THREE.Scene();
    const fx = createEffects(scene);
    const { crystals, light } = parts(scene);
    const list = [{ x: 4, z: 6 }, { x: 9, z: 1, taken: true }, { x: -3, z: 2, kind: 'relic' }];
    fx.pickups(list, 1);
    expect(crystals.count).toBe(2);
    expect(light.intensity).toBe(60);
    expect(light.position.x).toBe(4);
    list.forEach((k) => (k.taken = true));
    fx.pickups(list, 2);
    expect(crystals.count).toBe(0);
    expect(light.intensity).toBe(0);
    const low = new THREE.Scene();
    createEffects(low, { tier: 'low' });
    expect(parts(low).light).toBe(null);
  });
});

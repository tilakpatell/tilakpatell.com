import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { DISH_FILES, DISH_LOOK, DISH_PART, DISH_SOCKET, dishPlacement, seatDish } from './deathStarDish';

const v = (a) => new THREE.Vector3(...a);
const place = (p, { position, quaternion, scale }) => v(p).applyQuaternion(new THREE.Quaternion(...quaternion)).multiplyScalar(scale).add(v(position));

describe('the dish part, seated in his dish’s socket', () => {
  const at = dishPlacement();

  it('is scaled to his bowl and faces the way his dish does', () => {
    expect(at.scale * DISH_PART.radius).toBeCloseTo(DISH_SOCKET.radius, 6);
    const axis = v(DISH_PART.axis).normalize().applyQuaternion(new THREE.Quaternion(...at.quaternion));
    expect(axis.dot(v(DISH_SOCKET.axis).normalize())).toBeCloseTo(1, 6);
  });

  it('sits its middle on his dish’s line, its front rim on his mount’s plane', () => {
    const axis = v(DISH_SOCKET.axis).normalize();
    const middle = place(DISH_PART.centre, at).sub(v(DISH_SOCKET.centre));
    // on the axis: nothing across it
    expect(middle.clone().addScaledVector(axis, -middle.dot(axis)).length()).toBeLessThan(1e-6);
    // the front rim at the plane: the middle the rim's height under it
    expect(middle.dot(axis)).toBeCloseTo(-DISH_PART.front * at.scale, 6);
  });

  it('stays inside his hull (a radius of 10) as his bowl did', () => {
    const middle = place(DISH_PART.centre, at);
    expect(middle.length()).toBeLessThan(10);
  });

  it('is his hull’s colour, painted metal, a cut of the one part on every level', () => {
    for (const k of DISH_LOOK.color) expect(k).toBeCloseTo(0.215, 2);
    expect(DISH_LOOK.metalness).toBeLessThan(0.5);
    expect(Object.keys(DISH_FILES).sort()).toEqual(['high', 'low', 'mid', 'ultra']);
    expect(new Set(Object.values(DISH_FILES)).size).toBe(4);
  });
});

describe('seatDish', () => {
  const his = () => {
    const root = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ name: 'Death_Star_Dish' });
    const bowl = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    bowl.name = 'Dish_Death_Star_Dish_0';
    const mount = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    mount.name = 'Dish_mount_Death_Star_Dish_0';
    root.add(bowl, mount);
    return { root, bowl, mount };
  };
  const part = () => {
    const scene = new THREE.Group();
    scene.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ metalness: 1, map: new THREE.Texture() })));
    return { scene };
  };

  it('lays the part in and hides his bowl, keeping his mount', async () => {
    const { root, bowl, mount } = his();
    const asked = [];
    const seat = await seatDish(root, 'ultra', async (url) => (asked.push(url), part()));
    expect(asked).toEqual([DISH_FILES.ultra]);
    expect(seat.parent).toBe(root);
    expect(bowl.visible).toBe(false);
    expect(mount.visible).toBe(true);
    const mesh = seat.getObjectByProperty('isMesh', true);
    expect(mesh.material.metalness).toBe(DISH_LOOK.metalness);
    expect(mesh.material.color.r).toBeCloseTo(DISH_LOOK.color[0], 6);
    expect(mesh.material.map).toBeNull();
    expect(mesh.castShadow && mesh.receiveShadow).toBe(true);
  });

  it('seats the level’s own cut on every level', async () => {
    for (const level of ['ultra', 'high', 'mid', 'low']) {
      const { root, bowl } = his();
      const asked = [];
      expect(await seatDish(root, level, async (url) => (asked.push(url), part())), level).not.toBeNull();
      expect(asked).toEqual([DISH_FILES[level]]);
      expect(bowl.visible).toBe(false);
    }
  });

  it('keeps his dish when the part does not come', async () => {
    const { root, bowl } = his();
    expect(await seatDish(root, 'high', () => Promise.reject(new Error('offline')))).toBeNull();
    expect(bowl.visible).toBe(true);
  });
});

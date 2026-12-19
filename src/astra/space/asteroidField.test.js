import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { ASTEROID_MINERALS, asteroidStats, createAsteroidField, fracturedRockGeometry, generateAsteroidInstances, ggxD, mulberry32, regolithShade, rotateAxisAngle } from './asteroidField.js';
import * as space from './index.js';

describe('the dice and the shading', () => {
  it('rolls the same numbers from the same seed', () => {
    const roll = (seed) => Array.from({ length: 5 }, mulberry32(seed));
    expect(roll(7)).toEqual(roll(7));
    expect(roll(7)).not.toEqual(roll(8));
    for (const v of roll(7)) expect(v >= 0 && v < 1).toBe(true);
  });

  it('shades regolith and glints as the nodes do', () => {
    expect(regolithShade(0, 1)).toBe(0);
    expect(regolithShade(1, 1)).toBe(1);
    expect(ggxD(1, 0.3)).toBeGreaterThan(ggxD(0.9, 0.3));
    expect(ggxD(1, 0.3)).toBeGreaterThan(ggxD(1, 0.8));
  });

  it('turns a point about an axis without stretching it', () => {
    const [x, y, z] = rotateAxisAngle([1, 0, 0], [0, 1, 0], Math.PI / 2);
    expect([x, y, z].map((v) => Math.round(v * 1e6) / 1e6 + 0)).toEqual([0, 0, -1]);
    expect(Math.hypot(...rotateAxisAngle([1, 2, 3], [0.6, 0.8, 0], 1.3))).toBeCloseTo(Math.sqrt(14), 10);
  });
});

describe('the rock', () => {
  it('is indexed, finite, outward and the same for the same seed, at every detail', () => {
    for (const detail of [1, 2, 3]) {
      const g = fracturedRockGeometry(3, { detail });
      expect(g.index.count).toBeGreaterThan(0);
      for (const name of ['position', 'normal', 'uv']) {
        expect(g.getAttribute(name).count).toBeGreaterThan(0);
        expect(g.getAttribute(name).array.every(Number.isFinite)).toBe(true);
      }
      const p = new THREE.Vector3();
      const n = new THREE.Vector3();
      let out = 0;
      for (let i = 0; i < g.getAttribute('position').count; i++) {
        p.fromBufferAttribute(g.getAttribute('position'), i);
        n.fromBufferAttribute(g.getAttribute('normal'), i);
        expect(n.length()).toBeCloseTo(1, 4);
        if (p.dot(n) > 0) out++;
      }
      expect(out / g.getAttribute('position').count).toBeGreaterThan(0.9);
    }
    const a = fracturedRockGeometry(5).getAttribute('position').array;
    expect(fracturedRockGeometry(5).getAttribute('position').array).toEqual(a);
    expect(fracturedRockGeometry(6).getAttribute('position').array).not.toEqual(a);
  });
});

describe('the instances', () => {
  const data = generateAsteroidInstances({ count: 3000, innerRadius: 10, outerRadius: 20, height: 2 });

  it('lays out typed arrays inside the belt, the same every time', () => {
    expect(data.matrices).toHaveLength(3000 * 16);
    expect(data.colors).toHaveLength(9000);
    expect(data.minerals).toHaveLength(9000);
    expect(data.tumble).toHaveLength(12000);
    expect(data.seeds).toHaveLength(3000);
    for (let i = 0; i < data.count; i++) {
      const [x, y, z] = data.matrices.subarray(i * 16 + 12, i * 16 + 15);
      expect(Math.hypot(x, z)).toBeGreaterThanOrEqual(9.999);
      expect(Math.hypot(x, z)).toBeLessThanOrEqual(20.001);
      expect(Math.abs(y)).toBeLessThanOrEqual(1);
      expect(Math.hypot(...data.tumble.subarray(i * 4, i * 4 + 3))).toBeCloseTo(1, 5);
      expect(data.tumble[i * 4 + 3]).toBeGreaterThan(0);
    }
    expect(generateAsteroidInstances({ count: 3000, innerRadius: 10, outerRadius: 20, height: 2 }).matrices).toEqual(data.matrices);
  });

  it('is mostly shards with a few boulders', () => {
    const radii = [...data.radii].sort((a, b) => a - b);
    expect(radii[1500]).toBeLessThan(0.35);
    expect(radii[2999]).toBeGreaterThan(0.85);
  });

  it('has four minerals with ordered ranges', () => {
    expect(Object.keys(ASTEROID_MINERALS)).toEqual(['silicate', 'carbonaceous', 'metallic', 'icy']);
    for (const m of Object.values(ASTEROID_MINERALS)) {
      expect(m.roughness[0]).toBeLessThan(m.roughness[1]);
      expect(m.metalness[0]).toBeLessThan(m.metalness[1]);
    }
  });
});

describe('the field', () => {
  it('is one instanced mesh, one draw, ticked by a uniform alone', () => {
    const field = createAsteroidField({ count: 1500 });
    expect(field.mesh).toBeInstanceOf(THREE.InstancedMesh);
    expect(field.mesh.count).toBe(1500);
    expect(field.mesh.children).toHaveLength(0);
    expect(field.drawCalls).toBe(1);
    expect(field.material.positionNode.isNode).toBe(true);
    expect(field.material.colorNode.isNode).toBe(true);
    const version = field.mesh.instanceMatrix.version;
    field.update(12.5);
    expect(field.uniforms.uTime.value).toBe(12.5);
    expect(field.mesh.instanceMatrix.version).toBe(version);
    const stats = asteroidStats(field);
    expect(stats).toMatchObject({ count: 1500, drawCalls: 1 });
    expect(stats.totalTriangles).toBe(stats.trianglesPerInstance * 1500);
    expect(stats.boundsRadius).toBeGreaterThan(30);
    field.dispose();
  });

  it('keeps the instance numbers in one buffer, to fit WebGPU’s eight', () => {
    const { geometry, mesh, dispose } = createAsteroidField({ count: 10 });
    const own = ['aTumble', 'aSeed', 'aMineral', 'aCenter'].map((n) => geometry.getAttribute(n).data);
    expect(new Set(own).size).toBe(1);
    expect(geometry.getAttribute('aCenter').getX(3)).toBeCloseTo(mesh.instanceMatrix.array[3 * 16 + 12], 5);
    dispose();
  });

  it('takes its own colours for the minerals', () => {
    const red = Object.fromEntries(Object.keys(ASTEROID_MINERALS).map((k) => [k, [0.5, 0, 0]]));
    const field = createAsteroidField({ count: 20, mineralColors: red });
    const { array } = field.mesh.instanceColor;
    for (let i = 0; i < 20; i++) expect([array[i * 3] > 0, array[i * 3 + 1]]).toEqual([true, 0]);
    field.dispose();
  });

  it('takes a baked rock without touching it', () => {
    const rock = new THREE.BoxGeometry(1, 1, 1);
    const field = createAsteroidField({ count: 4, customGeometry: rock });
    expect(field.geometry).not.toBe(rock);
    expect(rock.getAttribute('aTumble')).toBeUndefined();
    expect(asteroidStats(field).trianglesPerInstance).toBe(12);
    field.dispose();
  });
});

describe('the barrel', () => {
  it('gives all three modules', () => {
    for (const name of ['createHapkeMoon', 'createPlanetaryRing', 'createAsteroidField']) expect(typeof space[name]).toBe('function');
  });
});

import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ktx2Info } from '../../../scripts/lib/ktx2-mips.mjs';
import { bindPlates, plateSize, plateUrls, loadPlates } from './hullPlates';
import { completeRing } from './lucrehulk';

const mesh = (name, geometry = new THREE.BoxGeometry(3, 4, 6)) => new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ name }));
const maps = () => ({ colour: new THREE.Texture(), normal: new THREE.Texture(), orm: new THREE.Texture() });

describe('the galaxy’s hull plates', () => {
  it('ships one complete mip chain per map for each device budget', () => {
    expect([512, 1024, 2048, 4096, 8192].map((n) => plateSize(n))).toEqual([512, 1024, 1024, 4096, 4096]);
    expect(plateSize(16384, true)).toBe(512);
    for (const size of [512, 1024, 4096]) {
      const files = Object.values(plateUrls(size));
      expect(files).toHaveLength(3);
      for (const file of files) {
        const map = readFileSync(new URL('../../../public' + file, import.meta.url));
        expect(ktx2Info(map)).toMatchObject({ width: size, height: size, levels: Math.log2(size) + 1 });
      }
    }
  });

  it('keeps non-targets free and lets the original model draw on a missing texture', async () => {
    const fetch = vi.fn().mockRejectedValue(new Error('offline'));
    expect(await loadPlates('xwing', fetch)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    expect(await loadPlates('shuttle', fetch)).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('requests colour only for a hull that needs paint, preserving the markings channel', async () => {
    const fetch = vi.fn(async () => new THREE.Texture());
    const { colour, normal, orm } = await loadPlates('nebulon', fetch, false);
    expect(fetch).toHaveBeenCalledTimes(2);
    for (const [, options] of fetch.mock.calls) expect(options).toMatchObject({ color: false, wrap: true });
    expect(colour).toBeNull();
    expect(normal.channel).toBe(1);
    expect(orm.channel).toBe(1);
    const shuttle = await loadPlates('shuttle', fetch);
    expect(fetch.mock.calls[2][1]).toMatchObject({ color: true, wrap: true });
    expect(shuttle.colour.channel).toBe(1);
  });

  it('covers both instances of a capital material that needs only some layers', () => {
    const a = mesh('red');
    const b = a.clone();
    const original = a.geometry;
    const m = a.material;
    m.userData.plate = true;
    const normal = m.normalMap = new THREE.Texture();
    const set = maps();
    bindPlates(new THREE.Group().add(a, b), 'venator', set);
    expect(a.geometry.attributes.uv1).toBeTruthy();
    expect(b.geometry.attributes.uv1).toBeTruthy();
    expect(original.attributes.uv1).toBeUndefined();
    expect(m.normalMap).toBe(normal);
    expect(m.map).toBe(set.colour);
    expect(m.roughnessMap).toBe(set.orm);
  });

  it('closes the Lucrehulk’s missing arcs, leaving the bow and the complete kit alone', () => {
    const name = 'M_LucrehulkClass_DroidBattleShip_MainHull_01_lods';
    const ring = mesh(name, new THREE.BufferGeometry());
    const root = new THREE.Group().add(ring);
    completeRing(root);
    expect(root.children).toHaveLength(1);
    ring.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(4380 * 3), 3));
    completeRing(root);
    expect(root.children).toHaveLength(3);
    bindPlates(root, 'lucrehulk', maps());
    const ray = new THREE.Raycaster();
    const hit = (angle) => {
      const a = THREE.MathUtils.degToRad(angle);
      ray.set(new THREE.Vector3(Math.sin(a) * 1200, 500, Math.cos(a) * 1200), new THREE.Vector3(0, -1, 0));
      return ray.intersectObjects(root.children.slice(1))[0]?.point.y;
    };
    for (const a of [-148, -120, -91, 61, 90, 120, 148]) expect(hit(a)).toBeGreaterThan(165);
    for (const a of [0, 45, -75, 180]) expect(hit(a)).toBeUndefined();
  });

  it('projects every face in ship space on its own channel, keeping the cached mesh, glass and markings', () => {
    const hull = mesh('ScratchedMetal');
    const original = hull.geometry;
    original.deleteAttribute('uv');
    hull.scale.set(2, 1.5, 1);
    const cockpit = mesh('ReflectiveGlass');
    const root = new THREE.Group();
    root.add(hull, cockpit);
    const set = maps();
    bindPlates(root, 'shuttle', set);
    expect(cockpit.material.map).toBeNull();
    expect(original.attributes.uv1).toBeUndefined();
    expect(hull.geometry).not.toBe(original);
    const uv = hull.geometry.attributes.uv1;
    const a = new THREE.Vector2(), b = a.clone(), c = a.clone();
    for (let i = 0; i < uv.count; i += 3) {
      a.fromBufferAttribute(uv, i);
      b.fromBufferAttribute(uv, i + 1).sub(a);
      c.fromBufferAttribute(uv, i + 2).sub(a);
      expect(Math.abs(b.cross(c))).toBeCloseTo(1, 5);
    }
    expect(hull.material.map).toBe(set.colour);
    expect(hull.material.normalMap).toBe(set.normal);
    for (const k of ['aoMap', 'roughnessMap', 'metalnessMap']) expect(hull.material[k]).toBe(set.orm);
    const painted = mesh('Delta7_hull');
    const livery = new THREE.Texture();
    painted.material.map = livery;
    bindPlates(painted, 'delta7', set);
    expect(painted.material.map).toBe(livery);
    expect(painted.material.normalMap).toBe(set.normal);
    expect(painted.geometry.attributes.uv).toBeTruthy();
  });
});

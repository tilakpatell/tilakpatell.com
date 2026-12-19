import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ktx2Info } from '../../../scripts/lib/ktx2-mips.mjs';
import { bindPlates, plateSize, plateUrls, plateShip, loadPlates } from './hullPlates';
import { freeImperial } from './imperialFleet';
import { completeRing } from './lucrehulk';
import { dressShip, shipRow } from '../../lib/three/shipLook';
import { paintCapital } from '../../lib/three/capitalPaint';
import { createLivery } from '../universe/livery';

const mesh = (name, geometry = new THREE.BoxGeometry(3, 4, 6)) => new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ name }));
const texture = (size) => new THREE.Texture({ width: size, height: size });
const fetchMap = () => vi.fn(async (url) => texture(Number(url.match(/-(\d+)\.ktx2$/)[1])));
const compile = (m) => {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
  const shader = { vertexShader, fragmentShader, uniforms: {} };
  m.onBeforeCompile(shader);
  return shader;
};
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

  it('keeps the Destroyer’s vertex paint and releases only the projected copy on Low', async () => {
    const load = fetchMap();
    const bytes = readFileSync(new URL('../../../public/models/imperial/star-destroyer.far.glb', import.meta.url));
    const { materials } = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
    const hull = mesh(materials[0].name);
    const original = hull.geometry;
    original.setAttribute('color', original.attributes.normal.clone());
    const cached = vi.spyOn(original, 'dispose');
    const drives = mesh('Ion exhaust');
    const holder = new THREE.Group().add(hull, drives);
    await plateShip(holder, 'destroyer', { load, size: 512 });
    expect(load.mock.calls.map(([url]) => url)).toEqual(Object.values(plateUrls(512)));
    expect(hull.geometry.attributes.color.count).toBe(hull.geometry.attributes.uv3.count);
    expect(hull.material.map.image.width).toBe(512);
    expect(hull.material.normalMap.image.width).toBe(512);
    expect(hull.material.roughnessMap).toBe(hull.material.metalnessMap);
    expect(drives.material.map).toBeNull();
    const release = vi.spyOn(hull.geometry, 'dispose');
    freeImperial({ holder });
    expect(release).toHaveBeenCalledOnce();
    expect(cached).not.toHaveBeenCalled();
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
    const { colour, normal, orm } = await loadPlates('nebulon', fetch, { colour: false });
    expect(fetch).toHaveBeenCalledTimes(2);
    for (const [, options] of fetch.mock.calls) expect(options).toMatchObject({ color: false, wrap: true });
    expect(colour).toBeNull();
    expect(normal.channel).toBe(3);
    expect(orm.channel).toBe(3);
    const shuttle = await loadPlates('shuttle', fetch);
    expect(fetch.mock.calls[2][1]).toMatchObject({ color: true, wrap: true });
    expect(shuttle.colour.channel).toBe(3);
  });

  it('leaves a material the capital restore baked its own maps, even where the row’s name matches it', async () => {
    for (const [kind, name] of [['executor', 'ScratchedMetalDark'], ['nebulon', 'Rear'], ['acclamator', 'Mat_0'], ['lightcruiser', 'M_ImperialCruiser_PanelTile_01_lods'], ['coreship', 'Material']]) {
      const hull = mesh(name);
      const m = hull.material;
      const own = (m.map = texture(2048));
      m.normalMap = texture(2048);
      m.userData.capitalRestore = { ship: kind, role: 'hull', version: 1 };
      const load = fetchMap();
      await plateShip(hull, kind, { load, size: 4096 });
      expect(load, kind).not.toHaveBeenCalled();
      expect(m.map, kind).toBe(own);
      expect(hull.geometry.attributes.uv3, kind).toBeUndefined();
      expect(m.userData.plated, kind).toBeUndefined();
    }
  });

  it('preserves the Nebulon’s second paint channel, shader hooks and tint copies', async () => {
    const rear = mesh('Rear');
    const m = rear.material;
    const original = m.map = texture(1024);
    original.channel = 1;
    const uv = rear.geometry.attributes.uv.clone();
    rear.geometry.setAttribute('uv1', uv);
    m.onBeforeCompile = (shader) => { shader.uniforms.existing = { value: 7 }; };
    m.customProgramCacheKey = () => 'existing';
    const load = fetchMap();
    await plateShip(rear, 'nebulon', { load, size: 4096 });
    expect(load).toHaveBeenCalledTimes(3);
    expect(rear.geometry.attributes.uv1.getX(0)).toBe(uv.getX(0));
    expect(rear.geometry.attributes.uv3).toBeTruthy();
    expect(m.map).toBe(original);
    expect(m.map.channel).toBe(1);
    expect(shipRow(dressShip(rear)).maps).toMatchObject({ map: 1024, plateColourMap: 4096 });
    expect(m.plateColourMap.colorSpace).toBe(THREE.SRGBColorSpace);
    for (const part of [m, m.clone(), m.clone().clone()]) {
      expect(part.plateColourMap).toBe(m.plateColourMap);
      expect(part.customProgramCacheKey()).toBe('existing|hull-plates');
      const shader = compile(part);
      expect(shader.uniforms.existing.value).toBe(7);
      expect(shader.uniforms.uHullPaint.value).toBe(m.plateColourMap);
      expect(shader.vertexShader).toContain('vHullUv = uv3');
      expect(shader.fragmentShader).toContain('#include <map_fragment>');
      expect(shader.fragmentShader.match(/texture2D\( uHullPaint/g)).toHaveLength(1);
      expect(shader.fragmentShader).toContain('diffuseColor.rgb *=');
    }
  });

  it('keeps a complete MC80’s native PBR maps and composes with the fleet’s lighting hook', async () => {
    const mc = mesh('MC_80_Met');
    const m = mc.material;
    m.map = texture(1024);
    const normal = m.normalMap = texture(4096);
    const orm = m.roughnessMap = m.metalnessMap = texture(4096);
    const load = fetchMap();
    paintCapital(mc, 'moncal');
    await plateShip(mc, 'moncal', { load, size: 4096 });
    expect(load).toHaveBeenCalledTimes(1);
    expect(load.mock.calls[0][0]).toMatch(/colour-4096/);
    expect(m.normalMap).toBe(normal);
    expect(m.metalnessMap).toBe(orm);
    const light = createLivery();
    light.apply(mc, { mid: 0.5, marks: [0.5, 0.6], keep: 0 }, { clone: true });
    expect(mc.material).not.toBe(m);
    expect(mc.material.customProgramCacheKey()).toContain('|hull-plates|paint|bias');
    const shader = compile(mc.material);
    expect(shader.fragmentShader).toContain('texture2D( uHullPaint');
    expect(shader.fragmentShader).toContain('uMipBias');
    light.dispose();
  });

  it('adds one colour sample to the Delta-7 only on a 4K device and leaves existing 4K paint alone', async () => {
    for (const [size, paint, requests] of [[512, 512, 2], [1024, 512, 2], [4096, 512, 3], [4096, 4096, 2]]) {
      const hull = mesh('Delta7_hull');
      const sister = hull.clone();
      hull.material.map = texture(paint);
      const glass = mesh('ARC_cockpitGlass');
      const load = fetchMap();
      await plateShip(new THREE.Group().add(hull, sister, glass), 'delta7', { load, size });
      expect(load).toHaveBeenCalledTimes(requests);
      expect(Boolean(hull.material.plateColourMap)).toBe(requests === 3);
      expect(hull.material.normalMap.channel).toBe(3);
      expect(hull.material.normalMap.image.width).toBe(size);
      expect(glass.material.plateColourMap).toBeUndefined();
      if (requests === 3) expect(compile(hull.material).fragmentShader.match(/texture2D\( uHullPaint/g)).toHaveLength(1);
    }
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
    expect(a.geometry.attributes.uv3).toBeTruthy();
    expect(b.geometry.attributes.uv3).toBeTruthy();
    expect(original.attributes.uv3).toBeUndefined();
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
    expect(original.attributes.uv3).toBeUndefined();
    expect(hull.geometry).not.toBe(original);
    const uv = hull.geometry.attributes.uv3;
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

describe('a file with its own maps (galaxy/models.js PBR)', () => {
  const sized = (w) => Object.assign(new THREE.Texture(), { image: { width: w, height: w } });
  const ship = () => {
    const own = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'ScratchedMetal', map: sized(512), normalMap: sized(512) }));
    const fine = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'ScratchedMetalDark', map: sized(1024) }));
    const bare = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'ScratchedMetalDark' }));
    return { own, fine, bare, root: new THREE.Group().add(own, fine, bare) };
  };

  it('keeps its own colour, normal and metal-rough, and lays the plates over a small map as detail', async () => {
    const { own, root } = ship();
    const [map, normalMap] = [own.material.map, own.material.normalMap];
    const load = vi.fn(async () => new THREE.Texture());
    await plateShip(root, 'freighter', { load, size: 1024, ownMaps: true });
    expect(own.material.map).toBe(map);
    expect(own.material.normalMap).toBe(normalMap);
    expect(own.material.roughnessMap).toBeNull();
    expect(own.geometry.attributes.uv3).toBeTruthy();
    expect(own.material.plateColourMap).toBeTruthy();
    expect(own.material.plateReliefMap).toBeTruthy();
    // its program carries the relief
    expect(own.material.customProgramCacheKey()).toMatch(/hull-plates\+relief/);
    const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <uv_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>\n#include <normal_fragment_maps>' };
    own.material.onBeforeCompile(shader);
    expect(shader.fragmentShader).toMatch(/uHullRelief/);
    expect(shader.uniforms.uHullRelief.value).toBe(own.material.plateReliefMap);
  });

  it('leaves a map at 1,024 or more alone, and plates a bare hull as before', async () => {
    const { fine, bare, root } = ship();
    const map = fine.material.map;
    const load = vi.fn(async () => new THREE.Texture());
    await plateShip(root, 'freighter', { load, size: 1024, ownMaps: true });
    expect(fine.material.map).toBe(map);
    expect(fine.geometry.attributes.uv3).toBeUndefined();
    expect(fine.material.plateColourMap).toBeUndefined();
    expect(bare.geometry.attributes.uv3).toBeTruthy();
    expect(bare.material.map).toBeTruthy();
    expect(bare.material.roughnessMap).toBeTruthy();
  });

  it('loads nothing when every map is its own at 1,024 or more', async () => {
    const { fine } = ship();
    const load = vi.fn();
    await plateShip(new THREE.Group().add(fine), 'freighter', { load, size: 1024, ownMaps: true });
    expect(load).not.toHaveBeenCalled();
  });

  it('still plates the old file in place of its colour', async () => {
    const { own, root } = ship();
    const map = own.material.map;
    const load = vi.fn(async () => new THREE.Texture());
    await plateShip(root, 'freighter', { load, size: 1024 });
    expect(own.material.map).not.toBe(map);
  });
});

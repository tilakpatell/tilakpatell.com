import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { CREST, CRESTS, LUMINAIRES, MULLIONS, STAIRS } from './bridgeArch';
import { VIEWPORTS } from './bridgePlan';
import { HERO_MODELS, crestMatrices, mountBridgeHero, partMatrices } from './bridgeHero';

// a GLB's JSON, as the file holds it
const glb = (url) => {
  const b = readFileSync(new URL(`../../../public/${url}`, import.meta.url));
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
};
const bounds = (file, name) => {
  const node = file.nodes.find((n) => n.name === name);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of file.meshes[node.mesh].primitives) {
    const a = file.accessors[p.attributes.POSITION];
    a.min.forEach((v, i) => { min[i] = Math.min(min[i], v); });
    a.max.forEach((v, i) => { max[i] = Math.max(max[i], v); });
  }
  return { min, max };
};

describe('the owner’s kit and crest, as the files hold them', () => {
  const kit = glb(HERO_MODELS.kit);
  it('has the four parts by name, each the size the bridge’s plan stands it by', () => {
    const stair = bounds(kit, 'PitStair');
    // (0.64 m across, its lip at z 0, 1.12 m forward to its foot, from the pit’s floor)
    expect(stair.max[0] - stair.min[0]).toBeCloseTo(STAIRS[0].width, 3);
    expect(stair.min[2]).toBeCloseTo(STAIRS[1].foot - STAIRS[1].top, 3);
    expect(stair.min[1]).toBeCloseTo(-1.7, 3);
    for (const l of LUMINAIRES) {
      const b = bounds(kit, l.kit);
      expect(b.max[0] - b.min[0], l.id).toBeCloseTo(l.outer[0], 3);
      expect(b.max[1] - b.min[1], l.id).toBeCloseTo(l.outer[1], 3);
      // (its back on its frame’s z 0, facing +z)
      expect(b.min[2], l.id).toBeCloseTo(0, 6);
    }
    const strut = bounds(kit, 'ViewportMullion');
    expect([strut.min[1], strut.max[1]].map((v) => +v.toFixed(3))).toEqual([0.86, 3.68]);
    expect(strut.max[0]).toBeLessThanOrEqual(0.128 + 1e-6);
    expect(strut.min[2]).toBeGreaterThanOrEqual(-0.105 - 1e-6);
    expect(strut.max[2]).toBeLessThanOrEqual(0.13 + 1e-6);
  });
  it('is the crest the bridge’s bulkheads hang: 1.25 m across, facing +z, its backing on z 0', () => {
    const crest = glb(HERO_MODELS.crest);
    const all = crest.meshes.flatMap((m) => m.primitives.map((p) => crest.accessors[p.attributes.POSITION]));
    const lo = Math.min(...all.map((a) => a.min[0])), hi = Math.max(...all.map((a) => a.max[0]));
    expect(hi - lo).toBeCloseTo(CREST.diameter, 3);
    expect(Math.min(...all.map((a) => a.min[2]))).toBeCloseTo(0, 6);
  });
});

describe('where the parts stand', () => {
  it('stands a copy of each part at each of the plan’s places', () => {
    expect(partMatrices('WallLampJamb')).toHaveLength(4);
    expect(partMatrices('WallLampAft')).toHaveLength(2);
    expect(partMatrices('PitStair')).toHaveLength(2);
    expect(partMatrices('ViewportMullion')).toHaveLength(MULLIONS.length);
    expect(partMatrices('nothing')).toEqual([]);
    const [m] = partMatrices('PitStair');
    expect(new T.Vector3().setFromMatrixPosition(m).toArray()).toEqual([STAIRS[0].x, 0, STAIRS[0].top]);
    expect(crestMatrices()).toHaveLength(CRESTS.length);
  });
  it('fits each strut from the sill’s crest to the header, its middle on the frame between its bays', () => {
    partMatrices('ViewportMullion').forEach((m, i) => {
      const mu = MULLIONS[i];
      const foot = new T.Vector3(0, 0.86, 0).applyMatrix4(m), head = new T.Vector3(0, 3.68, 0).applyMatrix4(m);
      expect(foot.y).toBeCloseTo(VIEWPORTS.struts.foot, 9);
      expect(head.y).toBeCloseTo(VIEWPORTS.struts.head, 9);
      // (across its frame: the strut’s line, along(y))
      const across = (p) => (p.x - mu.at[0]) * Math.cos(mu.yaw) - (p.z - mu.at[2]) * Math.sin(mu.yaw);
      expect(across(foot)).toBeCloseTo(mu.along(foot.y), 9);
      expect(across(head)).toBeCloseTo(mu.along(head.y), 9);
    });
  });
  it('hangs each crest on its station’s bulkhead, facing into the room, a little proud', () => {
    for (const c of CRESTS) {
      // facing the room’s middle line (x 0)
      expect(Math.sign(Math.sin(c.yaw))).toBe(-Math.sign(c.at[0]));
      expect(Math.abs(c.at[0])).toBeCloseTo(9.815 - CREST.face - CREST.proud, 9);
    }
  });
});

// stand-ins for the two files: named nodes, a mesh each, a lit material on the lamps
function kitFile() {
  const scene = new T.Group();
  const gun = new T.MeshStandardMaterial({ name: 'ImperialGunmetal' });
  const lit = new T.MeshStandardMaterial({ name: 'LampCoolCore', emissive: 0xf2f9ff, emissiveIntensity: 9.5 });
  for (const name of ['PitStair', 'WallLampJamb', 'WallLampAft', 'ViewportMullion']) {
    const node = new T.Group();
    node.name = name;
    node.add(new T.Mesh(new T.BoxGeometry(), gun));
    if (name.startsWith('WallLamp')) node.add(new T.Mesh(new T.BoxGeometry(), lit));
    scene.add(node);
  }
  return { scene, lit };
}
function crestFile() {
  const scene = new T.Group();
  const steel = new T.MeshStandardMaterial({ name: 'ImperialCrestSteel' });
  for (let i = 0; i < 4; i++) {
    const g = new T.BoxGeometry(0.1, 0.1, 0.02);
    g.setAttribute('color', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
    const part = new T.Mesh(g, steel);
    part.position.x = i * 0.1;
    scene.add(part);
  }
  return { scene };
}

describe('mounting the kit and the crest', () => {
  it('draws every part as instanced fittings with its own maps, and the crest merged to a draw a material', () => {
    const scene = new T.Scene();
    const kit = kitFile();
    const hero = mountBridgeHero({ scene, kit, crest: crestFile(), anisotropy: 16 });
    expect(hero.drawn).toEqual({ lamps: true, stairs: true, mullions: true, crest: true });
    const meshes = hero.group.children;
    expect(meshes.every((m) => m.isInstancedMesh && m.userData.fitting)).toBe(true);
    const crest = meshes.filter((m) => m.name === 'bridge-crest');
    expect(crest).toHaveLength(1);
    expect(crest[0].count).toBe(CRESTS.length);
    expect(crest[0].geometry.attributes.color).toBeUndefined();
    // (the jambs' four and the aft two, two meshes each; two stairs; the struts; the crests)
    expect(hero.count()).toBe(4 * 2 + 2 * 2 + 2 + MULLIONS.length + CRESTS.length);
    // (the lit material is the bridge’s own copy, dimmed with the alarm; the cache’s is untouched)
    const lamp = meshes.find((m) => m.material.name === 'LampCoolCore').material;
    expect(lamp).not.toBe(kit.lit);
    hero.set({ white: 0.2, red: 1 });
    expect(lamp.emissive.r).toBeGreaterThan(lamp.emissive.b);
    expect(kit.lit.emissive.getHex()).toBe(0xf2f9ff);
    hero.dispose();
    expect(scene.children).not.toContain(hero.group);
  });
  it('leaves the arch to draw what a file that would not load was to give', () => {
    const hero = mountBridgeHero({ scene: new T.Scene(), kit: null, crest: null });
    expect(hero.drawn).toEqual({ lamps: false, stairs: false, mullions: false, crest: false });
    expect(hero.count()).toBe(0);
    const partial = new T.Group();
    const only = new T.Group();
    only.name = 'PitStair';
    only.add(new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial()));
    partial.add(only);
    expect(mountBridgeHero({ kit: { scene: partial } }).drawn).toEqual({ lamps: false, stairs: true, mullions: false, crest: false });
  });
});

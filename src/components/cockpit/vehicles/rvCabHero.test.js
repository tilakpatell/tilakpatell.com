import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { bake, mirrorLight, mountHero } from './rvCabHero';
import { bedAt, mesaGeometry } from './rvMesa';
import { rng } from '../kitNodes';
import { partsBin } from './rvNodesKit';

const box = (name, material, at, scale = [1, 1, 1]) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), material);
  m.name = name;
  m.position.set(...at);
  m.scale.set(...scale);
  return m;
};

describe('the finished cab, the wheel and the pine', () => {
  it('merges a file’s parts by material, in place, leaving the coach out', () => {
    const vinyl = new THREE.MeshStandardMaterial({ name: 'RV_VinylTan' });
    const chrome = new THREE.MeshStandardMaterial({ name: 'RV_Chrome' });
    const root = new THREE.Group();
    root.add(box('DashBody', vinyl, [0, 1, -1]), box('SideWallLow_1', vinyl, [1.18, 0.5, -0.3]), box('GaugeBezel_speed', chrome, [-0.6, 0.916, -0.858]), box('CoachWallL', vinyl, [-1.18, 1.02, 1.98]));
    const group = bake(root, /^Coach/);
    expect(group.children).toHaveLength(2);
    const dash = group.children.find((m) => m.material === vinyl);
    // (two boxes of 24 vertices; the coach's wall is not among them)
    expect(dash.geometry.attributes.position.count).toBe(48);
    dash.geometry.computeBoundingBox();
    expect(dash.geometry.boundingBox.max.x).toBeCloseTo(1.23);
    expect(dash.geometry.boundingBox.max.z).toBeLessThan(0);
    expect(Object.keys(dash.geometry.attributes).sort()).toEqual(['normal', 'position', 'uv']);
  });

  it('winds a mirrored part’s faces back, so its outside stays its front', () => {
    const m = new THREE.MeshStandardMaterial();
    const left = new THREE.Group();
    left.add(box('Plain', m, [0, 0, 0]));
    const right = new THREE.Group();
    right.add(box('Mirrored', m, [0, 0, 0], [-1, 1, 1]));
    const facing = (g) => {
      const geo = g.children[0].geometry;
      const p = geo.attributes.position;
      const [a, b, c] = Array.from(geo.index.array.slice(0, 3), (i) => new THREE.Vector3().fromBufferAttribute(p, i));
      const n = new THREE.Vector3().fromBufferAttribute(geo.attributes.normal, geo.index.array[0]);
      return Math.sign(new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).dot(n));
    };
    expect(facing(bake(left))).toBe(1);
    expect(facing(bake(right))).toBe(1);
  });

  it('puts each part in place of the code’s, and leaves the code’s where a file failed', () => {
    const inside = new THREE.Group();
    const spin = new THREE.Group();
    const tree = new THREE.Group();
    const code = { cab: [new THREE.Mesh()], wheel: [new THREE.Mesh()], pine: [new THREE.Mesh()] };
    const hero = { cab: new THREE.Group(), wheel: new THREE.Group(), pine: null, mirrors: [] };
    expect(mountHero(hero, { inside, spin, tree, ...code })).toBe(true);
    expect(hero.cab.parent).toBe(inside);
    expect(hero.wheel.parent).toBe(spin);
    expect(code.cab[0].visible).toBe(false);
    expect(code.wheel[0].visible).toBe(false);
    expect(code.pine[0].visible).toBe(true);
    expect(mountHero(null, { inside, spin, tree, ...code })).toBe(false);
  });

  it('gives the mirrors the place’s reflection, strong, as it changes', () => {
    const glass = new THREE.MeshStandardMaterial();
    const day = new THREE.Texture();
    const live = new THREE.Texture();
    mirrorLight([glass], day, 1);
    expect(glass.envMap).toBe(day);
    expect(glass.envMapIntensity).toBeCloseTo(1.4);
    const version = glass.version;
    mirrorLight([glass], live, 0.5);
    expect(glass.envMap).toBe(live);
    expect(glass.version).toBeGreaterThan(version);
    expect(glass.envMapIntensity).toBeCloseTo(0.7);
    mirrorLight([glass], null, 1);
    expect(glass.envMap).toBe(live);
  });
});

describe('the parts bin’s zones', () => {
  it('merges each zone apart and marks its meshes, a part given its own zone', () => {
    const bin = partsBin();
    const tan = new THREE.MeshStandardMaterial();
    bin.add(tan, new THREE.BoxGeometry(1, 1, 1));
    expect(bin.zone('keep')).toBe('cab');
    bin.add(tan, new THREE.BoxGeometry(1, 1, 1));
    bin.zone('cab');
    bin.put(tan, new THREE.BoxGeometry(1, 1, 1), undefined, 'keep');
    const meshes = bin.build(new THREE.Group());
    expect(meshes.map((m) => m.userData.zone).sort()).toEqual(['cab', 'keep']);
    expect(meshes.find((m) => m.userData.zone === 'keep').geometry.attributes.position.count).toBe(72);
  });
});

describe('a mesa', () => {
  it('lays its beds level, pale caprock over terracotta, the talus below', () => {
    expect(bedAt(1)).not.toEqual(bedAt(0.7));
    expect(bedAt(0.7)[2]).toBeLessThan(bedAt(0.9)[2]);
    const g = mesaGeometry(rng(5), { radius: 100, height: 50 });
    const p = g.attributes.position;
    const c = g.attributes.color;
    const tone = (i) => [c.getX(i), c.getY(i), c.getZ(i)];
    // (the flat cap is the caprock's colour all round; the foot on the plain the talus's)
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > 49.99) expect(tone(i)).toEqual(bedAt(1).map((v) => expect.closeTo(v, 5)));
      if (Math.hypot(p.getX(i), p.getZ(i)) > 230) expect(tone(i)).toEqual(bedAt(0).map((v) => expect.closeTo(v, 5)));
    }
    g.computeBoundingBox();
    expect(g.boundingBox.max.y).toBeCloseTo(50, 0);
    expect(g.boundingBox.min.y).toBeGreaterThanOrEqual(-3);
  });
});

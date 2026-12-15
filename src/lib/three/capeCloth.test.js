import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CAPE_LEVELS, capeMeshOf, capeOf } from './capeCloth.js';
import { skeleton } from './fixtures/gameSkeleton.js';
import { swapBody } from './walrus.js';

// A figure on the game's skeleton (fixtures/gameSkeleton.js: standing, facing
// +z) with a cape skinned as the game's are: the collar to the upper spine,
// the waist between spine and hips, everything below to the legs, each side
// to its own. The cape is a sheet down the back, its middle column's corners
// there twice (a seam). `twin` is the same mesh left as it came, for what
// the skin alone would do.
const COLS = 6;
const ROWS = 12;
function figure({ node = 'hero_01_cape_mesh', name = '' } = {}) {
  const bones = skeleton();
  const root = bones.Hips.parent;
  const list = Object.values(bones);
  const at = (n) => list.indexOf(bones[n]);
  const positions = [];
  const uvs = [];
  const skinIndex = [];
  const skinWeight = [];
  const index = [];
  const id = new Map();
  const corner = (c, r, side) => {
    const k = c === COLS / 2 ? `${c},${r},${side}` : `${c},${r}`;
    if (id.has(k)) return id.get(k);
    const x = (c / COLS - 0.5) * 0.6;
    const y = 1.5 - (r / ROWS) * 1.4;
    id.set(k, positions.length / 3);
    positions.push(x, y, -0.22);
    uvs.push(c / COLS + (side === 'r' && c === COLS / 2 ? 0.5 : 0), r / ROWS);
    const leg = x < 0 ? 'Right' : 'Left';
    if (y >= 1.25) {
      skinIndex.push(at('Spine2'), 0, 0, 0);
      skinWeight.push(1, 0, 0, 0);
    } else if (y >= 0.95) {
      const w = (y - 0.95) / 0.3;
      skinIndex.push(at('Spine2'), at('Hips'), 0, 0);
      skinWeight.push(w, 1 - w, 0, 0);
    } else if (y >= 0.55) {
      skinIndex.push(at(`${leg}UpLeg`), at('Hips'), 0, 0);
      skinWeight.push(0.8, 0.2, 0, 0);
    } else {
      skinIndex.push(at(`${leg}Leg`), 0, 0, 0);
      skinWeight.push(1, 0, 0, 0);
    }
    return id.get(k);
  };
  // (row by row, the seam's two side by side: corner (c, r) is r × (COLS + 2) + c, one more past the seam)
  for (let r = 0; r <= ROWS; r++)
    for (let c = 0; c <= COLS; c++) {
      corner(c, r, 'l');
      if (c === COLS / 2) corner(c, r, 'r');
    }
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const side = c < COLS / 2 ? 'l' : 'r';
      const a = corner(c, r, side);
      const b = corner(c + 1, r, side);
      const d = corner(c, r + 1, side);
      const e = corner(c + 1, r + 1, side);
      // (wound to face out of his back)
      index.push(a, b, d, b, e, d);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ name: 'mat_cape', side: THREE.DoubleSide });
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = name;
  mesh.castShadow = true;
  const twin = new THREE.SkinnedMesh(geometry, material);
  twin.visible = false;
  const under = new THREE.Group();
  under.name = node;
  under.add(mesh);
  root.add(under, twin);
  const holder = new THREE.Group();
  holder.add(root);
  holder.updateMatrixWorld(true);
  const bound = new THREE.Skeleton(list);
  mesh.bind(bound);
  twin.bind(bound);
  return { holder, root, bones, mesh, twin, geometry, material, corners: positions.length / 3 };
}

const UP = { up: new THREE.Vector3(0, 1, 0) };
const _v = new THREE.Vector3();
// where three's own skinning puts a corner of a mesh, in the world
const drawnAt = (mesh, v) => {
  _v.fromBufferAttribute(mesh.geometry.attributes.position, v);
  mesh.applyBoneTransform(v, _v);
  return _v.applyMatrix4(mesh.matrixWorld).clone();
};
const run = (f, cape, seconds, each = null) => {
  for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
    each?.(t + 1 / 60);
    f.holder.updateMatrixWorld(true);
    cape.step(1 / 60, UP);
  }
  f.holder.updateMatrixWorld(true);
};
// the hem's middle corner
const HEM = ROWS * (COLS + 2) + 1;
// (and the one behind his left leg)
const LEFT_HEM = ROWS * (COLS + 2) + COLS;

describe('finding the cape', () => {
  it('is the skinned mesh whose node, or its own name, or the name a swap left on it, ends in cape_mesh', () => {
    expect(capeMeshOf(figure().root)).toBeTruthy();
    const own = figure({ node: 'parts', name: 'Hero_Cape_Mesh' });
    expect(capeMeshOf(own.root)).toBe(own.mesh);
    const marked = figure({ node: 'parts' });
    expect(capeMeshOf(marked.root)).toBeNull();
    marked.mesh.userData.node = 'hero_01_cape_mesh';
    expect(capeMeshOf(marked.root)).toBe(marked.mesh);
  });
  it('is nothing on a figure with no cape: it is left as it came', () => {
    const f = figure({ node: 'hero_01_mesh' });
    expect(capeOf(f.root)).toBeNull();
    expect(f.mesh.geometry).toBe(f.geometry);
    expect(capeOf(new THREE.Group())).toBeNull();
  });
});

describe('a cape hung on its cloth', () => {
  it('stays the mesh it was: its place in the tree, its name, its material and its shadow', () => {
    const f = figure();
    const cape = capeOf(f.root, { level: 'high' });
    // (nothing is touched until it is first stepped: a figure never drawn costs nothing)
    expect(f.mesh.geometry).toBe(f.geometry);
    run(f, cape, 0.1);
    expect(cape.mesh).toBe(f.mesh);
    expect(f.mesh.parent.name).toBe('hero_01_cape_mesh');
    expect(f.mesh.material).toBe(f.material);
    expect(f.mesh.castShadow).toBe(true);
    expect(f.mesh.frustumCulled).toBe(false);
    expect(f.mesh.isSkinnedMesh).toBe(true);
    // its geometry is the cloth's own copy; the one the cache shares is as it was
    expect(f.mesh.geometry).not.toBe(f.geometry);
    expect(f.mesh.geometry.attributes.uv.array).not.toBe(f.geometry.attributes.uv.array);
    expect([...f.mesh.geometry.attributes.uv.array]).toEqual([...f.geometry.attributes.uv.array]);
    expect([...f.mesh.geometry.index.array]).toEqual([...f.geometry.index.array]);
    expect(f.geometry.attributes.position.getY(HEM)).toBeCloseTo(0.1, 6);
    // a material laid on it afterwards (the paint) is the one it wears
    const paint = new THREE.MeshPhysicalMaterial({ name: 'mat_cape' });
    f.mesh.material = paint;
    run(f, cape, 0.1);
    expect(f.mesh.material).toBe(paint);
  });
  it('welds the seam: one particle for the two corners there', () => {
    const f = figure();
    const cape = capeOf(f.root);
    run(f, cape, 0.1);
    expect(f.corners).toBe((COLS + 2) * (ROWS + 1));
    expect(cape.cloth.count).toBe((COLS + 1) * (ROWS + 1));
    for (let r = 0; r <= ROWS; r++) {
      const a = drawnAt(f.mesh, r * (COLS + 2) + COLS / 2);
      const b = drawnAt(f.mesh, r * (COLS + 2) + COLS / 2 + 1);
      expect(a.distanceTo(b)).toBeLessThan(1e-6);
    }
  });
  it('leaves a sewn corner to its own skin, on any pose, and draws every other where the cloth has it', () => {
    const f = figure();
    const cape = capeOf(f.root);
    run(f, cape, 0.5);
    // a pose: bent at the waist, turned at the chest, a leg swung out
    f.bones.Spine.rotation.x = 0.4;
    f.bones.Spine2.rotation.y = 0.5;
    f.bones.LeftUpLeg.rotation.x = -0.9;
    f.holder.position.set(0.3, 0, 0.2);
    f.holder.rotation.y = 0.7;
    run(f, cape, 0.3);
    const pins = cape.cloth.pins;
    const out = cape.cloth.drawn(new Float64Array(cape.cloth.count * 3));
    let sewn = 0;
    let free = 0;
    for (let v = 0; v < f.corners; v++) {
      const i = cape.map[v];
      const got = drawnAt(f.mesh, v);
      if (pins[i] >= 1) {
        sewn++;
        expect(got.distanceTo(drawnAt(f.twin, v))).toBeLessThan(1e-5);
        // (and its skin is its own, untouched)
        for (let c = 0; c < 4; c++) expect(f.mesh.geometry.attributes.skinWeight.getComponent(v, c)).toBeCloseTo(f.geometry.attributes.skinWeight.getComponent(v, c), 6);
      } else {
        if (pins[i] === 0) free++;
        expect(got.distanceTo(_v.set(out[i * 3], out[i * 3 + 1], out[i * 3 + 2]).multiplyScalar(cape.unit))).toBeLessThan(1e-5);
        expect(f.mesh.geometry.attributes.skinWeight.getX(v)).toBe(1);
        expect(f.mesh.skeleton.bones[f.mesh.geometry.attributes.skinIndex.getX(v)].name).toBe('Spine2');
      }
    }
    // (the collar's rows sewn, the legs' rows free)
    expect(sewn).toBeGreaterThanOrEqual((COLS + 2) * 2);
    expect(free).toBeGreaterThanOrEqual((COLS + 2) * 6);
  });
  it('no longer follows the legs: a leg swung forward takes the skin with it, and leaves the cloth hanging', () => {
    const f = figure();
    const cape = capeOf(f.root);
    run(f, cape, 1);
    f.bones.LeftUpLeg.rotation.x = -1.2;
    run(f, cape, 2);
    // (the skin alone: the hem on that side is carried out in front of him, a tent)
    expect(drawnAt(f.twin, LEFT_HEM).z).toBeGreaterThan(0.3);
    // (the cloth: behind him still, hanging from his shoulders, as long as it was)
    const hem = drawnAt(f.mesh, LEFT_HEM);
    expect(hem.z).toBeLessThan(0);
    expect(hem.y).toBeLessThan(0.3);
    expect(cape.cloth.stretch()).toBeLessThan(0.05);
  });
  it('is kept off his legs and off the floor', () => {
    const f = figure();
    const cape = capeOf(f.root);
    run(f, cape, 2);
    const out = cape.cloth.drawn(new Float64Array(cape.cloth.count * 3));
    for (let i = 0; i < cape.cloth.count; i++) {
      if (cape.cloth.pins[i] > 0) continue;
      // (the floor is under his ankles, which are as low as this skeleton goes)
      expect(out[i * 3 + 1]).toBeGreaterThan(0);
      // (and nothing is inside the trunk or between the legs: 0.1 m of the line down his middle)
      if (out[i * 3 + 1] > 0.3) expect(Math.hypot(out[i * 3], out[i * 3 + 2])).toBeGreaterThan(0.1);
    }
  });
  it('trails when he walks and hangs again when he stops', () => {
    const f = figure();
    const cape = capeOf(f.root);
    run(f, cape, 2);
    const still = drawnAt(f.mesh, HEM).z;
    run(f, cape, 1.5, () => (f.holder.position.z += 2 / 60));
    const behind = drawnAt(f.mesh, HEM).z - f.holder.position.z;
    expect(behind).toBeLessThan(still - 0.08);
    run(f, cape, 6);
    expect(Math.abs(drawnAt(f.mesh, HEM).z - f.holder.position.z - still)).toBeLessThan(0.02);
  });
  it('swings out on a turn', () => {
    const f = figure();
    const cape = capeOf(f.root);
    run(f, cape, 2);
    const reach = () => {
      const hem = drawnAt(f.mesh, HEM);
      return Math.hypot(hem.x, hem.z);
    };
    const still = reach();
    let most = 0;
    run(f, cape, 0.6, () => {
      f.holder.rotation.y += (Math.PI * 1.5) / 36;
      most = Math.max(most, reach());
    });
    expect(most).toBeGreaterThan(still + 0.05);
  });
  it('is seated again when he is somewhere else all at once, not whipped across', () => {
    const f = figure();
    const cape = capeOf(f.root);
    run(f, cape, 1);
    f.holder.position.set(60, 0, -40);
    run(f, cape, 1 / 60);
    const hem = drawnAt(f.mesh, HEM);
    expect(hem.distanceTo(new THREE.Vector3(60, 0.1, -40.22))).toBeLessThan(0.4);
    expect(cape.cloth.stretch()).toBeLessThan(0.05);
  });
  it('is the same cape at the map’s scale: simulated in metres, drawn in the map’s units', () => {
    const hemOf = (k) => {
      const f = figure();
      f.root.scale.setScalar(k);
      const cape = capeOf(f.root, { metre: k });
      run(f, cape, 1, () => (f.holder.position.z += (2 * k) / 60));
      expect(cape.unit).toBeCloseTo(k, 9);
      return drawnAt(f.mesh, HEM)
        .sub(f.holder.position)
        .divideScalar(k);
    };
    const one = hemOf(1);
    const map = hemOf(0.027);
    expect(map.distanceTo(one)).toBeLessThan(2e-3);
    // (and under a holder that is itself scaled)
    const f = figure();
    f.holder.scale.setScalar(3);
    const cape = capeOf(f.root, { metre: 1 });
    run(f, cape, 1, () => (f.holder.position.z += (2 * 3) / 60));
    expect(cape.unit).toBeCloseTo(3, 9);
    expect(drawnAt(f.mesh, HEM).sub(f.holder.position).divideScalar(3).distanceTo(one)).toBeLessThan(2e-3);
  });
  it('feels his walking and not the ground’s own going, once told when he moves', () => {
    // (what he does: stands two seconds, then walks a second and a half at 2 m a second)
    const walk = (f, cape, world = null) => {
      const stepped = (moving, seconds, each) => {
        for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
          each?.();
          // (the ground under him goes 30 m a second and turns as it goes: a planet on its way)
          if (world) {
            world.position.x += 30 / 60;
            world.rotation.y += 0.2 / 60;
          }
          (world ?? f.holder).updateMatrixWorld(true);
          cape.step(1 / 60, { ...UP, moving });
        }
      };
      stepped(false, 2);
      const still = f.holder.worldToLocal(drawnAt(f.mesh, HEM)).z;
      stepped(true, 1.5, () => (f.holder.position.z += 2 / 60));
      return { still, behind: f.holder.worldToLocal(drawnAt(f.mesh, HEM)).z, stretch: cape.cloth.stretch() };
    };
    const a = figure();
    const plain = walk(a, capeOf(a.root));
    expect(plain.behind).toBeLessThan(plain.still - 0.08);
    // on moving ground, his model a pivot's depth inside what moves him (as the galaxy's worlds hold theirs)
    const b = figure();
    const world = new THREE.Group();
    const pivot = new THREE.Group();
    world.position.set(400, 3, -90);
    b.holder.remove(b.root);
    pivot.add(b.root);
    b.holder.add(pivot);
    world.add(b.holder);
    const carried = walk(b, capeOf(b.root), world);
    expect(carried.still).toBeCloseTo(plain.still, 2);
    expect(carried.behind).toBeCloseTo(plain.behind, 2);
    expect(carried.stretch).toBeLessThan(0.05);
  });
  it('does not leap when a holder far from the origin is squashed a little, and is measured again at a new size', () => {
    const f = figure();
    f.holder.position.set(900, 0, -400);
    const cape = capeOf(f.root);
    run(f, cape, 2);
    const hem = () => f.holder.worldToLocal(drawnAt(f.mesh, HEM));
    const still = hem();
    const cloth = cape.cloth;
    // (a landing's squash: a tenth shorter and back, over a fifth of a second)
    run(f, cape, 0.2, (t) => f.holder.scale.set(1, 1 - 0.1 * Math.sin(t * Math.PI * 5), 1));
    expect(cape.unit).toBe(1);
    expect(cape.cloth).toBe(cloth);
    expect(hem().distanceTo(still)).toBeLessThan(0.15);
    f.holder.scale.setScalar(2);
    run(f, cape, 1);
    expect(cape.unit).toBeCloseTo(2, 9);
    expect(hem().distanceTo(still)).toBeLessThan(0.05);
  });
  it('makes its normals from the cloth: a unit long, and facing as the mesh’s own did', () => {
    const f = figure();
    const cape = capeOf(f.root);
    run(f, cape, 2);
    const n = f.mesh.geometry.attributes.normal;
    const was = f.geometry.attributes.normal;
    for (let v = 0; v < f.corners; v++) {
      expect(Math.hypot(n.getX(v), n.getY(v), n.getZ(v))).toBeCloseTo(1, 5);
      // (hanging straight down his back, as it was made: the same way out)
      expect(n.getX(v) * was.getX(v) + n.getY(v) * was.getY(v) + n.getZ(v) * was.getZ(v)).toBeGreaterThan(0.7);
    }
  });
  it('simulates at every level, the lower ones in longer steps and fewer passes', () => {
    for (const level of ['low', 'mid', 'high', 'ultra']) {
      const f = figure();
      const cape = capeOf(f.root, { level });
      f.bones.LeftUpLeg.rotation.x = -1.2;
      run(f, cape, 1.5);
      expect(drawnAt(f.mesh, HEM).z, level).toBeLessThan(0);
      expect(cape.cloth.stretch(), level).toBeLessThan(0.06);
    }
    expect(CAPE_LEVELS.low.step).toBeGreaterThan(CAPE_LEVELS.high.step);
    expect(CAPE_LEVELS.low.iterations).toBeLessThan(CAPE_LEVELS.ultra.iterations);
  });
});

describe('a cape through a figure’s life', () => {
  it('is hung again on the cut swapped on, and gives the old mesh back as it came', () => {
    const f = figure();
    const cape = capeOf(f.root);
    run(f, cape, 0.5);
    const own = f.mesh.geometry;
    let freed = false;
    own.addEventListener('dispose', () => (freed = true));
    const full = figure();
    full.root.remove(full.twin);
    expect(swapBody(f.root, full.root)).toContain(f.mesh);
    run(f, cape, 0.5);
    expect(cape.mesh).toBe(full.mesh);
    expect(f.mesh.geometry).toBe(f.geometry);
    expect(freed).toBe(true);
    expect(full.mesh.geometry).not.toBe(full.geometry);
    expect(full.mesh.skeleton.bones).toContain(f.bones.Spine2);
    f.bones.LeftUpLeg.rotation.x = -1.2;
    run(f, cape, 1.5);
    expect(drawnAt(full.mesh, HEM).z).toBeLessThan(0);
  });
  it('waits, costing nothing, while the cape is off the figure or out of sight', () => {
    const f = figure();
    const cape = capeOf(f.root);
    run(f, cape, 0.5);
    f.root.visible = false;
    const was = [...f.mesh.geometry.attributes.position.array];
    f.holder.position.z = 0.5;
    run(f, cape, 0.2);
    expect([...f.mesh.geometry.attributes.position.array]).toEqual(was);
    // (seen again: seated where he now is)
    f.root.visible = true;
    run(f, cape, 1 / 60);
    expect(Math.abs(drawnAt(f.mesh, HEM).z - 0.5 + 0.22)).toBeLessThan(0.3);
    f.mesh.removeFromParent();
    expect(() => run(f, cape, 1)).not.toThrow();
    expect(cape.mesh).toBeNull();
  });
  it('gives the mesh back when it is disposed', () => {
    const f = figure();
    const cape = capeOf(f.root);
    run(f, cape, 0.5);
    const own = f.mesh.geometry;
    let freed = false;
    own.addEventListener('dispose', () => (freed = true));
    cape.dispose();
    expect(f.mesh.geometry).toBe(f.geometry);
    expect(freed).toBe(true);
    expect(() => run(f, cape, 0.2)).not.toThrow();
    expect(f.mesh.geometry).toBe(f.geometry);
  });
});

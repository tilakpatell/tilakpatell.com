import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createDress, KIT_PIECES, kitUrl, MEGA, placeItem } from './insideDress';

// a model the loader hands back: one box, w × h × d metres, standing anywhere, in a material of its name
const model = (w, h, d, at = [3, 5, -2], name = '') => {
  const scene = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ name }));
  mesh.position.set(...at);
  scene.add(mesh);
  return { scene };
};
// a family's kit file: a node a piece, each one box (a node's own name, as scripts/inside-megakit.mjs writes it),
// the walls and the doorways in one material, the rest each in its own
const kit = (w, h, d, at = [3, 5, -2]) => {
  const scene = new THREE.Group();
  for (const piece of MEGA) {
    const node = model(w, h, d, at, piece === 'wall' || piece === 'doorway' ? 'trim' : piece).scene;
    node.name = piece;
    scene.add(node);
  }
  return { scene };
};
const either = (w, h, d, at) => (url) => (url.includes('/kit-') ? kit(w, h, d, at) : model(w, h, d, at));
const decompose = (m) => {
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  m.decompose(p, q, s);
  return { p, q, s };
};

describe("a station inside's kit, drawn", () => {
  it('asks for the full cut on high and ultra, the light one below: the family’s kit file, or its Meshy model', () => {
    expect(kitUrl('sw', 'wall', 'high')).toBe('/models/universe/inside/kit-sw.glb');
    expect(kitUrl('sw', 'floor', 'ultra')).toBe('/models/universe/inside/kit-sw.glb');
    expect(kitUrl('own', 'crates', 'mid')).toBe('/models/universe/inside/kit-ownlo.glb');
    expect(kitUrl('rm', 'bar', 'mid')).toBe('/models/universe/inside/rm-barlo.glb');
    expect(kitUrl('rm', 'pad', 'low')).toBe('/models/universe/inside/rm-padlo.glb');
    expect(kitUrl('rm', 'stall', 'high')).toBe('/models/universe/inside/rm-stall.glb');
    expect(KIT_PIECES).toHaveLength(14);
    expect(KIT_PIECES.filter((p) => !MEGA.has(p))).toEqual(['pad', 'stall', 'bar']);
  });

  it('stretches a wall piece to its item, its foot on the item’s', () => {
    const { p, s } = decompose(placeItem({ x: 1, y: 0, z: 2, yaw: 0, w: 3, h: 3, d: 0.4, fit: 'fill' }, [4, 2, 0.5]));
    expect([p.x, p.y, p.z]).toEqual([1, 0, 2]);
    expect(s.x).toBeCloseTo(0.75);
    expect(s.y).toBeCloseTo(1.5);
    expect(s.z).toBeCloseTo(0.8);
  });

  it('scales a prop once, to fit its box, its back to the box’s back', () => {
    // a 2 × 1 × 1 m model in a 4 × 4 box facing +z: scaled 2 (by its width), 2 m deep, so 1 m back
    const { p, s } = decompose(placeItem({ x: 0, y: 0, z: 10, yaw: 0, w: 4, h: null, d: 4, fit: 'contain' }, [2, 1, 1]));
    expect([s.x, s.y, s.z].map((v) => Number(v.toFixed(6)))).toEqual([2, 2, 2]);
    expect(p.z).toBeCloseTo(9);
    // turned to face +x, the back is toward −x
    const turned = decompose(placeItem({ x: 0, y: 0, z: 0, yaw: Math.PI / 2, w: 4, h: null, d: 4, fit: 'contain' }, [2, 1, 1]));
    expect(turned.p.x).toBeCloseTo(-1);
    expect(turned.p.z).toBeCloseTo(0);
  });

  it('draws the kit a batch a material, of the rooms shown, and the leaves; a Meshy model an instanced mesh', async () => {
    const items = [
      { piece: 'wall', room: 'a', x: 0, y: 0, z: 0, yaw: 0, w: 4, h: 3, d: 0.4, fit: 'fill' },
      { piece: 'wall', room: 'b', x: 8, y: 0, z: 0, yaw: 0, w: 4, h: 3, d: 0.4, fit: 'fill' },
      { piece: 'doorway', room: 'a', x: 4, y: 0, z: 0, yaw: 0, w: 4, h: 3.6, d: 0.5, fit: 'fill' },
      { piece: 'crates', room: 'b', x: 8, y: 0, z: 3, yaw: Math.PI, w: 2.6, h: null, d: 2.2, fit: 'contain' },
      { piece: 'bar', room: 'b', x: 8, y: 0, z: 6, yaw: 0, w: 6, h: null, d: 3, fit: 'contain' },
    ];
    const asked = [];
    const forgot = [];
    const dress = createDress(items, { family: 'rm', tier: 'mid', load: (url) => (asked.push(url), either(4, 3, 1)(url)), forget: (u) => forgot.push(u) });
    await dress.ready;
    // (the kit's pieces from its one file, asked once; the bar its own)
    expect(asked.sort()).toEqual(['/models/universe/inside/kit-rmlo.glb', '/models/universe/inside/rm-barlo.glb']);
    // (the walls' and doorways' material one batch, the crates' and the leaves' each theirs; the bar instanced)
    const batches = dress.root.children.filter((m) => m.isBatchedMesh);
    expect(batches.map((m) => m.name).sort()).toEqual(['inside-kit-crates', 'inside-kit-leaf', 'inside-kit-trim']);
    expect(dress.root.children.filter((m) => m.isInstancedMesh).map((m) => m.name)).toEqual(['inside-kit-bar']);
    const trim = dress.root.getObjectByName('inside-kit-trim');
    expect(trim.instanceCount).toBe(3);
    expect(dress.counts()).toMatchObject({ wall: 2, doorway: 1, crates: 1, bar: 1, leaf: 0 });
    expect(dress.root.getObjectByName('inside-kit-leaf').visible).toBe(false); // (no leaf placed yet)
    // (a room hidden: its instances hidden, no instance made or let go)
    dress.show(new Set(['a']));
    expect(dress.counts()).toMatchObject({ wall: 1, doorway: 1, crates: 0, bar: 0 });
    expect(dress.root.getObjectByName('inside-kit-crates').visible).toBe(false);
    expect(trim.visible).toBe(true);
    expect([0, 1, 2].map((i) => trim.getVisibleAt(i))).toEqual([true, false, true]);
    expect(trim.instanceCount).toBe(3);
    dress.show(null);
    expect(dress.counts().wall).toBe(2);
    expect(dress.root.getObjectByName('inside-kit-crates').visible).toBe(true);
    // (the second wall where its item is)
    const at = new THREE.Vector3().setFromMatrixPosition(trim.getMatrixAt(1, new THREE.Matrix4()));
    expect([at.x, at.y, at.z]).toEqual([8, 0, 0]);
    expect(dress.leaves([{ x: 3.5, y: 0, z: 0, w: 1, h: 3, d: 0.12 }, { x: 4.5, y: 0, z: 0, w: 1, h: 3, d: 0.12 }])).toBe(true);
    expect(dress.counts().leaf).toBe(2);
    expect(dress.root.getObjectByName('inside-kit-leaf').visible).toBe(true);
    expect(dress.leaves([])).toBe(true);
    expect(dress.counts().leaf).toBe(0);
    expect(dress.root.getObjectByName('inside-kit-leaf').visible).toBe(false);
    dress.dispose();
    expect(forgot.sort()).toEqual(['/models/universe/inside/kit-rmlo.glb', '/models/universe/inside/rm-barlo.glb']);
  });

  it('draws the kit one instanced mesh a part where the browser can’t batch, from its one file', async () => {
    const items = [
      { piece: 'wall', room: 'a', x: 0, y: 0, z: 0, yaw: 0, w: 4, h: 3, d: 0.4, fit: 'fill' },
      { piece: 'wall', room: 'b', x: 8, y: 0, z: 0, yaw: 0, w: 4, h: 3, d: 0.4, fit: 'fill' },
      { piece: 'doorway', room: 'a', x: 4, y: 0, z: 0, yaw: 0, w: 4, h: 3.6, d: 0.5, fit: 'fill' },
    ];
    const asked = [];
    const dress = createDress(items, { batch: false, load: (url) => (asked.push(url), kit(4, 3, 1)), forget: () => {} });
    await dress.ready;
    expect(asked).toEqual(['/models/universe/inside/kit-own.glb']);
    expect(dress.root.children.every((m) => m.isInstancedMesh)).toBe(true);
    expect(dress.root.children.map((m) => m.name).sort()).toEqual(['inside-kit-doorway', 'inside-kit-leaf', 'inside-kit-wall']);
    expect(dress.counts()).toMatchObject({ wall: 2, doorway: 1, leaf: 0 });
    dress.show(new Set(['b']));
    expect(dress.counts()).toMatchObject({ wall: 1, doorway: 0 });
    expect(dress.leaves([{ x: 3.5, y: 0, z: 0, w: 1, h: 3, d: 0.12 }])).toBe(true);
    expect(dress.counts().leaf).toBe(1);
    dress.dispose();
  });

  it('holds a batch’s parts in one shape: floats, a uv, and white where a part has no colour', async () => {
    const scene = new THREE.Group();
    const painted = new THREE.BoxGeometry(1, 1, 1);
    painted.setAttribute('color', new THREE.BufferAttribute(new Float32Array(painted.attributes.position.count * 3).fill(0.5), 3));
    const bare = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
    bare.deleteAttribute('uv');
    for (const [piece, geometry] of [['wall', painted], ['panel', bare]]) {
      const node = new THREE.Group().add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ name: 'trim' })));
      node.name = piece;
      scene.add(node);
    }
    const items = ['wall', 'panel'].map((piece) => ({ piece, room: 'a', x: 0, y: 0, z: 0, yaw: 0, w: 4, h: 3, d: 0.4, fit: 'fill' }));
    const dress = createDress(items, { load: () => ({ scene }), forget: () => {} });
    await dress.ready;
    const trim = dress.root.getObjectByName('inside-kit-trim');
    expect(trim.material.vertexColors).toBe(true);
    expect(Object.keys(trim.geometry.attributes)).toEqual(expect.arrayContaining(['position', 'normal', 'uv', 'color']));
    expect(trim.geometry.index).toBeTruthy(); // (the unindexed box given one)
    // (the bare box's colour white, after the painted box's 24 vertices)
    expect(trim.geometry.attributes.color.getX(24)).toBe(1);
    expect(trim.geometry.attributes.color.getX(0)).toBe(0.5);
    expect(dress.counts()).toMatchObject({ wall: 1, panel: 1 });
    dress.dispose();
  });

  it('stands nothing for a kit piece its file hasn’t', async () => {
    const items = [{ piece: 'wall', room: 'a', x: 0, y: 0, z: 0, yaw: 0, w: 4, h: 3, d: 0.4, fit: 'fill' }];
    const dress = createDress(items, { load: () => model(4, 3, 1), forget: () => {} });
    await dress.ready;
    expect(dress.has('wall')).toBe(false);
    dress.dispose();
  });

  it('stands nothing for a piece whose model fails, and draws the rest', async () => {
    const items = [
      { piece: 'wall', room: 'a', x: 0, y: 0, z: 0, yaw: 0, w: 4, h: 3, d: 0.4, fit: 'fill' },
      { piece: 'bar', room: 'a', x: 0, y: 0, z: 4, yaw: 0, w: 6, h: null, d: 3, fit: 'contain' },
    ];
    const dress = createDress(items, {
      load: (url) => {
        if (url.includes('bar')) throw new Error('gone');
        return Promise.resolve(either(4, 3, 1)(url));
      },
      forget: () => {},
    });
    await dress.ready;
    expect(dress.has('wall')).toBe(true);
    expect(dress.has('bar')).toBe(false);
    expect(dress.leaves([])).toBe(false); // (no doorway, so no leaf asked for)
    dress.dispose();
  });

  it('puts the model’s foot at its origin, whatever its file’s placing', async () => {
    const dress = createDress([{ piece: 'pillar', room: 'a', x: 0, y: 0, z: 0, yaw: 0, w: 1, h: 4, d: 1, fit: 'fill' }], { load: either(1, 4, 1, [7, 9, 7]), forget: () => {} });
    await dress.ready;
    const mesh = dress.root.getObjectByName('inside-kit-pillar');
    const b = mesh.getBoundingBoxAt(0, new THREE.Box3());
    expect(b.min.y).toBeCloseTo(0);
    expect((b.min.x + b.max.x) / 2).toBeCloseTo(0);
    expect((b.min.z + b.max.z) / 2).toBeCloseTo(0);
    dress.dispose();
  });

  it('lets every model it asked for go when it is done, and draws nothing that comes after', async () => {
    const forgot = [];
    let hand;
    const late = new Promise((r) => (hand = r));
    const dress = createDress([{ piece: 'wall', room: 'a', x: 0, y: 0, z: 0, yaw: 0, w: 4, h: 3, d: 0.4, fit: 'fill' }], { load: () => late, forget: (u) => forgot.push(u) });
    dress.dispose();
    hand(kit(4, 3, 1));
    await dress.ready;
    expect(dress.root.children).toHaveLength(0);
    expect(forgot).toEqual(['/models/universe/inside/kit-own.glb']);
  });
});

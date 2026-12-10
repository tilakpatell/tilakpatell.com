import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createDress, KIT_PIECES, kitUrl, placeItem } from './insideDress';

// a model the loader hands back: one box, w × h × d metres, standing anywhere
const model = (w, h, d, at = [3, 5, -2]) => {
  const scene = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial());
  mesh.position.set(...at);
  scene.add(mesh);
  return { scene };
};
const decompose = (m) => {
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  m.decompose(p, q, s);
  return { p, q, s };
};

describe("a station inside's kit, drawn", () => {
  it('asks for the full cut on high and ultra, the light one below', () => {
    expect(kitUrl('sw', 'wall', 'high')).toBe('/models/universe/inside/sw-wall.glb');
    expect(kitUrl('sw', 'wall', 'ultra')).toBe('/models/universe/inside/sw-wall.glb');
    expect(kitUrl('rm', 'bar', 'mid')).toBe('/models/universe/inside/rm-barlo.glb');
    expect(kitUrl('rm', 'bar', 'low')).toBe('/models/universe/inside/rm-barlo.glb');
    expect(KIT_PIECES).toHaveLength(12);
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

  it('draws one instanced mesh a piece, of the rooms shown, and the leaves', async () => {
    const items = [
      { piece: 'wall', room: 'a', x: 0, y: 0, z: 0, yaw: 0, w: 4, h: 3, d: 0.4, fit: 'fill' },
      { piece: 'wall', room: 'b', x: 8, y: 0, z: 0, yaw: 0, w: 4, h: 3, d: 0.4, fit: 'fill' },
      { piece: 'doorway', room: 'a', x: 4, y: 0, z: 0, yaw: 0, w: 4, h: 3.6, d: 0.5, fit: 'fill' },
      { piece: 'crates', room: 'b', x: 8, y: 0, z: 3, yaw: Math.PI, w: 2.6, h: null, d: 2.2, fit: 'contain' },
    ];
    const asked = [];
    const dress = createDress(items, { family: 'rm', tier: 'mid', load: (url) => (asked.push(url), model(4, 3, 1)), forget: () => {} });
    await dress.ready;
    expect(asked.sort()).toEqual(['crates', 'doorway', 'leaf', 'wall'].map((p) => `/models/universe/inside/rm-${p}lo.glb`));
    expect(dress.root.children).toHaveLength(4);
    expect(dress.counts()).toMatchObject({ wall: 2, doorway: 1, crates: 1, leaf: 0 });
    dress.show(new Set(['a']));
    expect(dress.counts()).toMatchObject({ wall: 1, doorway: 1, crates: 0 });
    expect(dress.root.getObjectByName('inside-kit-crates').visible).toBe(false);
    dress.show(null);
    expect(dress.counts().wall).toBe(2);
    expect(dress.leaves([{ x: 3.5, y: 0, z: 0, w: 1, h: 3, d: 0.12 }, { x: 4.5, y: 0, z: 0, w: 1, h: 3, d: 0.12 }])).toBe(true);
    expect(dress.counts().leaf).toBe(2);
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
        return Promise.resolve(model(4, 3, 1));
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
    const dress = createDress([{ piece: 'pillar', room: 'a', x: 0, y: 0, z: 0, yaw: 0, w: 1, h: 4, d: 1, fit: 'fill' }], { load: () => model(1, 4, 1, [7, 9, 7]), forget: () => {} });
    await dress.ready;
    const mesh = dress.root.getObjectByName('inside-kit-pillar');
    mesh.geometry.computeBoundingBox();
    const b = mesh.geometry.boundingBox;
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
    hand(model(4, 3, 1));
    await dress.ready;
    expect(dress.root.children).toHaveLength(0);
    expect(forgot).toEqual(['/models/universe/inside/own-wall.glb']);
  });
});

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildLayout } from '../../../lib/rooms/layout';
import { interiorOf } from './interior';
import { LOOKS, createInside } from './insideScene';
import { MEGA } from './insideDress';

// (the kit's models stand in as boxes, 2 × 1 × 0.5 m, from a loader that needs no network; `slow`, never)
// a model the loader hands back: a box, or a family's kit file, a node a piece, each a box
// (the kit's boxes in two materials, as its trim sheets are shared)
const boxModel = (url = '') => {
  const box = (name = '') => new THREE.Mesh(new THREE.BoxGeometry(2, 1, 0.5), new THREE.MeshStandardMaterial({ name }));
  const scene = new THREE.Group();
  if (!url.includes('/kit-')) return scene.add(box()), { scene };
  for (const piece of MEGA) {
    const node = new THREE.Group().add(box(piece === 'window' ? 'glass' : 'trim'));
    node.name = piece;
    scene.add(node);
  }
  return { scene };
};
const never = () => new Promise(() => {});
const make = (o = {}) =>
  createInside(buildLayout(interiorOf({ seed: 5, size: 'big', type: 'research', ...o })), { family: o.family ?? 'own', sky: o.sky ?? false, load: o.load ?? never, forget: o.forget ?? (() => {}) });
const kitMeshes = (root) => meshes(root).filter((m) => m.name.startsWith('inside-kit-'));
const meshes = (root) => {
  const out = [];
  root.traverse((o) => o.isMesh && out.push(o));
  return out;
};

describe('a station’s inside, drawn', () => {
  it('draws in a handful of meshes whatever its size', () => {
    for (const size of ['small', 'middle', 'big']) {
      const inside = make({ size });
      // floors, walls, ceilings, skirting, lamps, the field, the pad's disc and ring, the doors (the kit not in yet)
      expect(meshes(inside.root).length, size).toBe(9);
      expect(meshes(inside.lift).length).toBe(5);
      inside.dispose();
    }
  });

  it('dresses its rooms in the kit once its models are in, a batch a material and a Meshy model an instanced mesh', async () => {
    const asked = [];
    const inside = make({ load: (url) => (asked.push(url), boxModel(url)) });
    await inside.ready;
    expect(asked.every((u) => /^\/models\/universe\/inside\/(own-[a-z]+|kit-own)\.glb$/.test(u))).toBe(true);
    expect(asked.filter((u) => u.includes('/kit-'))).toHaveLength(1);
    const kit = kitMeshes(inside.root);
    // (the kit's two materials, two batches; the pad, the stalls and the bar, whichever it has, instanced)
    expect(kit.filter((m) => m.isBatchedMesh).map((m) => m.name).sort()).toEqual(['inside-kit-glass', 'inside-kit-trim']);
    const meshy = kit.filter((m) => m.isInstancedMesh).map((m) => m.name.slice('inside-kit-'.length));
    expect(meshy.length).toBeGreaterThanOrEqual(1);
    expect(meshy.every((piece) => ['pad', 'stall', 'bar'].includes(piece))).toBe(true);
    // (the floors and the ceilings tiled)
    expect(inside.dress.counts().floor).toBeGreaterThan(0);
    expect(inside.dress.counts().ceiling).toBeGreaterThan(0);
    // (every item drawn till the stream says otherwise; the pad's model in for the disc and its ring)
    expect(inside.dress.counts().wall).toBe(inside.kit.items.filter((it) => it.piece === 'wall').length);
    expect(inside.root.getObjectByName('inside-pad').visible).toBe(false);
    // (the shell's floors and ceilings under the kit's tiles, hidden; its walls behind the kit's, kept)
    expect(inside.root.getObjectByName('inside-floors').visible).toBe(false);
    expect(inside.root.getObjectByName('inside-ceilings').visible).toBe(false);
    expect(inside.root.getObjectByName('inside-walls').visible).toBe(true);
    // the leaves: the kit's once it's in, the boxes hidden
    inside.doors(null);
    expect(inside.root.getObjectByName('inside-doors').visible).toBe(false);
    expect(inside.dress.counts().leaf).toBe(inside.pieces.doors.length * 2);
    inside.dispose();
  });

  it('dresses only the rooms the plan shows from where you are', async () => {
    const inside = make({ load: boxModel });
    await inside.ready;
    const inRoom = (room) => inside.kit.items.filter((it) => it.room === room && it.piece === 'wall').length;
    inside.stream('bay', () => false); // (every door shut: the bay alone)
    expect(inside.dress.counts().wall).toBe(inRoom('bay'));
    inside.stream('lobby', () => true); // (both its doors open: the bay and the concourse too)
    expect(inside.dress.counts().wall).toBe(inRoom('bay') + inRoom('lobby') + inRoom('concourse'));
    inside.dispose();
  });

  it('stands in plain walls when the kit never comes, and the sky behind it all', () => {
    const inside = make({ sky: true });
    expect(kitMeshes(inside.root)).toHaveLength(0);
    const sky = inside.root.getObjectByName('inside-sky');
    expect(sky.material.side).toBe(THREE.BackSide);
    expect(sky.visible).toBe(false); // (till its picture is in)
    inside.dispose();
  });

  it('cuts the windows to space out of their walls', () => {
    const inside = make({ size: 'big' });
    expect(inside.kit.panes.length).toBeGreaterThan(0);
    expect(inside.solids).toBe(inside.kit.solids);
    inside.dispose();
  });

  it('wears its family’s look', () => {
    for (const family of ['own', 'rm', 'sw']) {
      const inside = make({ family });
      const walls = inside.root.getObjectByName('inside-walls');
      expect(`#${walls.material.color.getHexString()}`).toBe(LOOKS[family].wall);
      expect(walls.material.userData.grain).toBe('plaster'); // (painted panels; the deck brushed metal)
      expect(inside.root.getObjectByName('inside-floors').material.userData.grain).toBe('metal');
      inside.dispose();
    }
  });

  it('gives the walls UVs in metres, so their grain is as fine on any wall', () => {
    const inside = make();
    const g = inside.root.getObjectByName('inside-walls').geometry;
    g.computeBoundingBox();
    const uv = g.attributes.uv;
    let most = 0;
    for (let i = 0; i < uv.count; i++) most = Math.max(most, uv.getX(i), uv.getY(i));
    const size = g.boundingBox.getSize(new THREE.Vector3());
    expect(most).toBeGreaterThan(4); // (a long wall is many tiles across, not one)
    expect(most).toBeLessThanOrEqual(Math.max(size.x, size.y, size.z) / 2 + 1e-6);
    inside.dispose();
  });

  it('slides the door leaves into the wall as a door opens', () => {
    const inside = make();
    const leaves = inside.root.getObjectByName('inside-doors');
    const d = inside.pieces.doors[0];
    const at = (i) => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(leaves.instanceMatrix.array, i * 16));
    const along = (p) => (d.axis === 'x' ? p.x - d.x : p.z - d.z);
    inside.doors({ [d.id]: { open: 0 } });
    const shut = [along(at(0)), along(at(1))];
    inside.doors({ [d.id]: { open: 1 } });
    const open = [along(at(0)), along(at(1))];
    expect(shut[0]).toBeCloseTo(-d.w / 4);
    expect(shut[1]).toBeCloseTo(d.w / 4);
    expect(open[0]).toBeCloseTo(-d.w / 4 - d.w / 2);
    expect(open[1]).toBeCloseTo(d.w / 4 + d.w / 2);
    expect(leaves.count).toBe(inside.pieces.doors.length * 2);
    inside.dispose();
  });

  it('counts the lift’s lamps down, and sends one round', () => {
    const inside = make();
    const lamps = inside.lift.getObjectByName('lift-lamps');
    const shining = () => {
      const c = new THREE.Color();
      const out = [];
      for (let i = 0; i < lamps.count; i++) out.push(lamps.getColorAt(i, c).r + c.g + c.b > 1 ? 1 : 0);
      return out;
    };
    inside.liftAt(0.1, { of: 8, lit: 8, round: null });
    expect(shining()).toEqual([1, 1, 1, 1, 1, 1, 1, 1]);
    inside.liftAt(0.1, { of: 8, lit: 3, round: null });
    expect(shining()).toEqual([1, 1, 1, 0, 0, 0, 0, 0]);
    inside.liftAt(0.1, { of: 8, lit: 0, round: 5 });
    expect(shining()).toEqual([0, 0, 0, 0, 0, 1, 0, 0]);
    inside.dispose();
  });

  it('runs the shaft’s bands past the ship as it rides', () => {
    const inside = make();
    const bands = inside.lift.getObjectByName('lift-bands');
    const y0 = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(bands.instanceMatrix.array, 0)).y;
    inside.liftAt(0.1, null, 1);
    const y1 = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(bands.instanceMatrix.array, 0)).y;
    expect(y1).toBeGreaterThan(y0); // (going down, the walls go up past)
    inside.dispose();
  });

  it('frees what it made, and lets the kit’s models go', async () => {
    const forgot = [];
    const inside = make({ load: boxModel, forget: (url) => forgot.push(url) });
    await inside.ready;
    const scene = new THREE.Scene();
    scene.add(inside.root, inside.lift);
    let freed = 0;
    for (const m of meshes(inside.root)) m.geometry.addEventListener('dispose', () => freed++);
    inside.dispose();
    expect(freed).toBeGreaterThanOrEqual(8 + 3);
    expect(scene.children.length).toBe(0);
    // (each file once: the family's kit and its Meshy pad, stalls and bar)
    expect(forgot).toContain('/models/universe/inside/kit-own.glb');
    expect(forgot).toContain('/models/universe/inside/own-pad.glb');
    expect(new Set(forgot).size).toBe(forgot.length);
  });
});

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { fullSector } from '../gen/space';
import { UNIVERSE } from '../gen/seed';
import { MESH_NEAR, THING_DISC, createNearThings, drawnScale, pickNear, thingsAround } from './nearThings';
import { THING_CELLS, THING_CLEAR } from '../gen/things';
import { SECTOR } from '../../../lib/space/address.js';
import { drawables } from '../../../lib/three/gpuWork';

const sector = fullSector(UNIVERSE, 3, 0, 0);
const sectorAt = (sx, sy, sz) => (sx === 3 && sy === 0 && sz === 0 ? sector : null);
const t = sector.things;
const placeOf = (i) => [sector.origin[0] + t.at[i * 3], sector.origin[1] + t.at[i * 3 + 1], sector.origin[2] + t.at[i * 3 + 2]];

describe('the things round the camera', () => {
  it('finds by their cells exactly what a look at every one would', () => {
    const cam = placeOf(10).map((v, k) => v + [1500, -800, 2500][k]);
    const reach = 14000;
    const seen = [];
    thingsAround(sectorAt, cam, reach, (s, i) => seen.push(i));
    const want = [];
    for (let i = 0; i < t.count; i++) {
      const p = placeOf(i);
      if (Math.hypot(p[0] - cam[0], p[1] - cam[1], p[2] - cam[2]) <= reach + t.size[i]) want.push(i);
    }
    expect(seen.sort((a, b) => a - b)).toEqual(want);
    expect(want.length).toBeGreaterThan(5);
  });

  it('looks up each sector once and visits a shared corner in cell order across reloads', () => {
    const loaded = new Map();
    const lookup = vi.fn((x, y, z) => loaded.get(`${x},${y},${z}`));
    const cam = [-SECTOR / 2, -SECTOR / 2, SECTOR / 2];
    const cell = SECTOR / THING_CELLS;
    // Eight corners meet here, including negative addresses. Each has a rock
    // in its touching cell, half a cell from each of the three shared faces.
    const expected = [];
    for (let z = 0; z <= 1; z++) {
      for (let y = -1; y <= 0; y++) {
        for (let x = -1; x <= 0; x++) {
          const id = `${x},${y},${z}`;
          const local = [x, y, z].map((v, i) => (cam[i] > v * SECTOR ? THING_CELLS - 1 : 0));
          const slot = local[0] + THING_CELLS * (local[1] + THING_CELLS * local[2]);
          const at = local.map((v) => (v + 0.5) * cell - SECTOR / 2);
          loaded.set(id, { id, origin: [x, y, z].map((v) => v * SECTOR), things: { count: 1, slot: [slot], at, size: [80] } });
          expected.push(id);
        }
      }
    }
    const scan = () => {
      lookup.mockClear();
      const seen = [];
      thingsAround(lookup, cam, THING_DISC, (s, i, d) => {
        expect(i).toBe(0);
        expect(d).toBeCloseTo(Math.sqrt(3) * cell / 2, 8);
        seen.push(s.id);
      });
      expect(lookup).toHaveBeenCalledTimes(8);
      return seen;
    };
    const first = loaded.get(expected[0]);
    loaded.delete(first.id);
    expect(scan()).toEqual(expected.slice(1));
    loaded.set(first.id, first);
    expect(scan()).toEqual(expected);
  });

  it('picks those within thirty of their sizes, nearest first, as many as asked', () => {
    const i = [...t.size].findIndex((s) => s > 60);
    const at = placeOf(i);
    const cam = [at[0] + t.size[i] * 20, at[1], at[2]];
    const rows = pickNear(sectorAt, [sector], cam, { max: 4 });
    expect(rows[0].at.map(Math.round)).toEqual(at.map(Math.round));
    expect(rows[0].id).toMatch(/^E:3,0:w\d+$/);
    expect(rows.length).toBeLessThanOrEqual(4);
    for (const r of rows) expect(Math.hypot(r.at[0] - cam[0], r.at[1] - cam[1], r.at[2] - cam[2])).toBeLessThanOrEqual(r.size * MESH_NEAR);
  });
});

describe('the things drawn', () => {
  const rows = [
    { id: 'a', kind: 'rock', at: [0, 0, -500], size: 40, look: { color: '#8a8178', lit: true } },
    { id: 'b', kind: 'rock', at: [10, 0, -900], size: 70, look: { color: '#8a8178', lit: true } },
    { id: 'c', kind: 'derelict', at: [50, 0, -400], size: 90, look: { color: '#6d727c', lit: true } },
  ];

  it.each(['low', 'high'])('lights close ore and ice continuously on %s', (tier) => {
    const group = new THREE.Group();
    const near = createNearThings(group, { tier });
    near.update([rows[0], { ...rows[1], kind: 'ice' }], [0, 0, 0], 0);
    for (const kind of ['rock', 'ice']) {
      const { geometry, material } = group.getObjectByName(`things:${kind}`);
      expect(geometry.index.count / 3).toBe(1280);
      expect(geometry.attributes.position.count).toBeLessThan(geometry.index.count / 4);
      expect(material.flatShading).toBe(false);
      expect(material.vertexColors).toBe(true);
    }
    near.dispose();
  });

  it('warms the first-contact shader variants in the existing launch pass', () => {
    const group = new THREE.Group();
    const prepare = vi.fn();
    const near = createNearThings(group, { tier: 'low', prepare });
    near.warmLattice();
    const [rock, ice] = drawables([group]);
    expect([rock.name, ice.name]).toEqual(['things:rock', 'things:ice']);
    expect(rock.instanceColor).not.toBeNull();
    expect(ice.instanceColor).toBeNull();
    expect(group.children.every((m) => !m.visible && m.count === 0)).toBe(true);
    const colours = rock.instanceColor;
    near.update([rows[0], { ...rows[1], kind: 'ice' }], null, 0);
    expect(rock.count).toBe(1);
    expect(ice.count).toBe(1);
    expect(rock.instanceColor).toBe(colours);
    expect(prepare).not.toHaveBeenCalled();
    near.dispose();
  });

  it('prepares the coloured rock on first contact if the launch warm-up was skipped', () => {
    const seen = [];
    const near = createNearThings(new THREE.Group(), { prepare: (m) => seen.push(m.instanceColor) });
    near.update([rows[0]], null, 0);
    expect(seen).toHaveLength(1);
    expect(seen[0]).not.toBeNull();
    near.dispose();
  });

  it('draws a kind in one instanced mesh, nothing when there are none', () => {
    const group = new THREE.Group();
    const near = createNearThings(group, { max: 8 });
    near.update(rows, null, 0);
    const rock = group.getObjectByName('things:rock');
    expect(rock.isInstancedMesh).toBe(true);
    expect([rock.count, rock.visible]).toEqual([2, true]);
    expect(group.getObjectByName('things:derelict').count).toBe(1);
    near.update([], null, 1);
    expect(group.children.every((m) => !m.visible && m.count === 0)).toBe(true);
    near.dispose();
    expect(group.children).toHaveLength(0);
  });

  it('hands a kind with a drawer of its own its rows alone, and no mesh', () => {
    const group = new THREE.Group();
    const update = vi.fn();
    const near = createNearThings(group, { drawers: { derelict: () => ({ update, dispose: vi.fn() }) } });
    near.update(rows, null, 1_800_000_000, 2);
    expect(update).toHaveBeenCalledWith([rows[2]], null, 1_800_000_000, 2);
    expect(group.getObjectByName('things:derelict')).toBeUndefined();
  });

  it('makes a lone rock and an ice shard solid at the radius it draws them', () => {
    const group = new THREE.Group();
    const near = createNearThings(group);
    const lumps = ['rock', 'ice'].map((kind, i) => {
      const row = { id: `E:1,0:w${70 + i}`, kind, at: [i * 400, 0, -600], size: 30 + i * 15 };
      return { id: row.id, kind, at: row.at, size: row.size, look: { color: '#8a8178', lit: true }, row };
    });
    near.update(lumps, null, 0);
    const m4 = new THREE.Matrix4();
    const scale = new THREE.Vector3();
    for (const e of lumps) {
      group.getObjectByName(`things:${e.kind}`).getMatrixAt(0, m4);
      m4.decompose(new THREE.Vector3(), new THREE.Quaternion(), scale);
      const solid = near.solids().find((so) => so.id === e.id);
      // (the mesh's geometry is a unit lump: its scale is the radius it's drawn at)
      expect(scale.x, e.kind).toBeCloseTo(solid.r, 4); // (the instance matrix is stored in 32-bit floats)
      expect(solid.r, e.kind).toBe(e.size * drawnScale(e.kind));
      expect(drawnScale(e.kind)).toBe(2);
    }
    near.dispose();
  });

  it('never draws a lone rock or an ice shard past its solid: every corner of it, however it is turned', () => {
    const group = new THREE.Group();
    const near = createNearThings(group);
    const lumps = ['rock', 'ice'].map((kind, i) => {
      const row = { id: `E:1,0:w${80 + i}`, kind, at: [i * 400, 0, -600], size: 31 + i * 9 };
      return { id: row.id, kind, at: row.at, size: row.size, look: { color: '#8a8178', lit: true }, row };
    });
    // (several moments: a lone rock turns, and a lump that stood past its solid would come round to the ship)
    for (const t of [0, 400, 1300, 5000]) {
      near.update(lumps, null, t);
      const m4 = new THREE.Matrix4();
      const v = new THREE.Vector3();
      const at = new THREE.Vector3();
      for (const e of lumps) {
        const mesh = group.getObjectByName(`things:${e.kind}`);
        mesh.getMatrixAt(0, m4);
        at.setFromMatrixPosition(m4);
        const solid = near.solids().find((so) => so.id === e.id);
        const pos = mesh.geometry.attributes.position;
        let most = 0;
        for (let i = 0; i < pos.count; i++) most = Math.max(most, v.fromBufferAttribute(pos, i).applyMatrix4(m4).distanceTo(at));
        expect(most / solid.r, `${e.kind} at ${t}`).toBeLessThanOrEqual(1 + 1e-4);
      }
    }
    near.dispose();
  });

  it('finds a lone rock’s drawn surface facing a point: inside its solid, on the line to it, on the mesh', () => {
    const group = new THREE.Group();
    const near = createNearThings(group);
    const row = { id: 'E:1,0:w90', kind: 'rock', at: [100, -20, 300], size: 31 };
    near.update([{ id: row.id, kind: 'rock', at: row.at, size: row.size, look: { color: '#8a8178', lit: true }, row }], null, 777);
    const solid = near.solids().find((so) => so.id === row.id);
    for (const dir of [[0, 0, 1], [1, 0, 0], [0, -1, 0], [0.6, 0.48, -0.64]]) {
      const toward = row.at.map((v, k) => v + dir[k] * solid.r * 1.5);
      const f = near.surface(row.id, toward);
      const r = Math.hypot(...f.at.map((v, k) => v - row.at[k]));
      expect(r).toBeLessThanOrEqual(solid.r * (1 + 1e-4));
      expect(r).toBeGreaterThan(solid.r * 0.25);
      // (on the line from the middle to the point, and the way out along it)
      f.out.forEach((v, k) => expect(v).toBeCloseTo(dir[k], 3));
    }
    expect(near.surface('nothing', [0, 0, 0])).toBeNull();
    near.dispose();
  });

  it('gives a lone rock’s and a shard’s solid its drawn face: where surface() finds the mesh, every way, as it turns', () => {
    const group = new THREE.Group();
    const near = createNearThings(group);
    const lumps = ['rock', 'ice'].map((kind, i) => {
      const row = { id: `E:1,0:w${94 + i}`, kind, at: [i * 400 - 37, 12, -600], size: 31 + i * 9 };
      return { id: row.id, kind, at: row.at, size: row.size, look: { color: '#8a8178', lit: true }, row };
    });
    const dirs = [[0, 0, 1], [1, 0, 0], [0, -1, 0], [0.6, 0.48, -0.64], [-0.36, 0.48, 0.8]];
    let n = 0;
    for (const t of [0, 777, 5000]) {
      near.update(lumps, null, t);
      for (const e of lumps) {
        const solid = near.solids().find((so) => so.id === e.id);
        expect(typeof solid.face, e.kind).toBe('function');
        for (const dir of dirs) {
          const f = near.surface(e.id, e.at.map((v, k) => v + dir[k] * solid.r * 1.5));
          const drawn = Math.hypot(...f.at.map((v, k) => v - e.at[k]));
          // (the instance matrix is stored in 32-bit floats; the face is read off the same shape, unscaled)
          expect(solid.face(dir), `${e.kind} ${dir} at ${t}`).toBeCloseTo(drawn, 2);
          expect(solid.face(dir)).toBeLessThanOrEqual(solid.r);
          n++;
        }
      }
    }
    expect(n).toBe(30);
    near.dispose();
  });

  it('makes each one solid', () => {
    const near = createNearThings(new THREE.Group());
    near.update(rows, null, 0);
    expect(near.solids()).toEqual(rows.map((r) => ({ id: r.id, at: r.at, r: r.size, reach: r.size * 1.2 })));
  });
});

describe('the lattice and the mesh hand-over', () => {
  it('keeps every lattice thing one more of its sizes off a keep-out than it is built near', () => {
    expect(THING_CLEAR).toBe(MESH_NEAR + 1);
  });
});

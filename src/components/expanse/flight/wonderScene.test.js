import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { WHOLE, createWonders } from './wonderScene';
import { MODELLED, lightUrl } from './wonderModels';
import { CELL, WONDER_KINDS, seatOf, solidsOf, wondersIn, wondersOf } from '../../../lib/land/flight/wonders';
import { planetSpecOf } from '../../../lib/land/flight/planetSpec';
import { lookupOf, randomSystems } from '../../../lib/land/flight/fixtures/generated';
import { planetSpecOf as rosterSpecOf } from '../../../lib/land/flight/fixtures/expanse.js';

const rows = randomSystems(20, 3).flat();
const lookup = lookupOf(rows);
const spec = rows.map((r) => planetSpecOf(r.id, { expanse: lookup })).find((s) => !s.soft);
const FLAT = 50;
// (a rocky world's isle, body and top: vertices, position hash. The pin's job is that a giant's cloud
// leaves a rocky isle alone; renewed 2026-12-06 to the isle the house style re-made on purpose, #1731,
// whose own head 5683949 draws these same hashes)
const ROCKY_ISLE = [[714, 'd7eccf4f'], [144, '711f79f5']];
const make = (s = spec) => {
  const root = new THREE.Group();
  return { root, w: createWonders(root, { spec: s, heightAt: () => FLAT, tier: 'mid', load: null }) };
};

describe('the wonders drawn', () => {
  it('places the planet’s kinds round the ship, one instanced draw a part', () => {
    const { root, w } = make();
    w.update({ x: 0, y: 300, z: 0 }, 0.016);
    const st = w.stats();
    expect(st.kinds).toEqual(wondersOf(spec).kinds.map((k) => k.kind));
    expect(st.placed).toBeGreaterThan(10);
    const meshes = [];
    root.traverse((o) => o.isInstancedMesh && meshes.push(o));
    expect(meshes.length).toBeGreaterThanOrEqual(st.kinds.length);
    expect(meshes.reduce((n, m) => n + m.count, 0)).toBeGreaterThan(10);
    w.dispose();
    expect(root.children).toHaveLength(0);
  });

  it('draws nothing on one of the fifty', () => {
    const { root, w } = make(rosterSpecOf('hoth'));
    w.update({ x: 0, y: 300, z: 0 }, 0.016);
    expect(w.stats().placed).toBe(0);
    expect(w.hit({ x: 0, y: 0, z: 0 })).toBeNull();
    w.dispose();
    expect(root.children).toHaveLength(0);
  });

  it('says when the ship flies into something solid, and names a kind once as it comes near', () => {
    const { w } = make();
    const plan = wondersOf(spec);
    let target = null;
    for (let i = 0; i < 6 && !target; i++)
      for (let j = 0; j < 6 && !target; j++) target = wondersIn(plan, i, j).find((x) => !WONDER_KINDS[x.kind].float && solidsOf(x).length);
    expect(target).not.toBeNull();
    const c = solidsOf(target)[0];
    const base = FLAT - target.size * 0.04;
    const inside = { x: c.x, y: base + (c.y0 + c.y1) / 2, z: c.z };
    w.update(inside, 0.016);
    expect(w.hit(inside)).toBe(WONDER_KINDS[target.kind].name);
    expect(w.hit({ ...inside, y: base + c.y1 + 50 })).toBeNull();
    const named = w.spotted(inside);
    expect(typeof named).toBe('string');
    expect(w.spotted(inside)).not.toBe(named);
    w.dispose();
  });

  it('moves its cells with the ship', () => {
    const { w } = make();
    w.update({ x: 0, y: 300, z: 0 }, 0.016);
    const a = w.stats().placed;
    w.update({ x: CELL * 40, y: 300, z: CELL * 40 }, 0.016);
    expect(w.stats().placed).toBeGreaterThan(0);
    expect(typeof a).toBe('number');
    w.dispose();
  });

  it('puts a kind’s model in place of its shape once it loads, one draw on the shape’s footprint, tinted', async () => {
    const plan = wondersOf(spec);
    const kind = plan.kinds.map((k) => k.kind).find((k) => MODELLED.includes(k));
    if (!kind) return;
    const scene = new THREE.Group();
    const map = new THREE.Texture();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(4, 2, 1).translate(10, 5, 0), new THREE.MeshStandardMaterial({ map })));
    const asked = [];
    const adopted = [];
    const root = new THREE.Group();
    const w = createWonders(root, { spec, heightAt: () => FLAT, tier: 'mid', load: (url) => (asked.push(url), Promise.resolve({ scene })), adopt: (m) => adopted.push(m) });
    w.update({ x: 0, y: 300, z: 0 }, 0.016);
    await new Promise((r) => setTimeout(r, 0));
    expect(asked).toContain(`/models/flight/wonders/${kind}.glb`);
    expect(asked).toContain(lightUrl(kind));
    const meshes = [];
    root.traverse((o) => o.isInstancedMesh && o.name.startsWith(`wonder-${kind}-`) && meshes.push(o));
    expect(meshes.map((m) => m.name)).toEqual([`wonder-${kind}-model`, `wonder-${kind}-light`]);
    const [m] = meshes;
    expect(m.material.map).toBe(map);
    expect(adopted).toContain(m.material);
    m.geometry.computeBoundingBox();
    expect(m.geometry.boundingBox.min.y).toBeCloseTo(0, 3);
    expect(m.count + meshes[1].count).toBeGreaterThan(0);
    expect(adopted).toContain(meshes[1].material);
    expect(meshes[1].material.vertexColors).toBe(true);
    // (a load that fails keeps the shape)
    const failed = createWonders(new THREE.Group(), { spec, heightAt: () => FLAT, tier: 'mid', load: () => Promise.reject(new Error('404')) });
    await new Promise((r) => setTimeout(r, 0));
    w.dispose();
    failed.dispose();
  });

  it('draws the light copy near and far on the low tier, never the code-built shape', async () => {
    const plan = wondersOf(spec);
    const kind = plan.kinds.map((k) => k.kind).find((k) => MODELLED.includes(k));
    if (!kind) return;
    const scene = new THREE.Group();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(4, 2, 1), new THREE.MeshStandardMaterial()));
    const asked = [];
    const root = new THREE.Group();
    const low = createWonders(root, { spec, heightAt: () => FLAT, tier: 'low', load: (url) => (asked.push(url), Promise.resolve({ scene })) });
    low.update({ x: 0, y: 300, z: 0 }, 0.016);
    await new Promise((r) => setTimeout(r, 0));
    expect(asked).toContain(lightUrl(kind));
    expect(asked).not.toContain(`/models/flight/wonders/${kind}.glb`);
    const names = [];
    root.traverse((o) => o.isInstancedMesh && o.name.startsWith(`wonder-${kind}-`) && names.push(o.name));
    expect(names).toEqual([`wonder-${kind}-light`]);
    low.update({ x: 1, y: 300, z: 0 }, 0.016);
    let drawn = 0;
    root.traverse((o) => o.name === `wonder-${kind}-light` && (drawn = o.count));
    expect(drawn).toBeGreaterThan(0);
    low.dispose();
  });
});

describe('a model whole near the ship, its light copy past', () => {
  const model = () => {
    const scene = new THREE.Group();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(4, 2, 1), new THREE.MeshStandardMaterial()));
    return { scene };
  };
  const setUp = (load) => {
    const plan = wondersOf(spec);
    const kind = plan.kinds.map((k) => k.kind).find((k) => MODELLED.includes(k) && !WONDER_KINDS[k].float) ?? plan.kinds.map((k) => k.kind).find((k) => MODELLED.includes(k));
    const root = new THREE.Group();
    const w = createWonders(root, { spec, heightAt: () => FLAT, tier: 'mid', load });
    const byName = () => {
      const out = {};
      root.traverse((o) => o.isInstancedMesh && o.name.startsWith(`wonder-${kind}-`) && (out[o.name.slice(`wonder-${kind}-`.length)] = o));
      return out;
    };
    return { kind, w, byName };
  };
  const sea = spec.water ? spec.water.level : -Infinity;
  // (a kind's wonders in the cells within `r` of the ship's, and how many of them stand within WHOLE of it)
  const counts = (kind, ship, r) => {
    const [ci, cj] = [Math.floor(ship.x / CELL), Math.floor(ship.z / CELL)];
    let [all, near] = [0, 0];
    for (let i = ci - r; i <= ci + r; i++)
      for (let j = cj - r; j <= cj + r; j++)
        for (const x of wondersIn(wondersOf(spec), i, j))
          if (x.kind === kind && seatOf(x, () => FLAT, sea) != null) {
            all++;
            if (Math.hypot(x.x - ship.x, x.z - ship.z) < WHOLE + x.size) near++;
          }
    return { all, near };
  };

  it('splits a kind between its two draws by how near the ship each is, and moves the line with it', async () => {
    const { kind, w, byName } = setUp(() => Promise.resolve(model()));
    expect(kind).toBeTruthy();
    await new Promise((r) => setTimeout(r, 0));
    let nears = 0;
    for (const ship of [{ x: 0, y: 300, z: 0 }, { x: CELL * 7.5, y: 300, z: -CELL * 3.2 }, { x: CELL * 7.5 + 600, y: 300, z: -CELL * 3.2 + 300 }]) {
      w.update(ship, 0.016);
      const m = byName();
      const want = counts(kind, ship, 4);
      expect(Object.keys(m).sort()).toEqual(['light', 'model']);
      expect(m.model.count).toBe(want.near);
      expect(m.model.count + m.light.count).toBe(want.all);
      expect(m.light.count).toBeGreaterThan(m.model.count);
      nears += want.near;
    }
    expect(nears).toBeGreaterThan(0);
    // (a step shorter than the refill leaves the line where it was)
    const before = byName().model.count;
    w.update({ x: CELL * 7.5 + 650, y: 300, z: -CELL * 3.2 + 300 }, 0.016);
    expect(byName().model.count).toBe(before);
    w.dispose();
  });

  it('keeps the shape past the near ones when the light copy doesn’t come', async () => {
    const { kind, w, byName } = setUp((url) => (url.endsWith('.lod1.glb') ? Promise.reject(new Error('404')) : Promise.resolve(model())));
    expect(kind).toBeTruthy();
    await new Promise((r) => setTimeout(r, 0));
    const ship = { x: 0, y: 300, z: 0 };
    w.update(ship, 0.016);
    const m = byName();
    const want = counts(kind, ship, 4);
    expect(m.light).toBeUndefined();
    expect(m.model.count).toBe(want.near);
    const shapes = Object.entries(m).filter(([k]) => k !== 'model');
    expect(shapes.length).toBeGreaterThan(0);
    for (const [, mesh] of shapes) expect(mesh.count).toBe(want.all - want.near);
    w.dispose();
  });
});

describe('a giant’s isles, cloud', () => {
  const soft = rows.map((r) => planetSpecOf(r.id, { expanse: lookup })).find((s) => s.soft && wondersOf(s)?.kinds.some((k) => k.kind === 'isle'));
  const isleMeshes = (s) => {
    const { root, w } = make(s);
    w.update({ x: 0, y: 300, z: 0 }, 0.016);
    const meshes = [];
    root.traverse((o) => o.isInstancedMesh && o.name.startsWith('wonder-isle') && meshes.push(o));
    return { w, meshes };
  };
  // (position hash of a geometry: what a rocky world's isle is drawn from)
  const hashOf = (g) => {
    let h = 2166136261;
    for (const v of g.attributes.position.array) h = Math.imul(h ^ Math.round(v * 1e5), 16777619) >>> 0;
    return [g.attributes.position.count, h.toString(16)];
  };

  it('draws a giant’s isles as one heap of cloud, smooth, in 160 triangles', () => {
    expect(soft).toBeTruthy();
    const { w, meshes } = isleMeshes(soft);
    expect(meshes.map((m) => m.name)).toEqual(['wonder-isle-cloud']);
    const g = meshes[0].geometry;
    expect(g.attributes.position.count / 3).toBe(160);
    expect(g.attributes.color.count).toBe(g.attributes.position.count);
    expect(meshes[0].material.vertexColors).toBe(true);
    expect(meshes[0].material.flatShading).toBe(false);
    w.dispose();
  });

  it('keeps a giant’s isles cloud when the models load: the isle’s model is rock', async () => {
    const asked = [];
    const root = new THREE.Group();
    const scene = new THREE.Group();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()));
    const w = createWonders(root, { spec: soft, heightAt: () => FLAT, tier: 'mid', load: (url) => (asked.push(url), Promise.resolve({ scene })) });
    w.update({ x: 0, y: 300, z: 0 }, 0.016);
    await new Promise((r) => setTimeout(r, 0));
    expect(asked).not.toContain('/models/flight/wonders/isle.glb');
    const meshes = [];
    root.traverse((o) => o.isInstancedMesh && o.name.startsWith('wonder-isle') && meshes.push(o));
    expect(meshes.map((m) => m.name)).toEqual(['wonder-isle-cloud']);
    w.dispose();
  });

  it('flies a giant’s cloud through, and names it a cloud', () => {
    const { w } = isleMeshes(soft);
    const plan = wondersOf(soft);
    let isle = null;
    for (let i = 0; i < 8 && !isle; i++) for (let j = 0; j < 8 && !isle; j++) isle = wondersIn(plan, i, j).find((x) => x.kind === 'isle');
    expect(isle).not.toBeNull();
    const c = solidsOf(isle)[0];
    const base = FLAT - isle.size * 0.04;
    const at = { x: c.x, y: base + (c.y0 + c.y1) / 2, z: c.z };
    w.update(at, 0);
    expect(w.hit(at)).toBeNull();
    const names = [];
    for (let k = 0; k < 6; k++) names.push(w.spotted({ x: isle.x, y: base + isle.lift, z: isle.z }));
    expect(names).toContain('A cloud heap');
    expect(names).not.toContain(WONDER_KINDS.isle.name);
    w.dispose();
  });

  it('keeps a rocky world’s isle as it was: its body and its top', () => {
    const rocky = rows.map((r) => planetSpecOf(r.id, { expanse: lookup })).find((s) => !s.soft && wondersOf(s)?.kinds.some((k) => k.kind === 'isle'));
    expect(rocky).toBeTruthy();
    const { w, meshes } = isleMeshes(rocky);
    expect(meshes.map((m) => m.name)).toEqual(['wonder-isle-body', 'wonder-isle-top']);
    expect(meshes.map((m) => hashOf(m.geometry))).toEqual(ROCKY_ISLE);
    w.dispose();
  });
});

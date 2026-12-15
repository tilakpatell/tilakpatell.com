import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { TILE, WRECKS, buildWreck, wreckMesh, wreckParts } from './wrecks';
import { dreadnought } from './places/shipWrecks';
import { HullMaterial } from '../../lib/three/hull/materials';
import { HULK, createGiantDrawer } from './things/gargantuans';

// the middle ratio of UV run to length along each triangle's first edge: a repeat every 1 / it of length
function uvPerLength({ position: p, uv }) {
  const r = [];
  for (let t = 0; t < p.length / 9; t++) {
    const [a, b] = [t * 3, t * 3 + 1];
    const len = Math.hypot(p[b * 3] - p[a * 3], p[b * 3 + 1] - p[a * 3 + 1], p[b * 3 + 2] - p[a * 3 + 2]);
    if (len > 1e-4) r.push(Math.hypot(uv[b * 2] - uv[a * 2], uv[b * 2 + 1] - uv[a * 2 + 1]) / len);
  }
  r.sort((x, y) => x - y);
  return r[r.length >> 1];
}

describe('the wreck field’s dead hulls', () => {
  it('builds three wrecks about a unit long, plated in patches, dark inside, lighter at each detail down', () => {
    expect(WRECKS).toHaveLength(3);
    for (let i = 0; i < WRECKS.length; i++) {
      const whole = buildWreck(i);
      const light = buildWreck(i, { detail: 0.45 });
      expect(light.triangles, i).toBeLessThan(whole.triangles);
      const xs = Object.values(whole.slots).flatMap((s) => Array.from({ length: s.position.length / 3 }, (_, k) => s.position[k * 3]));
      const span = Math.max(...xs) - Math.min(...xs);
      expect(span, i).toBeGreaterThan(0.7);
      expect(span, i).toBeLessThan(1.4);
      expect(Object.keys(whole.slots), i).toEqual(expect.arrayContaining(['dark', 'plating']));
    }
    // (the same wreck every time: its plates gone in the same places)
    expect(Array.from(buildWreck(0).slots.plating.position.slice(0, 30))).toEqual(Array.from(buildWreck(0).slots.plating.position.slice(0, 30)));
  });

  it('is a ship one can name: a prow, a bridge with its windows, engines or guns, decks showing where it broke', () => {
    for (let i = 0; i < WRECKS.length; i++) {
      const { slots } = buildWreck(i);
      // (its windows: panes and lit glass; its scorch and frames: dark; decks and slabs: worn)
      expect(Object.keys(slots), i).toEqual(expect.arrayContaining(['plating', 'worn', 'dark', 'glow', 'pane']));
      // (the plating repeats along it at a TILE of the plan: several times down a hull, not once in thirty hulls)
      // (UV run against length along a triangle's first edge, the middle of them: 64 / TILE a wreck's length)
      expect(uvPerLength(slots.plating), i).toBeCloseTo(64 / TILE, 1);
    }
  });

  it('is a mesh a material a wreck, the materials shared by the three and wearing the hull’s maps once they come', async () => {
    const load = vi.fn(async () => new THREE.Texture());
    const kit = wreckParts({ level: 'mid', load });
    expect(kit.wrecks).toHaveLength(3);
    const mats = new Set(kit.wrecks.flat().map((p) => p.material));
    expect(mats.size).toBeLessThanOrEqual(7); // (a slot each, not one a wreck)
    for (const p of kit.wrecks.flat()) expect(p.geometry.attributes.uv.count).toBe(p.geometry.attributes.position.count);
    await new Promise((r) => setTimeout(r, 0));
    const plating = kit.wrecks[0].find((p) => p.material.name === 'hull-plating').material;
    expect(plating.map?.isTexture).toBe(true);
    expect(load).toHaveBeenCalledWith('/textures/space/hull/plating-color-2k.ktx2', expect.anything());
    let gone = 0;
    for (const p of kit.wrecks.flat()) p.geometry.addEventListener('dispose', () => gone++);
    kit.dispose();
    expect(gone).toBe(kit.wrecks.flat().length);
  });
});

// every point of a group's meshes in the group's parent's frame
function points(group) {
  group.updateMatrixWorld(true);
  const out = [];
  const v = new THREE.Vector3();
  group.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position;
    for (let k = 0; k < p.count; k++) out.push(v.fromBufferAttribute(p, k).applyMatrix4(o.matrixWorld).toArray());
  });
  return out;
}

describe('one dead ship on its own', () => {
  const load = async () => new THREE.Texture();

  it('is drawn `scale` long a plan unit, its plating a repeat every `repeat` world units however big', () => {
    for (const scale of [1, 40]) {
      const one = wreckMesh(dreadnought, { scale, repeat: 4, load });
      const plating = one.group.children.find((m) => m.name === 'wreck:plating');
      const { position, uv } = plating.geometry.attributes;
      // (UV run against the plan's length: a world repeat of 4 is scale / 4 repeats a plan unit)
      expect(uvPerLength({ position: position.array, uv: uv.array })).toBeCloseTo(scale / 4, 1);
      expect(one.group.scale.x).toBe(scale);
      one.dispose();
    }
  });

  it('wears the hull’s weathered materials, its own, and with `dead` nothing that gives light', () => {
    const lit = wreckMesh(dreadnought, { load });
    const dead = wreckMesh(dreadnought, { dead: true, load });
    const slots = (w) => w.group.children.map((m) => m.name.split(':')[1]);
    expect(slots(lit)).toEqual(expect.arrayContaining(['plating', 'worn', 'dark', 'glow']));
    expect(slots(dead)).toEqual(expect.arrayContaining(['plating', 'worn', 'dark', 'pane']));
    for (const s of ['room', 'glow', 'blink']) expect(slots(dead)).not.toContain(s);
    for (const m of dead.group.children) if (/plating|worn|dark|rust/.test(m.name)) expect(m.material).toBeInstanceOf(HullMaterial);
    expect(new Set(dead.materials).size).toBe(dead.group.children.length);
    let gone = 0;
    for (const m of dead.group.children) m.geometry.addEventListener('dispose', () => gone++);
    dead.dispose();
    lit.dispose();
    expect(gone).toBe(slots(dead).length);
  });
});

describe('a giant’s hulk', () => {
  it('is a capital ship about its plan’s length, slim enough to lie in the capsule its solid is', () => {
    const one = wreckMesh(dreadnought, { scale: 1, dead: true, load: async () => new THREE.Texture() });
    const ps = points(one.group);
    const xs = ps.map((p) => p[0]);
    const len = Math.max(...xs) - Math.min(...xs);
    expect(len).toBeGreaterThan(HULK.length * 0.92);
    expect(len).toBeLessThan(HULK.length * 1.04);
    // (gen's gargantuanKeeps: balls of 0.14 of its size, its half-length, along the axis; the far image's 0.16)
    const half = HULK.length / 2;
    const mid = (Math.max(...xs) + Math.min(...xs)) / 2;
    const out = ps.filter((p) => Math.hypot(p[1], p[2]) > 0.16 * half || Math.abs(p[0] - mid) > half * 1.02);
    expect(out.length / ps.length).toBeLessThan(0.005); // (a mast's tip, a turret's barrel: not a hull)
    one.dispose();
  });

  it('is drawn along the giant’s axis at its size, in the kit’s materials, faded in with the rest', () => {
    const group = new THREE.Group();
    const drawer = createGiantDrawer('hulk', group, { budget: () => ({ gargantuan: 'low' }) });
    const row = { id: 'E:1,0,0:g', kind: 'hulk', at: [0, 0, 0], size: 1500, body: 180, axis: [0, 0, 1], light: [1, 0, 0], colors: ['#666666', '#ff8800'], seed: 7 };
    drawer.update([{ id: row.id, d: 20000, row, share: 1 }], null, 0);
    const built = group.children[0];
    const meshes = [];
    built.traverse((o) => o.isMesh && meshes.push(o));
    expect(meshes.length).toBeGreaterThan(3);
    for (const m of meshes) {
      if (/plating|worn|dark/.test(m.name)) expect(m.material).toBeInstanceOf(HullMaterial);
      expect(m.material.transparent).toBe(true);
    }
    expect(meshes.map((m) => m.name)).toEqual(expect.arrayContaining(['wreck:plating', 'wreck:dark']));
    const zs = points(built).map((p) => p[2]);
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(row.size * 1.8);
    expect(Math.max(...zs) - Math.min(...zs)).toBeLessThan(row.size * 2.1);
    drawer.dispose();
  });
});

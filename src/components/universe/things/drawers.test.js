import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { KINDS, UNIVERSE, fullSector, gargantuanKeeps, traitsOf } from '../../expanse/shared/gen';
import { HERD_PARTS, SKITTERS, herdSpecies } from './creatures';
import { createThingDrawers } from './drawers';
import { GIANT_KINDS, QUASAR, holeOf } from './gargantuans';

const s = fullSector(UNIVERSE, 1, 0, 0, { lattice: false });
const budget = () => ({ thingKinds: { rocks: 48, pieces: 16, bodies: 4, panels: 300 }, gargantuan: 'low' });
const cam = new THREE.PerspectiveCamera();
const entry = (row, share = 0.3) => ({ id: row.id, kind: row.kind, at: row.at, size: row.size, d: 100, share, row });
const meshes = (g) => {
  const out = [];
  g.traverse((o) => (o.isMesh || o.isInstancedMesh) && o.visible && out.push(o));
  return out;
};

describe('lane 4a’s drawers', () => {
  it('draws a herd in its kind’s part alone, a swarm with its skitters, and a lattice derelict’s hull', () => {
    const { drawers } = createThingDrawers({ budget, tier: 'low' });
    const herds = s.extras.herd.slice(0, 1);
    const g = new THREE.Group();
    const d = drawers.herd(g, {});
    d.update(herds.map((r) => entry(r)), cam, 1000);
    const shown = meshes(g);
    expect(shown.map((m) => m.name)).toEqual([`things:herd:${HERD_PARTS[herdSpecies(herds[0])]}`]);
    expect(shown[0].count).toBe(Math.min(herds[0].bodies, 4));
    const sg = new THREE.Group();
    const sw = drawers.swarm(sg, {});
    const swarm = s.extras.swarm[0] ?? { id: 'E:1,0,0:s0', kind: 'swarm', at: [0, 0, 0], size: 120, seed: 3n };
    sw.update([entry(swarm)], cam, 1000);
    const skitters = meshes(sg).find((m) => m.name === 'things:swarm:skitters');
    expect(skitters.count).toBe(Math.min(SKITTERS, 4));
    const dg = new THREE.Group();
    const dd = drawers.derelict(dg, {});
    const hulk = { id: 'E:1,0,0:d0', kind: 'derelict', at: [100, 0, 0], size: 90, seed: 5n };
    dd.update([entry(hulk)], cam, 1000);
    // (its hull is built from the hull's kit: a mesh a material, each put where the hull is)
    const built = meshes(dg).map((m) => [m.name, m.count]);
    expect(built.every(([name, n]) => name.startsWith('things:derelict:hull:') && n === 1)).toBe(true);
    // (its bridge's windows: rooms behind the lit ones, glass the dark)
    expect(built.map(([name]) => name.split(':')[3]).sort()).toEqual(['dark', 'glow', 'pane', 'plating', 'room', 'worn']);
    for (const x of [d, sw, dd]) x.dispose();
  });

  it('draws every kind it knows near, prepares each mesh once, and shows nothing for no entries', () => {
    const { drawers, drawn } = createThingDrawers({ budget });
    const lists = Object.values(s.extras).flat();
    for (const kind of Object.keys(drawers)) {
      if (GIANT_KINDS.includes(kind) || kind === 'quasar') continue; // (built one by one, gargantuans.js's: below)
      const rows = lists.filter((r) => r.kind === kind).slice(0, 2);
      if (!rows.length) continue;
      const g = new THREE.Group();
      const prepare = vi.fn();
      const d = drawers[kind](g, { prepare });
      d.update([], cam, 0);
      expect(meshes(g), kind).toEqual([]);
      d.update(rows.map((r) => entry(r)), cam, 1000);
      expect(meshes(g).length, kind).toBeGreaterThan(0);
      const calls = prepare.mock.calls.length;
      d.update(rows.map((r) => entry(r)), cam, 1001);
      expect(prepare.mock.calls.length, kind).toBe(calls);
      for (const m of meshes(g)) for (let i = 0; i < m.count * 16; i++) expect(Number.isFinite(m.instanceMatrix.array[i]), kind).toBe(true);
      d.dispose();
      expect(g.children.length, kind).toBe(0);
    }
    expect(Object.keys(drawn()).length).toBeGreaterThan(10);
  });
  it('caps a field’s rocks by the tier, and fades an entry in from nothing at its reach', () => {
    const { drawers } = createThingDrawers({ budget });
    const g = new THREE.Group();
    const d = drawers.field(g, {});
    const f = s.extras.field[0];
    d.update([entry(f, 0.5)], cam, 0);
    const rocks = meshes(g)[0];
    expect(rocks.count).toBe(48);
    d.update([entry(f, 1.0)], cam, 0);
    expect(meshes(g)).toEqual([]);
    d.update([entry(f, 0.9)], cam, 0);
    const half = new THREE.Matrix4().fromArray(rocks.instanceMatrix.array, 0);
    d.update([entry(f, 0.5)], cam, 0);
    const full = new THREE.Matrix4().fromArray(rocks.instanceMatrix.array, 0);
    expect(new THREE.Vector3().setFromMatrixScale(half).x).toBeLessThan(new THREE.Vector3().setFromMatrixScale(full).x);
  });
  it('builds a gargantuan near and fades it in, and lets it go when it’s far', () => {
    const { drawers } = createThingDrawers({ budget });
    for (const kind of GIANT_KINDS) {
      const row = { id: `E:1,0,1:w3`, kind, gargantuan: true, at: [0, 0, 0], size: 4000, body: 400, band: 300, span: Math.PI, mid: 0, axis: [0, 1, 0], light: [1, 0, 0], colors: ['#ffb070', '#ffffff'], seed: 7n };
      expect(KINDS[kind].near).toBe(false);
      expect(gargantuanKeeps(row).length).toBeGreaterThan(0);
      const g = new THREE.Group();
      const prepare = vi.fn();
      const d = drawers[kind](g, { prepare });
      d.update([{ id: row.id, at: row.at, size: row.size, d: 20000, row }], cam, 5);
      expect(prepare).toHaveBeenCalledTimes(1);
      const ops = [];
      g.traverse((o) => o.material && ops.push(o.material.opacity));
      expect(Math.max(...ops), kind).toBeGreaterThan(0.5);
      d.update([{ id: row.id, at: row.at, size: row.size, d: 80000, row }], cam, 5);
      expect(g.children.length, kind).toBe(0);
      d.dispose();
    }
  });
  it('draws a middle-layer pulsar, which has no row but its wonder, with its own beams', () => {
    const { drawers } = createThingDrawers({ budget });
    const wonder = { id: 'E:6,0:w0', kind: 'pulsar', name: 'Old Light', at: [100, 0, 0], size: 400, seed: 12345n };
    const g = new THREE.Group();
    const d = drawers.pulsar(g, {});
    // (as nearThings.js's pickNear hands it: drawn at its share of the wonder's size, `legacy`, the wonder beside)
    expect(() => d.update([{ id: wonder.id, kind: 'pulsar', at: wonder.at, size: wonder.size * 0.15, d: 300, share: 0.2, legacy: true, wonder }], cam, 7)).not.toThrow();
    const beams = meshes(g).find((m) => m.name.endsWith('beams'));
    expect(beams.count).toBe(2);
    d.dispose();
  });
  it('draws a black hole as the Maw is drawn, at its own size, its light faded in by its blend, and says where the light bends', () => {
    const { drawers, lens } = createThingDrawers({ budget });
    expect(lens()).toBeNull(); // (none made yet)
    const hole = (id, at) => ({ id, kind: 'hole', gargantuan: true, at, size: 5000, body: 450, axis: [0, 0, 1], light: [1, 0, 0], colors: ['#ffb070', '#ffffff'], seed: 7n });
    const near = hole('E:1,0,1:w3', [10, 20, 30]);
    const further = hole('E:4,0,1:w3', [90000, 0, 0]);
    const g = new THREE.Group();
    const d = drawers.hole(g, {});
    d.update([{ id: further.id, at: further.at, size: further.size, d: 30000, row: further }, { id: near.id, at: near.at, size: near.size, d: 9000, row: near }], cam, 12);
    const parts = meshes(g).filter((m) => m.parent.parent?.name === `gargantuan:${near.id}` || m.parent.name === `gargantuan:${near.id}`);
    // its shadow, the plate of bent light, the disk and the jets
    expect(parts).toHaveLength(4);
    const shadow = parts.find((m) => m.geometry.type === 'SphereGeometry');
    expect(shadow.geometry.parameters.radius).toBe(near.body);
    expect(shadow.material.color.getHex()).toBe(0);
    const disk = parts.find((m) => m.geometry.type === 'RingGeometry');
    expect(disk.geometry.parameters.outerRadius).toBe(near.size);
    expect(disk.material.uniforms.uOuter.value).toBe(near.size);
    expect(disk.material.uniforms.uTime.value).toBe(12); // (it swirls on the drawer's clock)
    // the disk lies across the axis: its normal, +y turned by its tilt and the hole's frame, is the axis
    g.updateMatrixWorld(true);
    const n = new THREE.Vector3(0, 1, 0).transformDirection(disk.matrixWorld);
    expect(Math.abs(n.dot(new THREE.Vector3(...near.axis)))).toBeCloseTo(1, 5);
    // the shaders' light is faded by a constant blend, all the way in this near
    const lit = parts.filter((m) => m.material.isShaderMaterial);
    expect(lit).toHaveLength(3);
    for (const m of lit) {
      expect(m.material.blending).toBe(THREE.CustomBlending);
      expect(m.material.blendSrc).toBe(THREE.ConstantAlphaFactor);
      expect(m.material.blendAlpha).toBe(1);
    }
    // and whole, its disk is where it is in depth (blackHole.js), the rest of its light writing none
    expect(disk.material.depthWrite).toBe(true);
    expect(lit.filter((m) => m.material.depthWrite).map((m) => m.material)).toEqual([disk.material]);
    // the lens is the nearest one's
    expect(lens()).toMatchObject({ at: near.at, r: near.body, axis: near.axis, k: 1 });
    d.update([{ id: further.id, at: further.at, size: further.size, d: 30000, row: further }], cam, 13);
    expect(lens()).toMatchObject({ at: further.at, r: further.body });
    d.update([], cam, 14);
    expect(lens()).toBeNull();
    d.dispose();
    expect(g.children.length).toBe(0);
  });
  it('turns a glow to the camera whichever way the map above it is turned (the scene turns the whole map by the ship’s yaw)', () => {
    const { drawers } = createThingDrawers({ budget });
    const eye = new THREE.PerspectiveCamera();
    eye.rotation.set(-0.2, 0.4, 0);
    eye.updateMatrixWorld(true);
    const back = new THREE.Vector3(0, 0, 1).transformDirection(eye.matrixWorld); // (a quad's face, towards the eye)
    const map = new THREE.Group();
    map.rotation.y = -Math.PI / 2;
    const g = new THREE.Group();
    map.add(g);
    // a quasar's glare, one group to itself
    const row = { id: 'E:2,0:w48', kind: 'quasar', at: [500, 0, -200], size: 1000, seed: 99n };
    drawers.quasar(g, {}).update([{ id: row.id, kind: 'quasar', at: row.at, size: row.size, d: 1500, share: 0.2, row }], eye, 3);
    map.updateMatrixWorld(true);
    const glare = meshes(g).find((m) => m.userData.billboard);
    expect(new THREE.Vector3(0, 0, 1).transformDirection(glare.matrixWorld).dot(back)).toBeCloseTo(1, 5);
    // and a beacon's lamp, an instance among many
    const beacon = Object.values(s.extras).flat().find((r) => r.kind === 'beacon') ?? { id: 'E:1,0:w40', kind: 'beacon', at: [0, 0, 0], size: 40, seed: 5n };
    const g2 = new THREE.Group();
    map.add(g2);
    drawers.beacon(g2, {}).update([entry(beacon)], eye, 3);
    map.updateMatrixWorld(true);
    const lamp = meshes(g2).find((m) => m.isInstancedMesh && m.material.map);
    const m4 = new THREE.Matrix4();
    lamp.getMatrixAt(0, m4);
    m4.premultiply(lamp.matrixWorld);
    expect(new THREE.Vector3(0, 0, 1).transformDirection(m4).dot(back)).toBeCloseTo(1, 5);
  });
  it('draws a quasar as a black hole feeding: the same drawing by its own numbers, in its glare, and lists it among what pulls', () => {
    const { drawers, lens, holes } = createThingDrawers({ budget });
    expect(holes()).toEqual([]);
    const row = { id: 'E:2,0:w48', kind: 'quasar', at: [500, 0, -200], size: 1000, seed: 99n };
    const { axis, jet } = traitsOf(row);
    const g = new THREE.Group();
    const d = drawers.quasar(g, {});
    d.update([{ id: row.id, kind: 'quasar', at: row.at, size: row.size, d: 1500, share: 0.2, row }], cam, 3);
    const parts = meshes(g);
    const shadow = parts.find((m) => m.geometry.type === 'SphereGeometry');
    expect(shadow.geometry.parameters.radius).toBeCloseTo(QUASAR.core * row.size, 9); // (the core its solid always was)
    expect(shadow.material.color.getHex()).toBe(0);
    const disk = parts.find((m) => m.geometry.type === 'RingGeometry');
    expect(disk.geometry.parameters.outerRadius).toBeCloseTo(QUASAR.disk * row.size, 9);
    // its jets as long as the ones that burn the shields (things/index.js): `jet` cores, and a quarter
    const jets = parts.find((m) => m.material.uniforms?.uLen);
    expect(jets.material.uniforms.uLen.value).toBeCloseTo(QUASAR.core * row.size * jet * QUASAR.jet, 9);
    // and the glare it is seen by, round the shadow
    const glare = parts.find((m) => m.userData.billboard);
    expect(glare.scale.x).toBeCloseTo(QUASAR.glare * row.size, 9);
    expect(glare.material.opacity).toBeCloseTo(0.9, 9); // (all the way in, this near)
    g.updateMatrixWorld(true);
    const n = new THREE.Vector3(0, 1, 0).transformDirection(disk.matrixWorld);
    expect(Math.abs(n.dot(new THREE.Vector3(...axis)))).toBeCloseTo(1, 5);
    expect(holeOf(row)).toMatchObject({ r: 80, disk: 600, axis });
    expect(lens()).toMatchObject({ at: row.at, r: 80, axis, k: 1, d: 1500 });
    expect(holes()).toEqual([{ id: row.id, at: row.at, r: 80, disk: 600, axis, k: 1 }]); // (its disk and its fade: what it lights, lighting.js's holeLight)
    // (a gargantuan's and a quasar's together: the lens is the nearer's, and both pull)
    const big = { id: 'E:2,0,1:w3', kind: 'hole', gargantuan: true, at: [9000, 0, 0], size: 5000, body: 450, axis: [0, 0, 1], light: [1, 0, 0], colors: ['#ffb070', '#ffffff'], seed: 7n };
    const h = drawers.hole(g, {});
    h.update([{ id: big.id, at: big.at, size: big.size, d: 9000, row: big }], cam, 3);
    expect(lens().r).toBe(80);
    expect(holes().map((x) => x.id)).toEqual([big.id, row.id]);
    expect(holes()[0]).toMatchObject({ r: 450, disk: 5000, k: 1 });
    d.update([], cam, 4);
    expect(lens().r).toBe(450);
    expect(holes().map((x) => x.id)).toEqual([big.id]);
    d.dispose();
    h.dispose();
    expect(g.children.length).toBe(0);
  });
});

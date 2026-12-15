import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createHomeLamps } from './homeLamps';
import { GRADE, POOL, gradeOf, lampsOf } from './homeLights';
import { homeInteriorOf } from './homePlan';

const plan = homeInteriorOf('experience');
const hall = plan.rooms.find((r) => r.id === 'hall');
const lightsIn = (o) => {
  const out = [];
  o.traverse((x) => x.isLight && out.push(x));
  return out;
};
const scene3 = () => ({ key: new THREE.DirectionalLight('#ffffff', 1), fill: new THREE.DirectionalLight('#ffffff', 1), ambient: new THREE.AmbientLight('#ffffff', 1) });

describe('a home station’s lamps, drawn', () => {
  for (const tier of ['low', 'mid', 'high', 'ultra'])
    it(`${tier}: the pool is its level’s row at most, every light dark till it is handed out`, () => {
      const lamps = createHomeLamps('experience', { tier });
      const lights = lightsIn(lamps.pool);
      // (no more lights than Experience’s rows can use: a spot a spot row, a point a point or strip row)
      const rows = lampsOf('experience');
      expect(lights.filter((l) => l.isSpotLight)).toHaveLength(Math.min(rows.filter((r) => r.kind === 'spot').length, POOL[tier].spots));
      expect(lights.filter((l) => l.isPointLight)).toHaveLength(Math.min(rows.filter((r) => r.kind !== 'spot').length, POOL[tier].points));
      for (const l of lights) expect(l.intensity).toBe(0);
      expect(lights.filter((l) => l.castShadow)).toHaveLength(POOL[tier].shadow ? 1 : 0);
      expect(lamps.pool.visible).toBe(false);
      expect(lightsIn(lamps.root)).toHaveLength(0); // (what stands under the rooms lights nothing)
      lamps.dispose();
    });

  it('makes every station’s lamps at every level with no empty add (a moving lamp that is a pool alone)', () => {
    // (lane Z: the Terminal on mid logged “THREE.Object3D.add: object not an instance of THREE.Object3D. undefined”)
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      for (const id of ['home', 'experience', 'projects', 'resume', 'contact', 'terminal'])
        for (const tier of ['low', 'mid', 'high', 'ultra']) createHomeLamps(id, { tier }).dispose();
      expect(said.mock.calls.map((c) => String(c[0])).filter((m) => m.includes('Object3D.add'))).toEqual([]);
    } finally {
      said.mockRestore();
    }
  });

  it('never adds or takes a light as you walk, and whether one casts never changes', () => {
    const lamps = createHomeLamps('experience', { tier: 'high' });
    const sig = () => lightsIn(lamps.pool).map((l) => `${l.id}:${l.castShadow}`).join();
    const was = sig();
    for (let z = hall.z - 15; z <= hall.z + 15; z += 1.5) {
      lamps.update(0.016, { x: 2, z, room: 'hall' });
      expect(sig()).toBe(was);
    }
    lamps.update(0.016, null);
    expect(sig()).toBe(was);
    for (const l of lightsIn(lamps.pool)) expect(l.intensity).toBe(0);
    lamps.dispose();
  });

  it('hands the pool to the lamps nearest you', () => {
    const lamps = createHomeLamps('experience', { tier: 'mid' });
    const spot = lampsOf('experience').find((l) => l.kind === 'spot');
    lamps.update(0.016, { x: spot.to[0] * 0.7, z: spot.to[2], room: 'hall' });
    const lit = lightsIn(lamps.pool).filter((l) => l.isSpotLight && l.intensity > 0);
    expect(lit.length).toBeGreaterThan(0);
    expect(lit.some((l) => l.position.z === spot.at[2] && l.intensity === spot.strength)).toBe(true);
    // (the timeline’s strips: a point where the strip is beside you)
    const point = lightsIn(lamps.pool).find((l) => l.isPointLight && l.intensity > 0);
    expect(point.position.z).toBeCloseTo(spot.to[2]);
    lamps.dispose();
  });

  it('draws a lit room’s lamps in four meshes, and none of a room out of sight', () => {
    const lamps = createHomeLamps('experience', { tier: 'high' });
    // (four at most a room with lamps in it, the hall’s all four)
    const rooms = new Set(lampsOf('experience').map((r) => r.room));
    const names = lamps.root.children.map((m) => m.name);
    for (const n of ['cones', 'fittings', 'glows', 'pools']) expect(names).toContain(`home-lamp-${n}-hall`);
    for (const n of names) expect(rooms.has(n.replace(/^home-lamp-(cones|fittings|glows|pools)-/, ''))).toBe(true);
    for (const r of rooms) expect(names.filter((n) => n.endsWith(`-${r}`)).length).toBeLessThanOrEqual(4);
    lamps.update(0, { x: 0, z: 5, room: 'bay' }, (room) => room === 'bay');
    for (const m of lamps.root.children) expect(m.visible).toBe(false);
    lamps.update(0, { x: 0, z: hall.z, room: 'hall' }, () => true);
    for (const m of lamps.root.children) expect(m.visible).toBe(true);
    lamps.dispose();
  });

  it('sets the three lights to the room’s grade, and gives the exposure', () => {
    const lamps = createHomeLamps('experience', { tier: 'mid' });
    const { key, fill, ambient } = scene3();
    lamps.grade(key, fill, ambient, { x: 0, z: hall.z, room: 'hall' });
    const g = gradeOf('experience', 'hall');
    expect(key.intensity).toBe(g.key);
    expect(fill.intensity).toBe(g.fill);
    expect(ambient.intensity).toBe(g.ambient);
    expect(lamps.exposure()).toBe(g.exposure);
    lamps.grade(key, fill, ambient, { x: 0, z: 14, room: 'bay' });
    expect(key.intensity).toBe(GRADE.key);
    lamps.dispose();
  });

  it('turns the reflections and the walls’ strips down to the room’s, and gives both back', () => {
    const lamps = createHomeLamps('experience', { tier: 'mid' });
    const { key, fill, ambient } = scene3();
    const metal = new THREE.MeshStandardMaterial({ envMapIntensity: 0.8 });
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1) }));
    strip.name = 'inside-lamps';
    const rooms = new THREE.Group();
    rooms.add(strip);
    lamps.adopt([rooms]);
    lamps.show(true);
    expect(lamps.pool.visible).toBe(true);
    lamps.grade(key, fill, ambient, { x: 0, z: hall.z, room: 'hall' }, new Map([[metal, null]]));
    const g = gradeOf('experience', 'hall');
    expect(metal.envMapIntensity).toBeCloseTo(0.8 * g.reflections);
    expect(strip.material.color.r).toBeCloseTo(g.strips);
    lamps.grade(key, fill, ambient, { x: 0, z: hall.z, room: 'hall' }, new Map([[metal, null]]));
    expect(metal.envMapIntensity).toBeCloseTo(0.8 * g.reflections); // (not turned down twice)
    lamps.show(false);
    expect(metal.envMapIntensity).toBe(0.8);
    lamps.dispose();
    expect(strip.material.color.r).toBe(1);
  });

  it('the spot that casts has its map drawn once before anyone throws a shadow, so its receivers never sample an empty one', () => {
    const lamps = createHomeLamps('experience', { tier: 'high' });
    const caster = lightsIn(lamps.pool).find((l) => l.castShadow);
    // (no one near a spot: it throws nothing, so it is not drawn each frame, but its first draw is still due)
    lamps.update(0.016, null);
    expect(caster.shadow.autoUpdate).toBe(false);
    expect(caster.shadow.needsUpdate).toBe(true);
    lamps.dispose();
  });

  it('on high your lead casts and the rooms take shadows; on mid neither', () => {
    const make = () => {
      const rooms = new THREE.Group();
      rooms.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()));
      const lead = new THREE.Group();
      lead.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()));
      return { rooms, lead };
    };
    for (const [tier, on] of [['mid', false], ['high', true]]) {
      const lamps = createHomeLamps('experience', { tier });
      const { rooms, lead } = make();
      lamps.adopt([rooms], lead);
      expect(rooms.children[0].receiveShadow).toBe(on);
      expect(lead.children[0].castShadow).toBe(on);
      lamps.dispose();
    }
  });

  it('a station with no rows has no pool to pay for and nothing to draw, its grade and shadow still its own', () => {
    const lamps = createHomeLamps('unlit', { tier: 'high', plan });
    expect(lightsIn(lamps.pool)).toHaveLength(0);
    expect(lamps.root.children).toHaveLength(0);
    expect(lamps.count.shadow).toBe(true);
    const { key, fill, ambient } = scene3();
    lamps.grade(key, fill, ambient, { x: 0, z: 5, room: 'bay' });
    expect(key.intensity).toBe(GRADE.key);
    lamps.update(0.016, { x: 0, z: 5, room: 'bay' });
    lamps.dispose();
  });

  it('a lamp that moves or answers a flag is one of the same lights: red while the core is down, green up, the crane’s where it is', () => {
    const lamps = createHomeLamps('terminal', { tier: 'low' });
    const sig = () => lightsIn(lamps.pool).map((l) => `${l.id}:${l.castShadow}`).join();
    const was = sig();
    const core = homeInteriorOf('terminal').rooms.find((r) => r.id === 'core');
    const me = { x: core.x + 3, z: core.z, room: 'core' };
    const lit = () => lightsIn(lamps.pool).find((l) => l.isPointLight && l.intensity > 0);
    lamps.update(0.016, me, () => true, { t: 1, core: 0, beat: 0 });
    expect(lit().color.r).toBeGreaterThan(lit().color.g * 5);
    lamps.update(0.016, me, () => true, { t: 1, core: 1, beat: 0 });
    expect(lit().color.g).toBeGreaterThan(lit().color.r * 5);
    expect(sig()).toBe(was);
    lamps.dispose();
    // (Contact’s beacon, a spot on a path: where its beam is at the station’s clock)
    const array = createHomeLamps('contact', { tier: 'ultra' });
    const before = lightsIn(array.pool).map((l) => l.id).join();
    const hall = homeInteriorOf('contact').rooms.find((r) => r.id === 'hall');
    const at = (t) => {
      array.update(0.016, { x: hall.x, z: hall.z, room: 'hall' }, () => true, { t });
      return lightsIn(array.pool).filter((l) => l.isSpotLight && l.intensity > 0).map((l) => `${l.target.position.x.toFixed(2)},${l.target.position.z.toFixed(2)}`).sort().join(' ');
    };
    expect(at(0)).not.toBe(at(3));
    expect(lightsIn(array.pool).map((l) => l.id).join()).toBe(before);
    array.dispose();
  });

  it('a station that stages its own rooms has no lamp of the dock’s, and the dock’s three lights give it nothing', () => {
    const lamps = createHomeLamps('projects', { tier: 'ultra' });
    expect(lamps.count).toMatchObject({ spots: 0, points: 0 });
    expect(lightsIn(lamps.pool)).toEqual([]);
    const light = () => ({ color: new THREE.Color(), intensity: 3 });
    const [key, fill, ambient] = [light(), light(), light()];
    for (const room of ['bay', 'prom', 'bayC', 'deck']) {
      lamps.grade(key, fill, ambient, { x: 0, z: 30, room });
      expect([key.intensity, fill.intensity, ambient.intensity], room).toEqual([0, 0, 0]);
    }
    lamps.dispose();
  });
});

import { mapLength } from '../../data/hulls';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createHunters } from './hunters';
import { HUNTER_KINDS } from './hunterRules';

// a fleet as glbFleet.js is one, its models only groups: built ones until
// `arrive(kind)`, then copies of the model (model: true)
const fakeFleet = () => {
  const here = new Set();
  const made = [];
  return {
    made,
    want: vi.fn(),
    loaded: (kind) => here.has(kind),
    make(kind) {
      const m = { kind, group: new THREE.Group(), size: new THREE.Vector3(1, 1, 1), fit: 1, model: here.has(kind) || undefined, update() {}, dispose: vi.fn() };
      m.group.add(new THREE.Group());
      made.push(m);
      return m;
    },
    arrive: (kind) => here.add(kind),
  };
};
const ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, speed: 0, vy: 0 };
const shown = (parent, fleet) => fleet.made.filter((m) => m.group.parent === parent);

describe('the hunters, drawn', () => {
  it('asks the fleet for the models of the kinds a pack flies as it comes, once each', () => {
    const fleet = fakeFleet();
    const hunters = createHunters(new THREE.Group(), { fleet });
    hunters.pack('empire', ship, { size: 4, ace: true });
    const kinds = new Set(fleet.made.map((m) => m.kind));
    expect(fleet.want).toHaveBeenCalledTimes(1);
    expect(new Set(fleet.want.mock.calls[0][0])).toEqual(kinds);
    expect(fleet.want.mock.calls[0][0]).toHaveLength(kinds.size);
    hunters.dispose();
  });

  it('asks for the model a kind is drawn as, and swaps to it once that one is here (a missile boat flies the gunboat’s)', () => {
    const fleet = fakeFleet();
    const parent = new THREE.Group();
    const hunters = createHunters(parent, { fleet });
    hunters.pack('empire', ship, { size: 1, ace: false, kinds: ['missileboat'] });
    expect(fleet.want.mock.calls[0][0]).toEqual(['gunboat']);
    const [built] = shown(parent, fleet);
    expect(built.kind).toBe('gunboat');
    expect(built.model).toBeFalsy();
    fleet.arrive('gunboat');
    hunters.update(1 / 60, 0, ship);
    expect(shown(parent, fleet)[0].model).toBe(true);
    hunters.dispose();
  });

  it('swaps a hunter flying its built stand-in for the model the moment the model is here, as the galaxy’s slots do', () => {
    const fleet = fakeFleet();
    const parent = new THREE.Group();
    const hunters = createHunters(parent, { fleet });
    hunters.pack('ig88', ship, { size: 1, ace: false });
    const [built] = shown(parent, fleet);
    expect(built.kind).toBe('ig2000');
    expect(built.model).toBeFalsy();
    hunters.update(1 / 60, 0, ship);
    expect(shown(parent, fleet)).toEqual([built]); // (not here yet: the built one flies on)
    fleet.arrive('ig2000');
    hunters.update(1 / 60, 0.02, ship);
    const now = shown(parent, fleet);
    expect(now).toHaveLength(1);
    expect(now[0].model).toBe(true);
    expect(built.dispose).toHaveBeenCalled();
    expect(now[0].group.position.distanceTo(built.group.position)).toBeLessThan(1); // (where the hunter is)
    hunters.dispose();
  });

  it('leaves a hunter already flying the model as it is', () => {
    const fleet = fakeFleet();
    fleet.arrive('ig2000');
    const parent = new THREE.Group();
    const hunters = createHunters(parent, { fleet });
    hunters.pack('ig88', ship, { size: 1, ace: false });
    const [model] = shown(parent, fleet);
    for (let i = 0; i < 3; i++) hunters.update(1 / 60, i / 60, ship);
    expect(shown(parent, fleet)).toEqual([model]);
    expect(fleet.made).toHaveLength(1);
    hunters.dispose();
  });
});

describe('the hunters, stepped and not drawn (a slow frame’s steps but its last)', () => {
  it('moves them on and leaves their models where they were drawn, till a step that draws', () => {
    const fleet = fakeFleet();
    const hunters = createHunters(new THREE.Group(), { fleet });
    hunters.pack('empire', ship, { size: 3, ace: false });
    hunters.update(1 / 60, 0, ship);
    const drawn = fleet.made.map((m) => m.group.position.clone());
    const at = hunters.bodies.map((b) => ({ ...b.at }));
    const events = hunters.update(0.05, 0, ship, false);
    expect(Array.isArray(events)).toBe(true);
    expect(hunters.bodies.some((b, i) => b.at.x !== at[i].x || b.at.y !== at[i].y || b.at.z !== at[i].z)).toBe(true);
    expect(fleet.made.map((m) => m.group.position)).toEqual(drawn);
    hunters.update(0, 0, ship);
    expect(fleet.made.some((m, i) => !m.group.position.equals(drawn[i]))).toBe(true);
    hunters.dispose();
  });
});

describe('the hunters, as bodies for ship contact', () => {
  it('answers each one in the fight as a foe, where it is and where it was', () => {
    const hunters = createHunters(new THREE.Group(), { fleet: fakeFleet() });
    hunters.pack('empire', ship, { size: 2, ace: false, kinds: ['tie', 'tie'] });
    hunters.update(1 / 60, 0, ship);
    const bodies = hunters.bodies;
    expect(bodies).toHaveLength(2);
    const [b] = bodies;
    expect(b.key).toBe(`h:${b.id}`);
    expect(b.kind).toBe('tie');
    expect(b.side).toBe('foe');
    expect(b.size).toBeCloseTo(mapLength('tie'), 6);
    for (const p of [b.at, b.prev, b.vel]) expect(Object.keys(p).sort()).toEqual(['x', 'y', 'z']);
    hunters.dispose();
  });

  it('leaves out a rammer, whose own burst on you stands, and one flickered out of sight', () => {
    const hunters = createHunters(new THREE.Group(), { fleet: fakeFleet() });
    hunters.pack('empire', ship, { size: 1, ace: false, kinds: ['wardrone'] });
    expect(hunters.bodies).toEqual([]);
    hunters.clear();
    hunters.pack('empire', ship, { size: 1, ace: false, kinds: ['zigerion'] });
    const [z] = hunters.bodies;
    expect(z.hit(1).down).toBe(false); // (hit, it flickers out of sight a moment)
    expect(hunters.bodies).toEqual([]);
    hunters.dispose();
  });

  it('takes a ram’s punch as hits, as a shot does: a TIE goes down, Vader comes on', () => {
    const hunters = createHunters(new THREE.Group(), { fleet: fakeFleet() });
    hunters.pack('empire', ship, { size: 2, ace: false, kinds: ['tie', 'tieadvanced'] });
    const [tie, vader] = ['tie', 'tieadvanced'].map((k) => hunters.bodies.find((b) => b.kind === k));
    const down = tie.hit(HUNTER_KINDS.tie.hp); // (a TIE's whole hull: sides.js's PLATING)
    expect(down).toMatchObject({ id: tie.id, kind: 'tie', down: true, faction: 'empire' });
    expect(down.at).toBeInstanceOf(THREE.Vector3);
    expect(vader.hit(1)).toMatchObject({ kind: 'tieadvanced', down: false });
    expect(hunters.bodies.map((b) => b.kind)).toEqual(['tieadvanced']);
    hunters.dispose();
  });
});

describe('the hunters, coming in', () => {
  const flashes = (parent) => parent.children.filter((c) => c.name === 'a jump’s flash' && c.visible).length;

  it('drops an ambush ahead out of hyperspace, long and flashing, and settles it to its size', () => {
    const fleet = fakeFleet();
    const parent = new THREE.Group();
    const hunters = createHunters(parent, { fleet });
    hunters.pack('empire', ship, { size: 1, ace: false, ahead: true, kinds: ['tie'] });
    hunters.update(1 / 60, 0, ship);
    const [h] = shown(parent, fleet);
    expect(h.group.scale.z).toBeGreaterThan(h.group.scale.x * 2);
    expect(flashes(parent)).toBe(1);
    for (let i = 0; i < 120; i++) hunters.update(1 / 60, i / 60, ship);
    expect(h.group.scale.z).toBeCloseTo(h.group.scale.x, 6);
    expect(flashes(parent)).toBe(0);
    hunters.dispose();
  });

  it('settles a drop-in in the same seconds stepped in a slow frame’s steps, drawn on the last of each', () => {
    const settled = (steps) => {
      const fleet = fakeFleet();
      const parent = new THREE.Group();
      const hunters = createHunters(parent, { fleet });
      hunters.pack('empire', ship, { size: 1, ace: false, ahead: true, kinds: ['tie'] });
      hunters.update(1 / 60, 0, ship);
      const [h] = shown(parent, fleet);
      let t = 0;
      // (a frame of 1/15 s as `steps` steps, drawn on the last: the scene's fightSteps)
      while (h.group.scale.z > h.group.scale.x * (1 + 1e-6) && t < 10) {
        for (let i = 0; i < steps; i++) hunters.update(1 / 15 / steps, t, ship, i === steps - 1);
        t += 1 / 15;
      }
      hunters.dispose();
      return t;
    };
    expect(settled(2)).toBeCloseTo(settled(1), 6);
  });

  it('brings a pack behind you in as it always came: out of sight, at its size', () => {
    const fleet = fakeFleet();
    const parent = new THREE.Group();
    const hunters = createHunters(parent, { fleet });
    hunters.pack('empire', ship, { size: 1, ace: false, kinds: ['tie'] });
    hunters.update(1 / 60, 0, ship);
    const [h] = shown(parent, fleet);
    expect(h.group.scale.z).toBeCloseTo(h.group.scale.x, 6);
    expect(flashes(parent)).toBe(0);
    hunters.dispose();
  });

  it('keeps newly packed hunters hidden until the first update and pauses jump age while preparing', () => {
    const fleet = fakeFleet();
    const orig = fleet.make;
    fleet.make = (kind) => {
      const m = orig(kind);
      m.group.children[0].userData.preparing = true;
      return m;
    };
    const parent = new THREE.Group();
    const hunters = createHunters(parent, { fleet });
    hunters.pack('empire', ship, { size: 1, ace: false, ahead: true, kinds: ['tie'] });
    const [h] = shown(parent, fleet);
    expect(h.group.visible).toBe(false);
    for (let i = 0; i < 4; i++) hunters.update(0.5, i * 0.5, ship);
    expect(h.group.visible).toBe(false);
    expect(h.group.scale.x).toBe(0);
    delete h.group.children[0].userData.preparing;
    hunters.update(1 / 60, 2.02, ship);
    expect(h.group.visible).toBe(true);
    expect(h.group.scale.z).toBeGreaterThan(h.group.scale.x * 2);
    expect(flashes(parent)).toBe(1);
    hunters.dispose();
  });

  it('uses a WebGL-safe cloned PBR material for cast scorches without NodeMaterial or onBeforeCompile', () => {
    const fleet = fakeFleet();
    const origMake = fleet.make;
    const baseMat = new THREE.MeshStandardMaterial({ color: 0xaaaaaa, roughness: 0.4, metalness: 0.8 });
    const baseColor = baseMat.color.clone();
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.computeBoundingBox();
    fleet.make = (kind) => {
      const m = origMake(kind);
      m.group.add(new THREE.Mesh(geo, baseMat));
      return m;
    };
    const cast = {
      due: () => ({ kind: 'tie', scorch: [{ at: [0.5, 0.5, 0.5], dir: [0, 1, 0], len: 0.4, width: 0.2 }] }),
      join(members, _faction, back) {
        if (members[0] && back) members[0].cast = back;
      },
    };
    const parent = new THREE.Group();
    const hunters = createHunters(parent, { fleet, cast });
    hunters.pack('empire', ship, { size: 1, ace: false, kinds: ['tie'] });
    const [h] = shown(parent, fleet);
    const mesh = h.group.children.find((c) => c.isMesh);
    expect(mesh.material).not.toBe(baseMat);
    expect(mesh.material.isNodeMaterial).toBeFalsy();
    expect(mesh.material.onBeforeCompile).toBe(baseMat.onBeforeCompile);
    expect(mesh.material.color.r).toBeLessThan(baseColor.r);
    expect(mesh.material.roughness).toBeGreaterThan(baseMat.roughness);
    expect(mesh.material.metalness).toBeLessThan(baseMat.metalness);
    expect(mesh.material.userData.castScorch.darken).toBeGreaterThan(0);
    hunters.clear();
    expect(mesh.material).toBe(baseMat);
    hunters.dispose();
  });
});


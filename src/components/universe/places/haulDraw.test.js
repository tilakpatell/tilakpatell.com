import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HAUL } from './haul';
import { SLED, createSleds, slotOf } from './haulDraw';

const part = (w, h, d, name) => ({ geometry: new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), material: new THREE.MeshStandardMaterial({ name }) });
const kit = () => ({
  crate: { parts: [part(1, 1, 1, 'MI_Trim_01'), part(0.4, 0.1, 0.02, 'MI_Decal_Red')], size: [1, 1, 1] },
  deck: { parts: [part(4, 0.2, 4, 'MI_Trim_02')], size: [4, 0.2, 4] },
  rail: { parts: [part(4, 1, 0.1, 'MI_Trim_03')], size: [4, 1, 0.1] },
});
const byName = (root, name) => root.children.filter((o) => o.name.startsWith(name));

describe('the loaders drawn', () => {
  it('is nothing without the kit’s deck or crate', () => {
    expect(createSleds({ crate: null, deck: kit().deck })).toBeNull();
    expect(createSleds({ crate: kit().crate, deck: null })).toBeNull();
  });

  it('draws nothing while no sled is out, and a sled with its crates where it is, facing its way', () => {
    const sleds = createSleds({ ...kit(), glow: '#b6ff6a' });
    expect(sleds.set([], 0)).toEqual({ sleds: 0, crates: 0 });
    for (const mesh of sleds.root.children) expect(mesh.visible).toBe(false);
    const drawn = sleds.set([{ id: 1, x: 4, z: -2, yaw: Math.PI / 2, room: 'bay', crates: 4, colour: '#3f8cff' }], 0);
    expect(drawn).toEqual({ sleds: 1, crates: 4 });
    const [deck] = byName(sleds.root, 'loader-deck');
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    deck.getMatrixAt(0, m);
    m.decompose(p, q, s);
    expect(p.x).toBeCloseTo(4);
    expect(p.z).toBeCloseTo(-2);
    expect(p.y).toBeGreaterThan(SLED.ride - SLED.bob - 1e-6);
    // (its forward, −z in its own frame, is the way it faces: (−sin yaw, −cos yaw))
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    expect(f.x).toBeCloseTo(-1);
    expect(f.z).toBeCloseTo(0);
    // (the deck the kit's tile cut down to a cart)
    deck.geometry.computeBoundingBox();
    const size = deck.geometry.boundingBox.getSize(new THREE.Vector3());
    expect(size.x).toBeCloseTo(SLED.w);
    expect(size.z).toBeCloseTo(SLED.d);
    const [crate] = byName(sleds.root, 'loader-crate');
    expect(crate.count).toBe(4);
    const c = new THREE.Color();
    crate.getColorAt(3, c);
    expect(c.getHexString()).toBe('3f8cff');
    expect(byName(sleds.root, 'loader-glow')[0].material.color.getHexString()).toBe('b6ff6a');
    sleds.dispose();
  });

  it('leaves out a sled in a room you can’t see, and draws no more than haul.js runs', () => {
    const sleds = createSleds(kit());
    const out = Array.from({ length: HAUL.most + 2 }, (_, i) => ({ id: i, x: i, z: 0, yaw: 0, room: i === 0 ? 'bar' : 'bay', crates: 6, colour: '#ffffff' }));
    expect(sleds.set(out, 1, (room) => room !== 'bar')).toEqual({ sleds: HAUL.most, crates: HAUL.most * 6 });
    sleds.dispose();
  });

  it('lays the crates three by two on the deck, none over its edge', () => {
    const slots = Array.from({ length: HAUL.crates }, (_, i) => slotOf(i));
    expect(new Set(slots.map((s) => s.join())).size).toBe(HAUL.crates);
    for (const [x, z] of slots) {
      expect(Math.abs(x) + 0.2).toBeLessThanOrEqual(SLED.w / 2);
      expect(Math.abs(z) + 0.2).toBeLessThanOrEqual(SLED.d / 2);
      expect(z + 0.2).toBeLessThan(0.44 - 0.06); // (none under the push bar, across the back)
    }
  });
});

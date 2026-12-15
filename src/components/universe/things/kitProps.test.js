import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { KIT_PROPS, PROP_DETAIL, buildKitProp, kitProp } from './kitProps';
import { FINE } from '../../../lib/three/hull/build';
import { GRIME, HullMaterial } from '../../../lib/three/hull/materials';

const spans = (slots) => {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const s of Object.values(slots))
    for (let i = 0; i < s.position.length; i++) {
      lo[i % 3] = Math.min(lo[i % 3], s.position[i]);
      hi[i % 3] = Math.max(hi[i % 3], s.position[i]);
    }
  return hi.map((v, i) => v - lo[i]);
};
const mids = (slots) => {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const s of Object.values(slots))
    for (let i = 0; i < s.position.length; i++) {
      lo[i % 3] = Math.min(lo[i % 3], s.position[i]);
      hi[i % 3] = Math.max(hi[i % 3], s.position[i]);
    }
  return hi.map((v, i) => (v + lo[i]) / 2);
};
const load = () => vi.fn(async () => new THREE.Texture());

describe('the small things an event brings, built from the hull’s kit', () => {
  it('builds each to its size, the same thing lighter on each level down', () => {
    for (const [kind, { size }] of Object.entries(KIT_PROPS)) {
      const whole = buildKitProp(kind);
      // (its longest side the size the shape it replaced had)
      expect(Math.max(...spans(whole.slots))).toBeCloseTo(size, 1);
      expect(Object.keys(whole.slots).length).toBeGreaterThan(1);
      // (Low's cut: lighter, and with every part the whole has, its ribs and fins among them, so it fills the same box)
      const light = buildKitProp(kind, { detail: PROP_DETAIL.low });
      expect(light.triangles).toBeLessThan(whole.triangles);
      expect(light.k).toBe(whole.k);
      expect(Object.keys(light.slots).sort()).toEqual(Object.keys(whole.slots).sort());
      spans(light.slots).forEach((v, i) => expect(Math.abs(v - spans(whole.slots)[i])).toBeLessThan(size * 0.02));
      // (and it is put by its middle, where a tow line or a beam is drawn to)
      mids(whole.slots).forEach((v) => expect(Math.abs(v)).toBeLessThan(size * 0.01));
    }
  });

  it('lies along x, the cache and the engine by their length, the buoy by its wings with its mast up y', () => {
    for (const kind of Object.keys(KIT_PROPS)) {
      const [x, y, z] = spans(buildKitProp(kind).slots);
      expect(x).toBeGreaterThan(Math.max(y, z));
    }
    const [, y, z] = spans(buildKitProp('buoy').slots);
    expect(y).toBeGreaterThan(z * 2);
    // (no one is aboard a buoy: it has no windows and no rooms)
    expect(Object.keys(buildKitProp('buoy').slots)).not.toContain('room');
    // (and no level is cut under the kit's fine parts)
    for (const d of Object.values(PROP_DETAIL)) expect(d).toBeGreaterThanOrEqual(FINE);
  });

  it('is a group of part meshes in the kit’s own weathered materials, lit by its lamps alone', () => {
    const cache = kitProp('cache', { level: 'low', load: load() });
    expect(cache.group.name).toBe('kit-cache');
    const hull = cache.group.children.filter((m) => m.material instanceof HullMaterial);
    expect(hull.length).toBeGreaterThan(1);
    for (const m of hull) {
      expect(m.material.grime.value).toBe(GRIME.thing);
      // (nothing glows that gives no light)
      expect(m.material.emissive.getHex()).toBe(0);
    }
    expect(cache.materials.length).toBe(new Set(cache.group.children.map((m) => m.material)).size);
    // (a wreck's engine is as worn as the wrecks, and can be faded in)
    const engine = kitProp('engine', { level: 'low', fade: true, grime: GRIME.wreck, load: load() });
    for (const m of engine.materials) expect(m.transparent).toBe(true);
    expect(engine.group.children.find((m) => m.material instanceof HullMaterial).material.grime.value).toBe(GRIME.wreck);
    expect(() => (cache.dispose(), engine.dispose())).not.toThrow();
  });
});

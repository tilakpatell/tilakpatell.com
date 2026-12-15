import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { BUILT, TILE, buildThing, builtParts } from './built';

const spanOf = (slots) => {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const s of Object.values(slots))
    for (let k = 0; k < s.position.length; k++) {
      lo[k % 3] = Math.min(lo[k % 3], s.position[k]);
      hi[k % 3] = Math.max(hi[k % 3], s.position[k]);
    }
  return Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
};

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

describe('the lattice’s built things', () => {
  it('has a plan for each kind it stands in for, about the size of the part it replaces, the same every time', () => {
    expect(Object.keys(BUILT)).toEqual(['outpost', 'relay', 'beacon', 'rig', 'shipyard', 'derelict']);
    for (const kind of Object.keys(BUILT)) {
      const whole = buildThing(kind);
      expect(whole.triangles, kind).toBeGreaterThan(300);
      // (drawn forty to the part's unit: a thing stays as big on the map as its shape was)
      const span = spanOf(whole.slots);
      expect(span, kind).toBeGreaterThan(0.5);
      expect(span, kind).toBeLessThan(2.2);
      // (the running lights are steady here, with the lamps: nothing blinks but the kind's own lamp)
      expect(whole.slots.blink, kind).toBeUndefined();
      const again = buildThing(kind);
      for (const [slot, b] of Object.entries(whole.slots)) expect(again.slots[slot].position.length, `${kind} ${slot}`).toBe(b.position.length);
    }
    expect(buildThing('monolith')).toBeNull();
  });

  it('wears its plating at a TILE of its plan, however small the plan is drawn', () => {
    for (const kind of Object.keys(BUILT)) {
      const { slots } = buildThing(kind);
      // (UV run against length, the middle of the triangles: a repeat a TILE of the plan's forty to a unit)
      expect(uvPerLength(slots.plating ?? slots.worn), kind).toBeCloseTo(40 / TILE, 1);
    }
  });

  it('is the same structure lighter on a lower level, never another one', () => {
    for (const kind of Object.keys(BUILT)) {
      const [whole, light] = [buildThing(kind), buildThing(kind, { detail: 0.45 })];
      expect(light.triangles, kind).toBeLessThanOrEqual(whole.triangles);
      expect(Math.abs(spanOf(light.slots) - spanOf(whole.slots)), kind).toBeLessThan(0.08);
    }
  });

  it('hands the drawer a mesh a material, each of the part it stands for, wearing the hull’s maps once they come', async () => {
    const load = vi.fn(async () => new THREE.Texture());
    const parts = builtParts('outpost', { level: 'mid', load });
    expect(parts.length).toBeGreaterThan(2);
    for (const p of parts) {
      expect(p.of).toBe('hub');
      expect(p.name.startsWith('hub:')).toBe(true);
      expect(p.geometry.attributes.uv.count).toBe(p.geometry.attributes.position.count);
    }
    expect(new Set(parts.map((p) => p.material)).size).toBe(parts.length);
    expect(parts.find((p) => p.name === 'hub:glow').additive).toBe(true);
    await new Promise((r) => setTimeout(r, 0));
    expect(parts.find((p) => p.name === 'hub:plating').material.map?.isTexture).toBe(true);
    expect(load).toHaveBeenCalledWith('/textures/space/hull/plating-color-2k.ktx2', expect.anything());
    expect(builtParts('monolith')).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { workingsOf } from '../gen/workings';
import { WORKINGS_SHOW, createWorkings } from './workings';

const moon = (o = {}) => ({ id: 'E:1,0:3:2:1', type: 'rocky', seed: 123456789n, radius: 12, mined: true, ...o });

describe('a mined-out moon’s workings, drawn', () => {
  it('draws nothing for a moon not mined', () => {
    expect(createWorkings(moon({ mined: false }))).toBeNull();
  });
  it('is one mesh the moon’s size, every part merged, on the one material all workings share', () => {
    const a = createWorkings(moon());
    const b = createWorkings(moon({ id: 'E:1,0:3:2:2', seed: 987654321n, type: 'icy' }));
    expect(a.mesh.isMesh).toBe(true);
    expect(a.mesh.scale.x).toBe(12);
    expect(a.mesh.material).toBe(b.mesh.material);
    expect(a.mesh.material.isMeshStandardMaterial).toBe(true);
    expect(a.mesh.material.onBeforeCompile.toString()).toBe(new a.mesh.material.constructor().onBeforeCompile.toString());
    for (const k of ['position', 'normal', 'color', 'uv']) expect(a.mesh.geometry.attributes[k], k).toBeDefined();
    expect(a.tris).toBeLessThan(3200);
    // (many small things: a camp's rigs, tanks, pipes and pit, never a few slabs)
    expect(a.tris).toBeGreaterThan(600);
    a.dispose();
    b.dispose();
  });
  it('stands every rig on the skin and keeps the ring inside the park', () => {
    const w = createWorkings(moon());
    const p = w.mesh.geometry.attributes.position;
    let least = Infinity;
    let most = 0;
    for (let i = 0; i < p.count; i++) {
      const d = Math.hypot(p.getX(i), p.getY(i), p.getZ(i));
      least = Math.min(least, d);
      most = Math.max(most, d);
    }
    // (a footing sinks a little into the skin, nothing hangs inside the moon; the ring's edge is under 1.9 radii)
    expect(least).toBeGreaterThan(0.96);
    expect(most).toBeLessThan(1.9);
    w.dispose();
  });
  it('lights only the lamps: their corners on the map’s white texel, the rest on its black', () => {
    const m = moon();
    const w = createWorkings(m);
    const uv = w.mesh.geometry.attributes.uv;
    let lamps = 0;
    for (let i = 0; i < uv.count; i++) if (uv.getX(i) > 0.5) lamps++;
    // (an octahedron a lamp: eight faces, three corners each)
    expect(lamps).toBe(workingsOf(m).rigs.filter((r) => r.lamp).length * 24);
    expect([...w.mesh.material.emissiveMap.image.data]).toEqual([0, 0, 0, 255, 255, 255, 255, 255]);
    w.dispose();
  });
  it('draws a thinner ring on a phone’s tier, and is shown only from near', () => {
    const m = moon();
    expect(createWorkings(m, { tier: 'low' }).tris).toBeLessThan(createWorkings(m, { tier: 'high' }).tris);
    const w = createWorkings(m);
    expect(w.mesh.visible).toBe(true);
    w.show(false);
    expect(w.mesh.visible).toBe(false);
    // (a rig a tenth of a radius tall at most: nearer than this it is a few pixels and more)
    expect(WORKINGS_SHOW).toBeGreaterThan(15);
    expect(WORKINGS_SHOW).toBeLessThanOrEqual(30);
  });
});

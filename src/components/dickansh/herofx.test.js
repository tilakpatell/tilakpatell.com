import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ROW, createFxPool, makeFx, packLive, packStatic } from './herofx';

const spec = (o) => ({ count: 10, kind: 'fall', shape: 'petal', size: 0.2, from: () => [1, 2, 3], color: () => 0xff0000, box: [4, 5, 6], rate: 1.5, ...o });

describe('the party’s sparks, in a pool', () => {
  it('packs a system’s numbers as makeFx gives them its uniforms', () => {
    const s = spec({ dir: [0, 2, 0], wind: [0.5, 0, 0.25], life: 3, groups: 5 });
    const out = new Float32Array(16);
    packStatic(out, 0, s);
    const u = makeFx(s).uniforms;
    expect([...out.slice(0, 4)]).toEqual([u.box.value.x, u.box.value.y, u.box.value.z, u.rate.value]);
    expect([...out.slice(4, 8)]).toEqual([u.dir.value.x, u.dir.value.y, u.dir.value.z, u.life.value]);
    expect([...out.slice(8, 12)]).toEqual([u.wind.value.x, u.wind.value.y, u.wind.value.z, u.groups.value].map(Math.fround));
    expect([...out.slice(12, 15)]).toEqual([u.kind.value, u.shape.value, Math.fround(u.size.value)]);
  });

  it('says when what moves has changed, and only then', () => {
    const pool = createFxPool();
    const h = pool.add(spec());
    const out = new Float32Array(8);
    expect(packLive(out, 0, h)).toBe(true);
    expect(packLive(out, 0, h)).toBe(false);
    h.points.position.set(0.3, 1.7, -2.1);
    h.points.rotation.y = 0.7;
    expect(packLive(out, 0, h)).toBe(true);
    expect(packLive(out, 0, h)).toBe(false); // (a float32 copy is the same next time round)
    h.fire(12.5);
    h.points.visible = false;
    expect(packLive(out, 0, h)).toBe(true);
    expect([...out]).toEqual([0.3, 1.7, -2.1, 0.7, 12.5, 1, 0, 0].map(Math.fround));
  });

  it('draws every system in two draws, one that blends and one that adds light', () => {
    const pool = createFxPool();
    const group = new THREE.Group();
    const hs = [pool.add(spec()), pool.add(spec({ additive: true, count: 7 })), pool.add(spec({ count: 3 })), pool.add(spec({ additive: true, count: 0 }))];
    pool.build(group);
    const points = group.children.filter((o) => o.isPoints);
    expect(points).toHaveLength(2);
    const [blend, light] = points;
    expect(blend.material.blending).toBe(THREE.NormalBlending);
    expect(light.material.blending).toBe(THREE.AdditiveBlending);
    expect(blend.geometry.attributes.aSys.count).toBe(13);
    expect(light.geometry.attributes.aSys.count).toBe(7);
    // (each point knows its system's row, and the rows are as many as the systems)
    expect(new Set(blend.geometry.attributes.aSys.array)).toEqual(new Set([0, 2]));
    expect(new Set(light.geometry.attributes.aSys.array)).toEqual(new Set([1]));
    const tex = blend.material.uniforms.params.value;
    expect([tex.image.width, tex.image.height]).toEqual([ROW, hs.length]);
    // (a stand-in moved, the picture is sent again)
    const v = tex.version;
    pool.update(1);
    expect(tex.version).toBe(v);
    hs[2].points.position.x = 5;
    pool.update(2);
    expect(tex.version).toBeGreaterThan(v);
    expect(tex.image.data[2 * ROW * 4 + 16]).toBe(5);
    pool.dispose();
    expect(group.children.filter((o) => o.isPoints)).toHaveLength(0);
  });
});

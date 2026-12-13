import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { COLUMNS_A_FRAME, createChunks, nearestFirst, sameSection } from './chunks.js';
import { STRIDE } from '../rules/mesher.js';

const quads = (n, v = 1) => ({ data: new Uint16Array(n * 4 * STRIDE).fill(v), count: n * 4 });

describe('Minecraft chunks, a section that came back the same', () => {
  it('the same vertices are the same section, whatever their arrays', () => {
    expect(sameSection({ opaque: quads(2) }, { opaque: quads(2), cutout: null })).toBe(true);
    expect(sameSection(null, null)).toBe(true);
    expect(sameSection(null, { opaque: null })).toBe(true);
  });

  it('a count, a byte or a pass that differs is a change', () => {
    expect(sameSection({ opaque: quads(2) }, { opaque: quads(3) })).toBe(false);
    const b = quads(2);
    b.data[5] = 9;
    expect(sameSection({ opaque: quads(2) }, { opaque: b })).toBe(false);
    expect(sameSection({ opaque: quads(2) }, { opaque: quads(2), water: quads(1) })).toBe(false);
    expect(sameSection(null, { cutout: quads(1) })).toBe(false);
  });
});

describe('Minecraft chunks, the nearest first', () => {
  it('orders columns by their middles’ distance and keeps n', () => {
    expect(nearestFirst(['3,0', '0,0', '-1,0', '0,2'], 8, 8, 3)).toEqual(['0,0', '-1,0', '0,2']);
    expect(nearestFirst(new Set(['5,5', '1,1']), 24, 24, 4)).toEqual(['1,1', '5,5']);
  });
});

describe('Minecraft chunks, a flush', () => {
  const make = () => {
    const scene = new THREE.Scene();
    const m = new THREE.MeshBasicMaterial();
    return createChunks(scene, { materials: { opaque: m, cutout: m, water: m } });
  };

  it('a section set again the same leaves its column unbuilt', () => {
    const chunks = make();
    chunks.setMesh(0, 0, 4, { opaque: quads(2) });
    chunks.flush();
    const mesh = chunks.group.children[0];
    chunks.setMesh(0, 0, 4, { opaque: quads(2) });
    expect(chunks.stats().dirty).toBe(0);
    chunks.flush();
    expect(chunks.group.children[0]).toBe(mesh);
    chunks.setMesh(0, 0, 4, { opaque: quads(3) });
    expect(chunks.stats().dirty).toBe(1);
  });

  it('builds a few columns a frame, the nearest first, the rest at the next', () => {
    const chunks = make();
    const n = COLUMNS_A_FRAME + 3;
    for (let cx = 0; cx < n; cx++) chunks.setMesh(cx, 0, 0, { opaque: quads(1) });
    chunks.flush(n * 16, 8);
    expect(chunks.stats()).toMatchObject({ meshes: COLUMNS_A_FRAME, dirty: 3 });
    // (the far end, where the eye is, came first)
    expect(chunks.group.children.map((m) => m.position.x / 16).sort((a, b) => a - b)).toEqual([3, 4, 5, 6]);
    chunks.flush(n * 16, 8);
    expect(chunks.stats()).toMatchObject({ meshes: n, dirty: 0 });
  });
});

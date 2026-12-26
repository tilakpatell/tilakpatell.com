import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { UNIVERSE, fullSector } from '../../expanse/shared/gen';
import { createCometDrawer, parseNucleus, parseTail } from './cometDrawer';

// (comet_nucleus.py's layout: counts, points, int8 normals padded to 4, triangles)
function meshBin(points, normals, tris) {
  const np = points.length / 3;
  const pad = (4 - ((np * 3) % 4)) % 4;
  const buf = new ArrayBuffer(8 + np * 12 + np * 3 + pad + tris.length * 4);
  new Uint32Array(buf, 0, 2).set([np, tris.length / 3]);
  new Float32Array(buf, 8, np * 3).set(points);
  new Int8Array(buf, 8 + np * 12, np * 3).set(normals.map((c) => Math.round(c * 127)));
  new Uint32Array(buf, 8 + np * 12 + np * 3 + pad, tris.length).set(tris);
  return buf;
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('the comets near the ship, photoreal', () => {
  it('reads Houdini’s nucleus and tail as written', () => {
    const geo = parseNucleus(meshBin([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 0, -1], [0, 1, 2, 0, 2, 3]));
    expect(geo.getAttribute('position').count).toBe(4);
    expect(geo.getAttribute('normal').getX(1)).toBeCloseTo(1, 6);
    expect(geo.getAttribute('normal').getZ(3)).toBeCloseTo(-1, 6);
    expect(Array.from(geo.getIndex().array)).toEqual([0, 1, 2, 0, 2, 3]);
    expect(parseTail(new Float32Array([1, 2, 3, 4, 5, 6]).buffer).length).toBe(6);
  });
  it('makes a comet as one comes near and lets it go as it leaves, its tail once the bakes come', async () => {
    const row = fullSector(UNIVERSE, 0, 0, 0).extras.comet[0];
    const group = new THREE.Group();
    const grains = new Float32Array([0.01, 0, 0, 1, 0.5, 1, 0.05, 0.01, 0, 3, 0.05, 10]);
    const d = createCometDrawer(group, { load: async () => ({ grains, reach: 0.05, nucleus: null }) });
    const camera = new THREE.PerspectiveCamera();
    d.update([{ row, at: row.at, size: row.size }], camera, 1000);
    expect(d.shown()).toBe(1);
    expect(group.children.length).toBe(1);
    await flush();
    d.update([{ row, at: row.at, size: row.size }], camera, 1000);
    const made = group.children[0];
    expect(made.getObjectByName('comet-dust')).toBeTruthy();
    // (lit by its star, the way to it from the head)
    const sun = made.getObjectByName('comet-coma').material.uniforms.uSun.value;
    expect(sun.length()).toBeCloseTo(1, 6);
    d.update([], camera, 1000);
    expect(group.children.length).toBe(0);
    d.dispose();
  });
  it('draws the coma alone if the bakes never come', async () => {
    const row = fullSector(UNIVERSE, 0, 0, 0).extras.comet[0];
    const group = new THREE.Group();
    const d = createCometDrawer(group, { load: async () => Promise.reject(new Error('down')) });
    d.update([{ row }], null, 0);
    await flush();
    d.update([{ row }], null, 0);
    expect(group.children[0].getObjectByName('comet-coma')).toBeTruthy();
    expect(group.children[0].getObjectByName('comet-dust')).toBeFalsy();
    d.dispose();
  });
});

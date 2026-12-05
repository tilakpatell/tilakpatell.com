import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

// (what the far crown is made with, caught: puffsNodes' own drawing needs a renderer)
const made = [];
vi.mock('./puffsNodes', () => ({ puffFor: (tones) => (made.push(tones), { geometry: new THREE.BufferGeometry(), material: new THREE.MeshBasicMaterial() }) }));
const { loadKit } = await import('./kitNodes');

const RED = [
  [0.34, 0.0075, 0.0075],
  [0.43, 0.0096, 0.0096],
];
const manifest = { models: { Bush: { file: 'a.glb', radius: 1, height: 1, kind: 'bush', tones: RED } }, materials: { Leaves_Twisted: { wind: 'shrub', leaf: true } } };
const tint = { Leaves_Twisted: { recolour: '#26381f' } };

describe('a far crown in its leaves’ recolour (`crowns`)', () => {
  it('keeps the manifest’s tones without `crowns`, and takes the tint’s leaf recolour with it', async () => {
    made.length = 0;
    const plain = loadKit('test', { manifest, tint, load: () => ({ scene: new THREE.Group() }) });
    await plain.manifest;
    plain.puff('Bush');
    expect(made[0]).toEqual(RED);
    const round = loadKit('test', { manifest, tint, crowns: {}, load: () => ({ scene: new THREE.Group() }) });
    await round.manifest;
    round.puff('Bush');
    const c = new THREE.Color('#26381f').multiplyScalar(1.5);
    expect(made[1][0][0]).toBeCloseTo(c.r, 5);
    expect(made[1][0][1]).toBeCloseTo(c.g, 5);
    expect(made[1][1][1]).toBeCloseTo(c.g * 1.27, 5);
    // (green, not the kit's red)
    expect(made[1][0][1]).toBeGreaterThan(made[1][0][0]);
    // (a tint with no leaf recolour: the manifest's, as before)
    const none = loadKit('test', { manifest, tint: { Bark: { recolour: '#000000' } }, crowns: {}, load: () => ({ scene: new THREE.Group() }) });
    await none.manifest;
    none.puff('Bush');
    expect(made[2]).toEqual(RED);
    for (const k of [plain, round, none]) k.dispose();
  });
});

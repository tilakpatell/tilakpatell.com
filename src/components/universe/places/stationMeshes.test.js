import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FINE } from '../../../lib/three/hull/build';
import { DETAIL, FAR, FINE_READ, SHADOW, stationMeshes } from './stationMeshes';
import { GRIME, HullMaterial } from '../../../lib/three/hull/materials';

// (the hull's materials without their maps: a slot each)
const materials = async () => Object.fromEntries(['plating', 'worn', 'dark', 'bay', 'rock', 'pane'].map((s) => [s, new THREE.MeshStandardMaterial()]).concat(['glow', 'blink'].map((s) => [s, new THREE.MeshBasicMaterial()])));

describe('a planned station’s meshes', () => {
  it('is one instanced mesh a slot and one for its rock, hidden and empty till drawn, each tinted by instance', async () => {
    const cut = await stationMeshes('st-own-mining', { level: 'high', max: 4, materials });
    const names = cut.meshes.map((m) => m.name.split(':')[1]).sort();
    expect(names).toEqual(['bay', 'blink', 'dark', 'glints', 'glow', 'plating', 'rock', 'rows', 'worn']);
    for (const m of cut.meshes) {
      expect(m.isInstancedMesh).toBe(true);
      expect([m.count, m.visible, m.frustumCulled]).toEqual([0, false, false]);
      expect(m.instanceColor.count).toBe(4);
      if (!m.name.endsWith(':glints')) expect(m.geometry.attributes.uv.count).toBe(m.geometry.attributes.position.count); // (the glints are points of light: no map)
    }
    expect(cut.blink.name).toBe('st-own-mining:blink');
    // (its own materials: one station model's blink is not another's)
    const again = await stationMeshes('st-own-mining', { level: 'high', max: 4, materials });
    expect(again.blink.material).not.toBe(cut.blink.material);
    cut.dispose();
    again.dispose();
  });

  it('throws the key’s shadow from its hull and its rock and takes it there and in its bay; glass and lamps neither', async () => {
    const cut = await stationMeshes('st-own-mining', { level: 'high', max: 1, materials });
    const role = Object.fromEntries(cut.meshes.map((m) => [m.name.split(':')[1], [m.castShadow, m.receiveShadow]]));
    expect(role).toEqual({ plating: [true, true], worn: [true, true], dark: [true, true], rock: [true, true], bay: [false, true], rows: [false, false], glints: [false, false], glow: [false, false], blink: [false, false] });
    expect(SHADOW.cast).not.toContain('room');
    expect(SHADOW.receive).not.toContain('room');
    cut.dispose();
  });

  it('is weathered as its family is: the worked stations the grubbiest, the Curve’s the cleanest', async () => {
    const hull = async () => ({ plating: new HullMaterial(), glow: new THREE.MeshBasicMaterial() });
    const grimeOf = async (model) => (await stationMeshes(model, { level: 'low', max: 1, materials: hull })).meshes.find((m) => m.name.endsWith(':plating')).material.grime.value;
    expect(await grimeOf('st-sw-mining')).toBe(GRIME.sw);
    expect(await grimeOf('st-own-mining')).toBe(GRIME.own);
    expect(await grimeOf('st-rm-mining')).toBe(GRIME.rm);
    // (and read again finer close to, not in the far cut, where no eye is near)
    const fineOf = async (far) => (await stationMeshes('st-sw-mining', { level: 'low', far, max: 1, materials: hull })).meshes.find((m) => m.name.endsWith(':plating')).material.fine;
    expect(await fineOf(false)).toBe(FINE_READ);
    expect(await fineOf(true)).toBe(0);
  });

  it('is the same station lighter at each level down, and lighter still far off', async () => {
    expect(DETAIL.high).toBe(1);
    expect(DETAIL.ultra).toBe(1);
    expect(DETAIL.mid).toBeLessThan(DETAIL.high);
    expect(DETAIL.low).toBeLessThan(DETAIL.mid);
    expect(DETAIL.low).toBeGreaterThanOrEqual(FINE); // (Low draws the same parts: only fewer segments round)
    expect(FAR).toBeLessThan(DETAIL.low);
    const tris = async (o) => {
      const cut = await stationMeshes('st-own-mining', { materials, ...o });
      const n = cut.meshes.reduce((a, m) => a + (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3, 0);
      cut.dispose();
      return n;
    };
    const [high, mid, low, far] = [await tris({ level: 'high' }), await tris({ level: 'mid' }), await tris({ level: 'low' }), await tris({ level: 'high', far: true })];
    expect(mid).toBeLessThan(high);
    expect(low).toBeLessThan(mid);
    expect(far).toBeLessThan(low);
  });

  it('takes its plan from whoever builds it, and is nothing for a model with no plan', async () => {
    expect(await stationMeshes('st-nobody', { materials })).toBe(null);
    let asked = null;
    const cut = await stationMeshes('st-own-mining', { level: 'mid', materials, build: async (model, o) => ((asked = [model, o.detail]), null) });
    expect(asked).toEqual(['st-own-mining', DETAIL.mid]);
    expect(cut).toBe(null);
  });
});

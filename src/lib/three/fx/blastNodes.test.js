import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as glsl from '../explosions';
import * as nodes from './blastNodes';

const META = { name: 'vacuum-fighter-1', frames: 48, fps: 30, cols: 7, rows: 7, halfWidth: 1.6, light: 1, motion: 0.01, top: 1.6, curve: { heat: Array.from({ length: 48 }, (_, i) => Math.max(0, 1 - i / 20)), temp: Array.from({ length: 48 }, (_, i) => Math.max(0, 1 - i / 30)) } };
const LIBRARY = { vacuum: { fighter: [1], freighter: [], section: [] } };
const load = () => Promise.resolve({ pos: new THREE.Texture(), neg: new THREE.Texture(), mv: new THREE.Texture(), meta: META });
const KEYS = ['transparent', 'depthWrite', 'premultipliedAlpha', 'blending', 'blendSrc', 'blendDst', 'toneMapped'];

describe('blastNodes, the twin of explosions', () => {
  it('the same blasts and sparks: node materials, the same flags and uniforms, played the same', async () => {
    const a = glsl.createExplosions({ parent: new THREE.Group(), load, library: LIBRARY, pool: 2 });
    const b = nodes.createExplosions({ parent: new THREE.Group(), load, library: LIBRARY, pool: 2 });
    await Promise.all([a.ready, b.ready]);
    const [ma, mb] = [a, b].map((fx) => fx.meshes.find((m) => m.name === 'blast').material);
    const [sa, sb] = [a, b].map((fx) => fx.meshes.find((m) => m.name === 'blast-sparks').material);
    expect(mb.isNodeMaterial).toBe(true);
    expect(sb.isNodeMaterial).toBe(true);
    for (const k of KEYS) {
      expect(mb[k]).toBe(ma[k]);
      expect(sb[k]).toBe(sa[k]);
    }
    expect(Object.keys(mb.uniforms).sort()).toEqual(Object.keys(ma.uniforms).sort());
    expect(Object.keys(sb.uniforms).sort()).toEqual(Object.keys(sa.uniforms).sort());
    for (const fx of [a, b]) {
      fx.burst(new THREE.Vector3(1, 2, 3), 0.5, [1, 0.5, 0.2]);
      fx.update(0.3);
    }
    for (const k of ['uK', 'uRadius', 'uFade', 'uSelf', 'uLightTop', 'uScaleA', 'uScaleB', 'uHalf']) expect(mb.uniforms[k].value).toBeCloseTo(ma.uniforms[k].value, 6);
    for (const k of ['uTileA', 'uTileB', 'uSpin']) expect(mb.uniforms[k].value.toArray()).toEqual(ma.uniforms[k].value.toArray());
    expect(mb.uniforms.uPos.value).toBeInstanceOf(THREE.Texture);
    expect(b.glows()).toEqual(a.glows());
    a.dispose();
    b.dispose();
  });
});

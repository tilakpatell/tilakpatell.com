import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import * as glsl from './matcap';
import * as nodes from './matcapNodes';
import { wind } from './foliageNodes';
import { disposeTree } from './stage3dNodes';

describe('matcapNodes, the twin of matcap', () => {
  it('the same key for a light', () => {
    const sun = new THREE.DirectionalLight(0xffeedd, 2);
    sun.position.set(1, 2, 0);
    const lights = { sun, hemi: new THREE.HemisphereLight(0xaaccff, 0x332211, 0.5) };
    expect(nodes.matcapKey({ roughness: 0.4 }, lights)).toBe(glsl.matcapKey({ roughness: 0.4 }, lights));
  });

  it('keeps the renderer’s baked matcap alive when a chapter releases its materials', () => {
    const renderer = { setRenderTarget() {}, render() {} };
    const map = new THREE.Texture();
    const material = new THREE.MeshStandardMaterial({ map });
    const chapter = nodes.matcapFor(material, renderer, {});
    const baked = chapter.matcap.renderTarget;
    const textureDisposed = vi.fn();
    const targetDisposed = vi.fn();
    const mapDisposed = vi.fn();
    baked.texture.addEventListener('dispose', textureDisposed);
    baked.addEventListener('dispose', targetDisposed);
    map.addEventListener('dispose', mapDisposed);

    disposeTree(new THREE.Mesh(new THREE.PlaneGeometry(), chapter));

    expect(mapDisposed).toHaveBeenCalledOnce();
    expect(textureDisposed).not.toHaveBeenCalled();
    expect(targetDisposed).not.toHaveBeenCalled();
    expect(nodes.bakeMatcap(renderer, material, {})).toBe(baked.texture);
    nodes.disposeMatcaps(renderer);
    expect(targetDisposed).toHaveBeenCalledOnce();
  });

  it('a lit material as a matcap node material, its look and its hooks kept; one that glows as it was', () => {
    const fake = { setRenderTarget() {}, getRenderTarget: () => null, render() {} };
    const m = wind(new THREE.MeshStandardMaterial({ color: 0x336699, side: THREE.DoubleSide, name: 'leaf' }), { kind: 'shrub' });
    const out = nodes.matcapFor(m, fake, {});
    expect(out.isMeshMatcapNodeMaterial).toBe(true);
    expect(out.color.getHex()).toBe(0x336699);
    expect(out.side).toBe(THREE.DoubleSide);
    expect(out.setupPosition).toBe(m.setupPosition);
    expect(out.customProgramCacheKey).toBe(m.customProgramCacheKey);
    const glow = new THREE.MeshStandardMaterial({ emissive: 0xff0000 });
    expect(nodes.matcapFor(glow, fake, {})).toBe(glow);
    nodes.disposeMatcaps(fake);
  });
});

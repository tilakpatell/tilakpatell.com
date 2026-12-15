import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { OCCLUSION, createOcclusion, occludes } from './stageOcclusion';

const box = new THREE.BoxGeometry();
const mesh = (m) => new THREE.Mesh(box, m);

describe('what blocks light, as the occlusion pass sees it', () => {
  it('a solid mesh does', () => {
    expect(occludes(mesh(new THREE.MeshStandardMaterial()))).toBe(true);
    expect(occludes(new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial(), 4))).toBe(true);
  });

  it('a cut-out, a see-through thing, a shader of its own or one that writes no depth does not', () => {
    expect(occludes(mesh(new THREE.MeshStandardMaterial({ alphaTest: 0.5 })))).toBe(false);
    expect(occludes(mesh(new THREE.MeshStandardMaterial({ alphaHash: true })))).toBe(false);
    expect(occludes(mesh(new THREE.MeshBasicMaterial({ transparent: true })))).toBe(false);
    expect(occludes(mesh(new THREE.ShaderMaterial()))).toBe(false);
    expect(occludes(mesh(new THREE.MeshBasicMaterial({ depthWrite: false })))).toBe(false);
    // (one such material among several is enough)
    expect(occludes(mesh([new THREE.MeshStandardMaterial(), new THREE.MeshStandardMaterial({ alphaTest: 0.5 })]))).toBe(false);
  });

  it('points, lines and sprites do not', () => {
    expect(occludes(new THREE.Points(box))).toBe(false);
    expect(occludes(new THREE.Line(box))).toBe(false);
    expect(occludes(new THREE.Sprite())).toBe(false);
  });
});

describe('the stage’s occlusion pass', () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();

  it('works at half the composer’s size', () => {
    const pass = createOcclusion(scene, camera);
    pass.setSize(1441, 900);
    expect([pass.gtaoRenderTarget.width, pass.gtaoRenderTarget.height]).toEqual([721, 450]);
    expect([pass.normalRenderTarget.width, pass.normalRenderTarget.height]).toEqual([721, 450]);
    pass.dispose();
  });

  it('blends over the picture where it is (no swap) and takes a scene’s numbers', () => {
    const pass = createOcclusion(scene, camera, { radius: 2, intensity: 0.5 });
    expect(pass.needsSwap).toBe(false);
    expect(pass.gtaoMaterial.uniforms.radius.value).toBe(2);
    expect(pass.blendIntensity).toBe(0.5);
    expect(pass.gtaoMaterial.defines.SAMPLES).toBe(OCCLUSION.samples);
    pass.dispose();
  });

  it('leaves out of its normals what blocks no light, and puts it back after', () => {
    const s = new THREE.Scene();
    const solid = mesh(new THREE.MeshStandardMaterial());
    const leaves = mesh(new THREE.MeshStandardMaterial({ alphaTest: 0.5 }));
    const glass = mesh(new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.3 }));
    s.add(solid, leaves, glass);
    const pass = createOcclusion(s, camera);
    expect(pass.hidden()).toEqual([leaves, glass]);
    pass._overrideVisibility();
    expect([solid.visible, leaves.visible, glass.visible]).toEqual([true, false, false]);
    pass._restoreVisibility();
    expect([solid.visible, leaves.visible, glass.visible]).toEqual([true, true, true]);
    pass.dispose();
  });

  it('takes a share of the composer’s size, and keeps it when told a new one', () => {
    const pass = createOcclusion(scene, camera, { share: 1 });
    pass.setSize(1440, 900);
    expect([pass.gtaoRenderTarget.width, pass.gtaoRenderTarget.height]).toEqual([1440, 900]);
    pass.tune({ share: 0.5 });
    expect([pass.gtaoRenderTarget.width, pass.gtaoRenderTarget.height]).toEqual([720, 450]);
    pass.dispose();
  });

  it('leaves out a scene’s own list too, whatever its material, and puts it back after', () => {
    const s = new THREE.Scene();
    const solid = mesh(new THREE.MeshStandardMaterial());
    const dust = mesh(new THREE.MeshStandardMaterial());
    s.add(solid, dust);
    const pass = createOcclusion(s, camera, { hide: [dust] });
    pass._overrideVisibility();
    expect([solid.visible, dust.visible]).toEqual([true, false]);
    pass._restoreVisibility();
    expect(dust.visible).toBe(true);
    pass.dispose();
  });
});

import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createDepthMask, maskable } from './depthMask';

const box = (size, mat = new THREE.MeshStandardMaterial(), at = [0, 0, -1]) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), mat);
  m.position.set(...at);
  m.updateMatrixWorld();
  return m;
};
const eye = new THREE.Vector3();

describe('maskable', () => {
  it('takes a big opaque mesh and leaves a small one', () => {
    expect(maskable(box(0.5), eye, 0.08)).toBe(true);
    expect(maskable(box(0.02), eye, 0.08)).toBe(false);
    // (anything round the camera is big)
    expect(maskable(box(0.02, undefined, [0, 0, 0]), eye, 0.08)).toBe(true);
    // (and with no camera, any size)
    expect(maskable(box(0.02), null)).toBe(true);
  });
  it('reads the size with the mesh’s scale', () => {
    const m = box(0.02);
    m.scale.setScalar(40);
    m.updateMatrixWorld();
    expect(maskable(m, eye, 0.08)).toBe(true);
  });
  it('leaves out whatever might be seen through, or might not be drawn where its shape is', () => {
    const see = (o) => maskable(box(0.5, new THREE.MeshStandardMaterial(o)), eye);
    expect(see({ transparent: true })).toBe(false);
    expect(see({ opacity: 0.5 })).toBe(false);
    expect(see({ alphaTest: 0.5 })).toBe(false);
    expect(see({ alphaMap: new THREE.Texture() })).toBe(false);
    expect(see({ depthWrite: false })).toBe(false);
    expect(see({ colorWrite: false })).toBe(false);
    expect(see({ visible: false })).toBe(false);
    expect(see({ displacementMap: new THREE.Texture() })).toBe(false);
  });
  it('leaves out a shader of its own unless it says it’s safe', () => {
    const own = new THREE.MeshToonMaterial();
    own.onBeforeCompile = () => {};
    expect(maskable(box(0.5, own), eye)).toBe(false);
    own.userData.maskSafe = true;
    expect(maskable(box(0.5, own), eye)).toBe(true);
    expect(maskable(box(0.5, new THREE.ShaderMaterial()), eye)).toBe(false);
  });
  it('leaves out lines, sprites, many materials and what asks not to be', () => {
    expect(maskable(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), new THREE.LineBasicMaterial()), eye)).toBe(false);
    expect(maskable(new THREE.Sprite(new THREE.SpriteMaterial()), eye)).toBe(false);
    const many = box(0.5);
    many.material = [new THREE.MeshStandardMaterial(), new THREE.MeshStandardMaterial()];
    expect(maskable(many, eye)).toBe(false);
    const no = box(0.5);
    no.userData.noMask = true;
    expect(maskable(no, eye)).toBe(false);
  });
});

// a renderer that records what it was asked to draw: each mesh the camera's
// layers let through, with the material it had then
const recorder = () => {
  const draws = [];
  const r = {
    autoClear: true,
    shadowMap: { autoUpdate: true, needsUpdate: false },
    compileAsync: vi.fn(() => Promise.resolve()),
    render(scene, camera) {
      const seen = [];
      scene.updateMatrixWorld();
      scene.traverseVisible((o) => {
        if (o.isMesh && o.layers.test(camera.layers)) seen.push({ o, material: o.material });
      });
      draws.push({ seen, autoClear: r.autoClear, shadows: r.shadowMap.autoUpdate, camera });
    },
  };
  return { r, draws };
};

describe('createDepthMask', () => {
  const scene = () => {
    const s = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(60, 1.5, 0.05, 100);
    s.add(cam);
    const wall = box(1, new THREE.MeshStandardMaterial({ side: THREE.BackSide }));
    const glass = box(1, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.1 }));
    const knob = box(0.01);
    s.add(wall, glass, knob, new THREE.DirectionalLight());
    return { s, cam, wall, glass, knob };
  };
  it('makes its shaders first, then draws the big opaque parts alone, depth only, on the side each has', async () => {
    const { s, cam, wall, glass } = scene();
    const { r, draws } = recorder();
    const mask = createDepthMask();
    expect(mask.draw(r, s, cam, { near: true })).toBe(false);
    expect(r.compileAsync).toHaveBeenCalledTimes(2);
    await Promise.resolve();
    await Promise.resolve();
    expect(mask.draw(r, s, cam, { near: true })).toBe(true);
    expect(mask.size).toBe(1);
    const [d] = draws;
    expect(d.seen.map((x) => x.o)).toEqual([wall]);
    expect(d.seen[0].material.colorWrite).toBe(false);
    expect(d.seen[0].material.side).toBe(THREE.BackSide);
    // (the near one moves what it draws to the near plane; its own depth is pushed a hair back instead)
    expect(d.seen[0].material.customProgramCacheKey()).toBe('depth-mask-near');
    mask.draw(r, s, cam);
    expect(draws[1].seen[0].material.polygonOffset).toBe(true);
    // what it changed for the draw is put back
    expect(wall.material.type).toBe('MeshStandardMaterial');
    expect(glass.material.transparent).toBe(true);
    expect(r.autoClear).toBe(true);
    expect(r.shadowMap.autoUpdate).toBe(true);
    // (no clear between, no shadow maps drawn for it)
    expect(d.autoClear).toBe(false);
    expect(d.shadows).toBe(false);
    // and the scene's own camera still sees everything as before
    expect(cam.layers.test(wall.layers)).toBe(true);
  });
  it('draws nothing where nothing is big enough', () => {
    const s = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera();
    s.add(box(0.01));
    const { r, draws } = recorder();
    expect(createDepthMask().draw(r, s, cam)).toBe(false);
    expect(draws.length).toBe(0);
  });
  it('lets a part whose material has changed to a see-through one sit the draw out', async () => {
    const { s, cam, wall } = scene();
    const { r, draws } = recorder();
    const mask = createDepthMask();
    mask.draw(r, s, cam);
    await Promise.resolve();
    await Promise.resolve();
    const was = wall.material;
    wall.material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4 });
    mask.draw(r, s, cam);
    expect(draws.at(-1).seen.length).toBe(0);
    wall.material = was;
    mask.draw(r, s, cam);
    expect(draws.at(-1).seen.length).toBe(1);
  });
  it('finds its parts again in a new scene and lets the old ones go', async () => {
    const a = scene();
    const b = scene();
    const { r } = recorder();
    const mask = createDepthMask({ layer: 30 });
    mask.draw(r, a.s, a.cam);
    expect(a.wall.layers.isEnabled(30)).toBe(true);
    mask.draw(r, b.s, b.cam);
    expect(a.wall.layers.isEnabled(30)).toBe(false);
    expect(b.wall.layers.isEnabled(30)).toBe(true);
    mask.dispose();
    expect(b.wall.layers.isEnabled(30)).toBe(false);
  });
});

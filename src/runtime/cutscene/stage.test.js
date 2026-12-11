import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

// the renderer as a stand-in: Node has no WebGL, and what is tested here is what the stage hands it
const gl = vi.hoisted(() => ({ made: null }));
vi.mock('../../lib/three/renderer', () => ({
  createRenderer: vi.fn(() => {
    gl.made = {
      renderer: { render: vi.fn(), compile: vi.fn(), toneMapping: 0, toneMappingExposure: 1 },
      setSize: vi.fn(),
      setRatio: vi.fn(),
      ratio: 1,
      lost: false,
      watch: vi.fn(),
      dispose: vi.fn(),
    };
    return gl.made;
  }),
  precompile: vi.fn(async () => {}),
  uploadTextures: vi.fn(),
}));

const { createStage } = await import('./stage');

// a decoded 1280 × 720 frame as WebCodecs gives one: I420, BT.709 in the limited range
function frame(width = 1280, height = 720) {
  const y = width * height;
  return {
    format: 'I420',
    visibleRect: { x: 0, y: 0, width, height },
    colorSpace: { matrix: 'bt709', primaries: 'bt709', transfer: 'bt709', fullRange: false },
    allocationSize: () => y * 1.5,
    copyTo: async () => [
      { offset: 0, stride: width },
      { offset: y, stride: width / 2 },
      { offset: y * 1.25, stride: width / 2 },
    ],
    close: vi.fn(),
  };
}

const FOV = 52;
const pose = { position: [0, 0, -15], quaternion: [0, 0, 0, 1], camera: { at: [0, 10, 0], look: [0, 10, -10], fov: FOV }, ground: null };
const tan = (deg) => Math.tan((deg * Math.PI) / 360);

// what was drawn last: the backdrop’s cover and the camera it was drawn with
function drawn() {
  const [scene, camera] = gl.made.renderer.render.mock.calls.at(-1);
  const backdrop = scene.children.find((o) => o.renderOrder === -1e6);
  return { cover: backdrop.material.uniforms.uCover.value, camera };
}

describe('the stage', () => {
  afterEach(() => vi.clearAllMocks());

  // (the film cropped as object-fit: cover crops it, and the lens narrowed by the same share, so the
  // ship stays where the film’s camera put it: the share of the film shown, across and up, is the
  // share of its lens the camera’s is)
  it.each([
    ['4:3', 1024, 768, [0.75, 1]],
    ['21:9', 2560, 1080, [1, 0.75]],
  ])('at %s the backdrop’s cover and the camera’s lens agree', async (_, w, h, share) => {
    const stage = createStage({}, { tier: 'high' });
    stage.setSize(w, h, 1);
    await stage.draw(frame(), pose);
    const { cover, camera } = drawn();
    expect(cover.x).toBeCloseTo(share[0], 3);
    expect(cover.y).toBeCloseTo(share[1], 3);
    expect(camera.aspect).toBeCloseTo(w / h, 6);
    expect(tan(camera.fov)).toBeCloseTo(tan(FOV) * cover.y, 6);
    expect(tan(camera.fov) * camera.aspect).toBeCloseTo(tan(FOV) * (1280 / 720) * cover.x, 6);
    stage.dispose();
  });

  it('follows the screen as it changes', async () => {
    const stage = createStage({}, { tier: 'high' });
    stage.setSize(1280, 720, 1);
    await stage.draw(frame(), pose);
    expect(drawn().cover.toArray()).toEqual([1, 1]);
    stage.setSize(1024, 768, 1);
    await stage.draw(null, pose);
    expect(drawn().cover.x).toBeCloseTo(0.75, 6);
    stage.dispose();
  });

  // (the page’s tier sets the ratio, and the stage never asks its renderer to cut it)
  it('never calls the renderer’s watchdog', async () => {
    const stage = createStage({}, { tier: 'mid' });
    stage.setSize(1280, 720, 1);
    for (let i = 0; i < 5; i++) await stage.draw(frame(), pose);
    expect(gl.made.renderer.render).toHaveBeenCalledTimes(5);
    expect(gl.made.watch).not.toHaveBeenCalled();
    stage.dispose();
  });

  // (the hull that shows when it is first drawn: a model mounted over the stand-in hides the stand-in,
  // which stays in the tree)
  it('sizes the shadow by the hull that shows at its first draw', async () => {
    const stage = createStage({}, { tier: 'high' });
    stage.setSize(1280, 720, 1);
    const ship = new THREE.Group();
    const stand = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 4), new THREE.MeshBasicMaterial());
    ship.add(stand);
    stage.setShip(ship);
    // the model comes after setShip: the stand-in hidden, a hull of its own 3 × 1 × 6 on
    stand.visible = false;
    ship.add(new THREE.Mesh(new THREE.BoxGeometry(3, 1, 6), new THREE.MeshBasicMaterial()));
    ship.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 20), new THREE.MeshBasicMaterial({ transparent: true }))); // (its plume)
    await stage.draw(frame(), { ...pose, position: [0, -9, -15], ground: 0 });
    const [scene] = gl.made.renderer.render.mock.calls.at(-1);
    const shadow = scene.getObjectByName('world').children.find((o) => o.isGroup && o.children[0]?.material?.uniforms?.uOpacity);
    expect(shadow.visible).toBe(true);
    const blot = shadow.children[0];
    expect(blot.scale.x / 0.9).toBeCloseTo(3 * blot.scale.y / 6, 6);
    expect(blot.scale.y).toBeGreaterThanOrEqual(6);
    expect(blot.scale.y).toBeLessThan(6 * 1.4 + 1e-6);
    stage.dispose();
  });
});

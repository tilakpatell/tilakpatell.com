import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { MIRROR, createFloorMirror, mirrorCamera } from './floorMirror';

const camera = (pos, look) => {
  const c = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 600);
  c.position.set(...pos);
  c.lookAt(...look);
  c.updateMatrixWorld(true);
  c.updateProjectionMatrix();
  return c;
};
const seenAt = (cam, p) => new THREE.Vector3(...p).project(cam);

describe('the deck as a mirror', () => {
  it('stands the eye as far under the deck as the camera is over it, looking at the reflection of what it looks at', () => {
    const c = camera([2, 1.8, 5], [2, 1.2, -3]);
    const m = mirrorCamera(c, 0);
    expect(m.position.x).toBeCloseTo(2);
    expect(m.position.y).toBeCloseTo(-1.8);
    expect(m.position.z).toBeCloseTo(5);
    const dir = m.getWorldDirection(new THREE.Vector3());
    const want = c.getWorldDirection(new THREE.Vector3());
    expect(dir.x).toBeCloseTo(want.x);
    expect(dir.y).toBeCloseTo(-want.y);
    expect(dir.z).toBeCloseTo(want.z);
    // (a deck that is not at nought: mirrored about its own height)
    expect(mirrorCamera(c, 0.5).position.y).toBeCloseTo(-0.8);
  });

  it('sees a lamp through the point of the deck its reflection lies on, from the camera', () => {
    const c = camera([0, 1.7, 6], [0, 0.4, 0]);
    const m = mirrorCamera(c, 0);
    // a lamp 2.4 m up: its image is 2.4 m under the deck, and the camera sees that image through one point of the deck.
    // The mirror's eye sees the lamp itself through the same point, so the deck there is given the lamp's light
    const lamp = [1, 2.4, -2];
    const eye = c.position;
    const k = eye.y / (eye.y + lamp[1]);
    const onDeck = [eye.x + (lamp[0] - eye.x) * k, 0, eye.z + (lamp[2] - eye.z) * k];
    const a = seenAt(m, lamp);
    const b = seenAt(m, onDeck);
    expect(a.x).toBeCloseTo(b.x, 4);
    expect(a.y).toBeCloseTo(b.y, 4);
  });

  it('draws nothing from under the deck: the near plane lies on it', () => {
    const c = camera([0, 1.7, 6], [0, 0.4, 0]);
    const m = mirrorCamera(c, 0);
    // (over the deck: inside the clip's depth; under it: before the near plane)
    expect(seenAt(m, [0, 1.5, -1]).z).toBeGreaterThan(-1);
    expect(seenAt(m, [0, -0.5, -1]).z).toBeLessThan(-1);
  });

  it('has a level for every device, smaller and less often on the lower ones', () => {
    for (const level of ['low', 'mid', 'high', 'ultra']) {
      expect(MIRROR.scale[level]).toBeGreaterThan(0);
      expect(MIRROR.every[level]).toBeGreaterThanOrEqual(1);
    }
    expect(MIRROR.scale.low).toBeLessThan(MIRROR.scale.high);
    expect(MIRROR.every.low).toBeGreaterThan(MIRROR.every.high);
  });

  it('teaches a deck’s material once, keeping what read its environment before', () => {
    const mirror = createFloorMirror({ y: 0, level: 'high' });
    const m = new THREE.MeshStandardMaterial();
    const calls = [];
    m.onBeforeCompile = () => calls.push('before');
    expect(mirror.teach(m)).toBe(true);
    expect(mirror.teach(m)).toBe(false);
    const shader = { uniforms: {}, vertexShader: '#include <common>\nvoid main() {\n#include <project_vertex>\n}', fragmentShader: '#include <common>\n#include <envmap_physical_pars_fragment>\nvoid main() {\n}' };
    m.onBeforeCompile(shader, null);
    expect(calls).toEqual(['before']);
    expect(shader.uniforms.uMirror.value).toBe(mirror.target.texture);
    expect(shader.vertexShader).toContain('vMirrorUv = uMirrorMatrix * modelMatrix');
    expect(shader.fragmentShader).toContain('vec3 getIBLRadianceEnv(');
    expect(shader.fragmentShader.match(/vec3 getIBLRadiance\(/g)).toHaveLength(1); // (its own, in the old one's name)
    expect(m.customProgramCacheKey()).toContain('deckMirror');
    mirror.dispose();
  });
});

// a renderer as far as the mirror reads one: its frame count, its buffer's size, its target, its draw
const rendererOf = (w = 3840, h = 2160) => {
  const r = {
    info: { render: { frame: 0 } },
    getDrawingBufferSize: (v) => v.set(w, h),
    target: null,
    getRenderTarget: () => r.target,
    setRenderTarget: (t) => {
      r.target = t;
    },
    render: vi.fn(),
    xr: { enabled: false },
    shadowMap: { autoUpdate: true },
    autoClear: true,
    state: { buffers: { depth: { setMask: () => {} } } },
  };
  return r;
};
const deckOf = () => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(10, 30), new THREE.MeshStandardMaterial());
  m.rotation.x = -Math.PI / 2;
  m.updateMatrixWorld(true);
  return m;
};
// a frame drawn: the renderer's count on, and each deck drawn in it
const drawn = (r, decks, scene, cam) => {
  r.info.render.frame += 1;
  for (const d of decks) d.onBeforeRender(r, scene, cam, null, d.material, null);
};

describe('the deck as a mirror taken only when it is seen and would differ', () => {
  it('is taken at a share of the picture by level, held to 960 × 540, the eye standing still one draw in four', () => {
    expect(MIRROR.scale).toEqual({ low: 0.25, mid: 0.35, high: 0.45, ultra: 0.5 });
    expect(MIRROR.max).toEqual([960, 540]);
    expect(MIRROR.idle).toBe(4);
  });

  it('is held to its cap at 4K Ultra, and at its share where that is less', () => {
    const r = rendererOf();
    const mirror = createFloorMirror({ y: 0, level: 'ultra' });
    const deck = deckOf();
    mirror.watch(deck);
    drawn(r, [deck], new THREE.Scene(), camera([0, 1.7, 8], [0, 0.6, 0]));
    expect([mirror.target.width, mirror.target.height]).toEqual([960, 540]);
    expect(r.render).toHaveBeenCalledTimes(1);
    mirror.dispose();
    const low = createFloorMirror({ y: 0, level: 'low' });
    const lowDeck = deckOf();
    low.watch(lowDeck);
    drawn(rendererOf(1920, 1080), [lowDeck], new THREE.Scene(), camera([0, 1.7, 8], [0, 0.6, 0]));
    expect([low.target.width, low.target.height]).toEqual([480, 270]);
    low.dispose();
  });

  it('is not taken from under the deck, nor looking up away from it, nor with no deck in sight', () => {
    const r = rendererOf();
    const mirror = createFloorMirror({ y: 0, level: 'high' });
    const deck = deckOf();
    mirror.watch(deck);
    const scene = new THREE.Scene();
    drawn(r, [deck], scene, camera([0, -0.5, 8], [0, -0.5, 0]));
    drawn(r, [deck], scene, camera([0, 1.7, 8], [0, 60, 7]));
    drawn(r, [deck], scene, camera([0, 1.7, 40], [0, 1.7, 80]));
    expect(r.render).not.toHaveBeenCalled();
    expect(mirror.uniforms.uMirrorOn.value).toBe(0);
    mirror.dispose();
  });

  it('is not taken for a pass in one material, nor twice a frame however many decks are drawn', () => {
    const r = rendererOf();
    const mirror = createFloorMirror({ y: 0, level: 'high' });
    const a = deckOf(), b = deckOf();
    mirror.watch(a);
    mirror.watch(b);
    const scene = new THREE.Scene();
    scene.overrideMaterial = new THREE.MeshNormalMaterial();
    drawn(r, [a, b], scene, camera([0, 1.7, 8], [0, 0.6, 0]));
    expect(r.render).not.toHaveBeenCalled();
    scene.overrideMaterial = null;
    drawn(r, [a, b], scene, camera([0, 1.7, 8], [0, 0.6, 0]));
    expect(r.render).toHaveBeenCalledTimes(1);
    // (the decks themselves out of their own reflection, and back after it)
    expect([a.visible, b.visible]).toEqual([true, true]);
    mirror.dispose();
  });

  it('is taken every frame while the eye moves, one in MIRROR.idle while it stands', () => {
    const r = rendererOf();
    const mirror = createFloorMirror({ y: 0, level: 'high' });
    const deck = deckOf();
    mirror.watch(deck);
    const scene = new THREE.Scene();
    const cam = camera([0, 1.7, 8], [0, 0.6, 0]);
    for (let i = 0; i < 8; i++) drawn(r, [deck], scene, cam);
    expect(r.render).toHaveBeenCalledTimes(2);
    r.render.mockClear();
    for (let i = 0; i < 5; i++) {
      cam.position.z -= 0.1;
      cam.updateMatrixWorld(true);
      drawn(r, [deck], scene, cam);
    }
    expect(r.render).toHaveBeenCalledTimes(5);
    mirror.dispose();
  });

  it('is taken every second frame on Low, moving', () => {
    const r = rendererOf(1920, 1080);
    const mirror = createFloorMirror({ y: 0, level: 'low' });
    const deck = deckOf();
    mirror.watch(deck);
    const scene = new THREE.Scene();
    const cam = camera([0, 1.7, 8], [0, 0.6, 0]);
    for (let i = 0; i < 6; i++) {
      cam.position.x += 0.1;
      cam.updateMatrixWorld(true);
      drawn(r, [deck], scene, cam);
    }
    expect(r.render).toHaveBeenCalledTimes(3);
    mirror.dispose();
  });

  it('puts back what it set to draw the reflection', () => {
    const r = rendererOf();
    const was = new THREE.WebGLRenderTarget(4, 4);
    r.target = was;
    const mirror = createFloorMirror({ y: 0, level: 'high' });
    const deck = deckOf();
    const walker = new THREE.Object3D();
    mirror.watch(deck);
    mirror.hide([walker, null]);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0, 0, 1);
    const seen = [];
    r.render.mockImplementation((s, eye) => seen.push({ target: r.target, deck: deck.visible, walker: walker.visible, sky: s.background, xr: r.xr.enabled, shadows: r.shadowMap.autoUpdate, eye }));
    drawn(r, [deck], scene, camera([0, 1.7, 8], [0, 0.6, 0]));
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ target: mirror.target, deck: false, walker: false, sky: null, xr: false, shadows: false });
    expect(seen[0].eye.position.y).toBeCloseTo(-1.7);
    expect([r.target, deck.visible, walker.visible, scene.background.b, r.shadowMap.autoUpdate]).toEqual([was, true, true, 1, true]);
    expect(mirror.uniforms.uMirrorOn.value).toBe(1);
    mirror.dispose();
  });
});

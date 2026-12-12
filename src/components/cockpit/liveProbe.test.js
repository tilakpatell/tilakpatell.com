import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createLiveProbe } from './liveProbe';

// A renderer that only counts: which face of which target each pass draws to.
function counting() {
  const drawn = [];
  let target = null;
  let face = 0;
  const renderer = {
    coordinateSystem: THREE.WebGLCoordinateSystem,
    autoClear: true,
    xr: { enabled: false },
    getRenderTarget: () => target,
    setRenderTarget(t, f = 0) {
      target = t;
      face = f;
    },
    clear() {},
    clearDepth() {},
    render(scene) {
      drawn.push([scene.name, face]);
    },
  };
  let filtered = 0;
  const pmrem = {
    compileCubemapShader() {},
    fromCubemap(_cube, into) {
      filtered += 1;
      return into ?? { texture: new THREE.Texture(), dispose() {} };
    },
  };
  return { renderer, pmrem, drawn, filtered: () => filtered };
}

const scenes = () => {
  const outside = new THREE.Scene();
  outside.name = 'outside';
  const inside = new THREE.Scene();
  inside.name = 'inside';
  return { outside, inside };
};

describe('the cabin’s live probe', () => {
  it('takes the whole cube at once behind the black: the place, then the cabin, for each face', () => {
    const r = counting();
    const probe = createLiveProbe({ renderer: r.renderer, pmrem: r.pmrem, size: 16 });
    const { outside, inside } = scenes();
    expect(probe.take(outside, inside, new THREE.Vector3())).toBe(probe.texture);
    expect(r.drawn).toEqual([0, 1, 2, 3, 4, 5].flatMap((f) => [['outside', f], ['inside', f]]));
    expect(r.filtered()).toBe(1);
    expect(probe.turning).toBe(false);
  });

  it('takes a face a frame when flying, and filters once, when the sixth is in', () => {
    const r = counting();
    const probe = createLiveProbe({ renderer: r.renderer, pmrem: r.pmrem, size: 16 });
    const { outside, inside } = scenes();
    for (let f = 0; f < 5; f++) {
      expect(probe.face(outside, inside, new THREE.Vector3())).toBeNull();
      expect(r.drawn.length).toBe(2 * (f + 1));
      expect(probe.turning).toBe(true);
    }
    expect(r.filtered()).toBe(0);
    expect(probe.face(outside, inside, new THREE.Vector3())).toBe(probe.texture);
    expect(r.filtered()).toBe(1);
    expect(probe.turning).toBe(false);
    expect(r.drawn.map(([, f]) => f)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
    // the renderer left as it was found
    expect(r.renderer.autoClear).toBe(true);
    expect(r.renderer.getRenderTarget()).toBeNull();
  });

  it('takes all six faces from where the seat was at the first', () => {
    const r = counting();
    const probe = createLiveProbe({ renderer: r.renderer, pmrem: r.pmrem, size: 16 });
    const { outside, inside } = scenes();
    const at = [];
    r.renderer.render = (scene, camera) => {
      if (scene === outside) at.push(camera.getWorldPosition(new THREE.Vector3()).x);
    };
    for (let f = 0; f < 6; f++) probe.face(outside, inside, new THREE.Vector3(f, 0, 0));
    expect(at).toEqual([0, 0, 0, 0, 0, 0]);
    probe.face(outside, inside, new THREE.Vector3(9, 0, 0));
    expect(at.at(-1)).toBe(9);
  });

  it('begins a new vehicle’s cube from its first face', () => {
    const r = counting();
    const probe = createLiveProbe({ renderer: r.renderer, pmrem: r.pmrem, size: 16 });
    const { outside, inside } = scenes();
    probe.face(outside, inside, new THREE.Vector3());
    probe.face(outside, inside, new THREE.Vector3());
    probe.box(new THREE.Group(), [0, 1, 0]);
    expect(probe.turning).toBe(false);
    r.drawn.length = 0;
    probe.face(outside, inside, new THREE.Vector3());
    expect(r.drawn[0]).toEqual(['outside', 0]);
  });

  it('keeps a boxed material safe for a depth mask if it was, and no other', () => {
    const r = counting();
    const probe = createLiveProbe({ renderer: r.renderer, pmrem: r.pmrem, size: 16 });
    const plain = new THREE.MeshStandardMaterial();
    const said = new THREE.MeshStandardMaterial();
    said.onBeforeCompile = () => {};
    said.userData.maskSafe = true;
    const own = new THREE.MeshStandardMaterial();
    own.onBeforeCompile = () => {};
    const root = new THREE.Group();
    for (const m of [plain, said, own]) root.add(new THREE.Mesh(new THREE.BoxGeometry(), m));
    probe.fit(root);
    expect([plain, said, own].map((m) => m.userData.boxed)).toEqual([true, true, true]);
    expect([plain, said, own].map((m) => m.userData.maskSafe === true)).toEqual([true, true, false]);
  });
});

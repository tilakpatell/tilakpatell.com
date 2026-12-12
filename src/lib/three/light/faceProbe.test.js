import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FACES, createFaceProbe } from './faceProbe';

// a renderer that records what it was asked to draw, and how it stood then
function fakeRenderer({ fail = false } = {}) {
  const calls = [];
  const r = {
    coordinateSystem: THREE.WebGLCoordinateSystem,
    autoClear: false,
    shadowMap: { autoUpdate: true, needsUpdate: false },
    target: 'screen',
    getRenderTarget: () => r.target,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    setRenderTarget(t, face = 0) {
      r.target = t;
      r.face = face;
    },
    render(scene, camera) {
      calls.push({
        face: r.face,
        camera,
        autoClear: r.autoClear,
        shadows: r.shadowMap.autoUpdate,
        matrices: scene.matrixWorldAutoUpdate,
        background: scene.background,
        turn: scene.backgroundRotation.y,
        shown: scene.children.map((o) => o.visible),
      });
      if (fail) throw new Error('lost');
    },
    calls,
  };
  return r;
}

const look = (camera) => camera.getWorldDirection(new THREE.Vector3());

describe('the face probe', () => {
  it('draws one face a frame, in order, and is ready once the six are in', () => {
    const r = fakeRenderer();
    const probe = createFaceProbe(r, { size: 16 });
    const scene = new THREE.Scene();
    const version = probe.texture.pmremVersion;
    const drawn = [];
    for (let i = 0; i < 8; i++) {
      expect(probe.ready).toBe(i >= 6);
      drawn.push(probe.draw(scene, { at: new THREE.Vector3() }));
    }
    expect(drawn).toEqual([...FACES, 0, 1]);
    expect(r.calls.map((c) => c.face)).toEqual(drawn);
    // (prefiltered again once a whole cube is in, not before)
    expect(probe.texture.pmremVersion).toBe(version + 1);
  });

  it('hides what it is told, draws over the environment, and puts everything back', () => {
    const r = fakeRenderer();
    const probe = createFaceProbe(r, { size: 16 });
    const scene = new THREE.Scene();
    const ship = new THREE.Object3D();
    const dust = new THREE.Object3D();
    const off = new THREE.Object3D();
    off.visible = false;
    scene.add(ship, dust, off);
    const sky = new THREE.Texture();
    scene.matrixWorldAutoUpdate = true;
    probe.draw(scene, { at: new THREE.Vector3(1, 2, 3), hide: [ship, dust, off], background: sky, backgroundTurn: 0.7 });
    const c = r.calls[0];
    expect(c.shown).toEqual([false, false, false]);
    expect(c.background).toBe(sky);
    expect(c.turn).toBeCloseTo(0.7);
    expect(c.autoClear).toBe(true);
    expect(c.shadows).toBe(false); // (this frame's shadow map, not drawn again)
    expect(c.matrices).toBe(false); // (nor the world's matrices worked out again)
    expect(scene.children.map((o) => o.visible)).toEqual([true, true, false]);
    expect(scene.background).toBe(null);
    expect(scene.backgroundRotation.y).toBe(0);
    expect(scene.matrixWorldAutoUpdate).toBe(true);
    expect(r.autoClear).toBe(false);
    expect(r.shadowMap.autoUpdate).toBe(true);
    expect(r.target).toBe('screen');
  });

  it('puts everything back when the drawing fails', () => {
    const r = fakeRenderer({ fail: true });
    const probe = createFaceProbe(r, { size: 16 });
    const scene = new THREE.Scene();
    const ship = new THREE.Object3D();
    scene.add(ship);
    expect(() => probe.draw(scene, { at: new THREE.Vector3(), hide: [ship] })).toThrow('lost');
    expect(ship.visible).toBe(true);
    expect(r.target).toBe('screen');
    expect(r.shadowMap.autoUpdate).toBe(true);
  });

  it('turns its faces with the world, so faces drawn at different turns agree', () => {
    const r = fakeRenderer();
    const probe = createFaceProbe(r, { size: 16 });
    const scene = new THREE.Scene();
    const at = new THREE.Vector3(5, -2, 9);
    for (const face of FACES) {
      probe.draw(scene, { at, turn: 0 });
      const plain = look(r.calls.at(-1).camera).clone();
      probe.face = face;
      probe.draw(scene, { at, turn: 1.1 });
      const turned = look(r.calls.at(-1).camera);
      expect(turned.distanceTo(plain.applyAxisAngle(new THREE.Vector3(0, 1, 0), 1.1))).toBeLessThan(1e-6);
      probe.face = (face + 1) % 6;
    }
  });

  it('draws at the near and far it is given, from where it is told', () => {
    const r = fakeRenderer();
    const probe = createFaceProbe(r, { size: 16 });
    probe.draw(new THREE.Scene(), { at: new THREE.Vector3(812, -37, -1290), near: 0.25, far: 9000 });
    const eye = r.calls[0].camera;
    expect(eye.near).toBe(0.25);
    expect(eye.far).toBe(9000);
    expect(eye.getWorldPosition(new THREE.Vector3()).distanceTo(new THREE.Vector3(812, -37, -1290))).toBeLessThan(1e-9);
  });
});

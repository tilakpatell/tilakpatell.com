import { describe, expect, it } from 'vitest';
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

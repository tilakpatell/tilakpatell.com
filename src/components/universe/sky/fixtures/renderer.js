// A renderer as far as the sky's bakes use it (galaxy/sky.test.js's, with
// the face it was pointed at kept): where it draws to, what it draws, and
// what it was set to while it drew. For the tests one folder up only.

import * as THREE from 'three';
import { vi } from 'vitest';

export const fakeRenderer = () => {
  const before = new THREE.WebGLRenderTarget(4, 4);
  return {
    before,
    coordinateSystem: THREE.WebGLCoordinateSystem,
    autoClear: false,
    toneMapping: THREE.ACESFilmicToneMapping,
    xr: { enabled: true },
    target: before,
    faces: [],
    strips: [], // (the target's scissor at each draw: null when it drew the whole face)
    getRenderTarget() {
      return this.target;
    },
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    setRenderTarget: vi.fn(function (t, face = 0) {
      this.target = t;
      this.face = face;
    }),
    render: vi.fn(function (scene) {
      this.scene = scene;
      this.faces.push({ target: this.target, face: this.face });
      this.strips.push(this.target?.scissorTest ? this.target.scissor.toArray() : null);
      this.drew = { autoClear: this.autoClear, toneMapping: this.toneMapping, xr: this.xr.enabled };
    }),
  };
};
